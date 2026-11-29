import { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { createProductSchema } from "./products.schemas";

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

    const { name, description, category, variants } = validation.data;

    const product = await prisma.product.create({
      data: {
        organizationId: req.user.organizationId,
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

    const products = await prisma.product.findMany({
      where: {
        organizationId: req.user.organizationId,
      },
      include: {
        variants: true,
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
