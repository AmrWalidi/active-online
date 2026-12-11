import { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import {
  createProductSchema,
  updateProductSchema,
  bulkBlockProductsSchema,
} from "./products.schemas";

export async function createProduct(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const validation = createProductSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid product data",
        errors: validation.error.flatten(),
      });
    }

    const { storeId, name, description, category, variants } = validation.data;

    const store = await prisma.store.findFirst({
      where: {
        id: storeId,
        organizationId: req.user.organizationId,
      },
      select: {
        id: true,
      },
    });

    if (!store) {
      return res.status(404).json({
        success: false,
        message: "Store not found",
      });
    }

    const product = await prisma.product.create({
      data: {
        organizationId: req.user.organizationId,
        storeId,
        name,
        description,
        category,
        variants: {
          create: variants.map((variant) => ({
            organizationId: req.user!.organizationId,
            sku: variant.sku,
            barcode: variant.barcode,
            color: variant.color,
            size: variant.size,
            basePrice: variant.basePrice,
          })),
        },
      },
      include: {
        variants: true,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Product created successfully",
      data: product,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        success: false,
        message: "A product variant with this SKU or barcode already exists",
      });
    }

    next(error);
  }
}

export async function getProducts(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const variantFilters: Prisma.ProductVariantWhereInput[] = [];

    if (typeof req.query.size === "string") {
      variantFilters.push({
        size: {
          equals: req.query.size,
          mode: "insensitive",
        },
      });
    }

    if (typeof req.query.color === "string") {
      variantFilters.push({
        color: {
          equals: req.query.color,
          mode: "insensitive",
        },
      });
    }

    const products = await prisma.product.findMany({
      where: {
        organizationId: req.user.organizationId,

        ...(typeof req.query.storeId === "string" && {
          storeId: req.query.storeId,
        }),

        ...(typeof req.query.category === "string" && {
          category: {
            equals: req.query.category,
            mode: "insensitive",
          },
        }),

        ...(typeof req.query.isBlocked === "string" && {
          isBlocked: req.query.isBlocked === "true",
        }),

        ...(variantFilters.length > 0 && {
          variants: {
            some: {
              AND: [{ isActive: true }, ...variantFilters],
            },
          },
        }),
      },
      include: {
        variants: {
          where: {
            isActive: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 100,
    });

    return res.json({
      success: true,
      count: products.length,
      data: products,
    });
  } catch (error) {
    next(error);
  }
}

export async function getProductById(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const productId = req.params.id;

    if (typeof productId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        organizationId: req.user.organizationId,
      },
      include: {
        variants: true,
      },
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    return res.json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProduct(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const productId = req.params.id;

    if (typeof productId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    const validation = updateProductSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid product data",
        errors: validation.error.flatten(),
      });
    }

    const { name, description, category, variants } = validation.data;

    const existingProduct = await prisma.product.findFirst({
      where: {
        id: productId,
        organizationId: req.user.organizationId,
      },
      include: {
        variants: true,
      },
    });

    if (!existingProduct) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    // Validate that supplied variant IDs belong to this product.
    if (variants) {
      const variantIds = variants
        .map((variant) => variant.id)
        .filter((id): id is string => Boolean(id));

      if (new Set(variantIds).size !== variantIds.length) {
        return res.status(400).json({
          success: false,
          message: "Duplicate variant IDs are not allowed",
        });
      }

      const ownedVariants = await prisma.productVariant.count({
        where: {
          id: { in: variantIds },
          productId,
          organizationId: req.user.organizationId,
        },
      });

      if (ownedVariants !== variantIds.length) {
        return res.status(400).json({
          success: false,
          message: "One or more variants do not belong to this product",
        });
      }
    }

    const updatedProduct = await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: {
          id: productId,
        },
        data: {
          ...(name !== undefined && { name }),
          ...(description !== undefined && { description }),
          ...(category !== undefined && { category }),
        },
      });

      if (variants) {
        const retainedVariantIds = variants
          .map((variant) => variant.id)
          .filter((id): id is string => Boolean(id));

        // Soft-delete existing variants omitted from the update.
        await tx.productVariant.updateMany({
          where: {
            productId,
            organizationId: req.user!.organizationId,
            isActive: true,
            ...(retainedVariantIds.length > 0 && {
              id: {
                notIn: retainedVariantIds,
              },
            }),
          },
          data: {
            isActive: false,
          },
        });
        for (const variant of variants) {
          if (variant.id) {
            // Update an existing variant.
            await tx.productVariant.update({
              where: {
                id: variant.id,
              },
              data: {
                sku: variant.sku,
                barcode: variant.barcode,
                color: variant.color,
                size: variant.size,
                ...(variant.basePrice !== undefined && {
                  basePrice: variant.basePrice,
                }),
              },
            });
          } else {
            // Create a new variant.
            await tx.productVariant.create({
              data: {
                organizationId: req.user!.organizationId,
                productId,
                sku: variant.sku,
                barcode: variant.barcode,
                color: variant.color,
                size: variant.size,
                ...(variant.basePrice !== undefined && {
                  basePrice: variant.basePrice,
                }),
              },
            });
          }
        }
      }

      await tx.activityLog.create({
        data: {
          organizationId: req.user!.organizationId,
          userId: req.user!.id,
          action: "PRODUCT_UPDATED",
          entityType: "Product",
          entityId: productId,
          metadata: {
            updatedName: name ?? null,
            updatedCategory: category ?? null,
            variantsChanged: variants?.length ?? 0,
          },
        },
      });

      return tx.product.findUniqueOrThrow({
        where: {
          id: productId,
        },
        include: {
          variants: true,
        },
      });
    });

    return res.status(200).json({
      success: true,
      message: "Product updated successfully",
      data: updatedProduct,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        success: false,
        message: "A product variant with this SKU or barcode already exists",
      });
    }

    next(error);
  }
}

export async function deleteProduct(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const productId = req.params.id;

    if (typeof productId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        organizationId: req.user.organizationId,
      },
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    if (!product.isActive) {
      return res.status(409).json({
        success: false,
        message: "Product is already inactive",
      });
    }

    const deletedProduct = await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: productId },
        data: { isActive: false },
      });

      await tx.activityLog.create({
        data: {
          organizationId: req.user!.organizationId,
          userId: req.user!.id,
          action: "PRODUCT_DELETED",
          entityType: "Product",
          entityId: productId,
          metadata: {
            productName: product.name,
            deletionType: "SOFT_DELETE",
          },
        },
      });

      return updated;
    });

    return res.status(200).json({
      success: true,
      message: "Product deactivated successfully",
      data: deletedProduct,
    });
  } catch (error) {
    next(error);
  }
}

export async function blockProduct(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const productId = req.params.id;

    if (typeof productId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        organizationId: req.user.organizationId,
      },
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    if (product.isBlocked) {
      return res.status(409).json({
        success: false,
        message: "Product is already blocked",
      });
    }

    const reason =
      typeof req.body.reason === "string" ? req.body.reason.trim() : null;

    const updatedProduct = await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: productId },
        data: {
          isBlocked: true,
          blockedAt: new Date(),
          blockedById: req.user!.id,
          blockReason: reason || null,
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId: req.user!.organizationId,
          userId: req.user!.id,
          action: "PRODUCT_BLOCKED",
          entityType: "Product",
          entityId: productId,
          metadata: { reason },
        },
      });

      return updated;
    });

    return res.status(200).json({
      success: true,
      message: "Product blocked successfully",
      data: updatedProduct,
    });
  } catch (error) {
    next(error);
  }
}

export async function unblockProduct(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const productId = req.params.id;

    if (typeof productId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        organizationId: req.user.organizationId,
      },
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    if (!product.isBlocked) {
      return res.status(409).json({
        success: false,
        message: "Product is not blocked",
      });
    }

    const updatedProduct = await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: productId },
        data: {
          isBlocked: false,
          blockedAt: null,
          blockedById: null,
          blockReason: null,
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId: req.user!.organizationId,
          userId: req.user!.id,
          action: "PRODUCT_UNBLOCKED",
          entityType: "Product",
          entityId: productId,
        },
      });

      return updated;
    });

    return res.status(200).json({
      success: true,
      message: "Product unblocked successfully",
      data: updatedProduct,
    });
  } catch (error) {
    next(error);
  }
}

export async function bulkBlockProducts(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const validation = bulkBlockProductsSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid bulk blocking data",
        errors: validation.error.flatten(),
      });
    }

    const { productIds, reason } = validation.data;

    if (new Set(productIds).size !== productIds.length) {
      return res.status(400).json({
        success: false,
        message: "Duplicate product IDs are not allowed",
      });
    }

    const products = await prisma.product.findMany({
      where: {
        id: { in: productIds },
        organizationId: req.user.organizationId,
      },
      select: {
        id: true,
        name: true,
        isBlocked: true,
      },
    });

    if (products.length !== productIds.length) {
      return res.status(404).json({
        success: false,
        message: "One or more products were not found",
      });
    }

    if (products.some((product) => product.isBlocked)) {
      return res.status(409).json({
        success: false,
        message: "One or more products are already blocked",
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.product.updateMany({
        where: {
          id: { in: productIds },
          organizationId: req.user!.organizationId,
          isBlocked: false,
        },
        data: {
          isBlocked: true,
          blockedAt: new Date(),
          blockedById: req.user!.id,
          blockReason: reason || null,
        },
      });

      await tx.activityLog.createMany({
        data: products.map((product) => ({
          organizationId: req.user!.organizationId,
          userId: req.user!.id,
          action: "PRODUCT_BLOCKED",
          entityType: "Product",
          entityId: product.id,
          metadata: {
            productName: product.name,
            reason: reason || null,
            bulkOperation: true,
          },
        })),
      });
    });

    return res.json({
      success: true,
      message: `${products.length} products blocked successfully`,
      count: products.length,
    });
  } catch (error) {
    next(error);
  }
}

export async function bulkUnblockProducts(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const validation = bulkBlockProductsSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid bulk unblocking data",
        errors: validation.error.flatten(),
      });
    }

    const { productIds } = validation.data;

    if (new Set(productIds).size !== productIds.length) {
      return res.status(400).json({
        success: false,
        message: "Duplicate product IDs are not allowed",
      });
    }

    const products = await prisma.product.findMany({
      where: {
        id: { in: productIds },
        organizationId: req.user.organizationId,
      },
      select: {
        id: true,
        name: true,
        isBlocked: true,
      },
    });

    if (products.length !== productIds.length) {
      return res.status(404).json({
        success: false,
        message: "One or more products were not found",
      });
    }

    if (products.some((product) => !product.isBlocked)) {
      return res.status(409).json({
        success: false,
        message: "One or more products are not blocked",
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.product.updateMany({
        where: {
          id: { in: productIds },
          organizationId: req.user!.organizationId,
          isBlocked: true,
        },
        data: {
          isBlocked: false,
          blockedAt: null,
          blockedById: null,
          blockReason: null,
        },
      });

      await tx.activityLog.createMany({
        data: products.map((product) => ({
          organizationId: req.user!.organizationId,
          userId: req.user!.id,
          action: "PRODUCT_UNBLOCKED",
          entityType: "Product",
          entityId: product.id,
          metadata: {
            productName: product.name,
            bulkOperation: true,
          },
        })),
      });
    });

    return res.json({
      success: true,
      message: `${products.length} products unblocked successfully`,
      count: products.length,
    });
  } catch (error) {
    next(error);
  }
}
