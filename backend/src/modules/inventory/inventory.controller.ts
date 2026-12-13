import { Request, Response, NextFunction } from "express";
import {
  Prisma,
  StockMovementType,
  NotificationType,
  NotificationStatus,
} from "@prisma/client";
import { prisma } from "../../config/prisma";
import {
  inboundStockSchema,
  reserveStockSchema,
  releaseStockSchema,
  shipStockSchema,
} from "./inventory.schemas";

import { publishVariantStockToTrendyol } from "../integrations/services/trendyol/trendyol-stock-sync.service";

type OperationInput = {
  variantId: string;
  warehouseId: string;
  quantity: number;
  reference?: string;
};

async function validateOwnership(
  tx: Prisma.TransactionClient,
  variantId: string,
  warehouseId: string,
  organizationId: string,
) {
  const [variant, warehouse] = await Promise.all([
    tx.productVariant.findFirst({
      where: {
        id: variantId,
        organizationId,
        product: { organizationId },
      },
    }),
    tx.warehouse.findFirst({
      where: {
        id: warehouseId,
        organizationId,
      },
    }),
  ]);

  if (!variant || !warehouse) {
    throw new Error("RESOURCE_NOT_FOUND");
  }
}

async function recordActivity(
  tx: Prisma.TransactionClient,
  userId: string,
  organizationId: string,
  action: string,
  inventoryId: string,
  metadata: Prisma.InputJsonObject,
) {
  await tx.activityLog.create({
    data: {
      action,
      entityType: "Inventory",
      entityId: inventoryId,
      metadata,
      user: {
        connect: { id: userId },
      },
      organization: {
        connect: { id: organizationId },
      },
    },
  });
}

async function performStockOperation(
  input: OperationInput,
  organizationId: string,
  userId: string,
  operation: "INBOUND" | "RESERVATION" | "RELEASE" | "SHIPMENT",
) {
  const updatedInventory = await prisma.$transaction(async (tx) => {
    await validateOwnership(
      tx,
      input.variantId,
      input.warehouseId,
      organizationId,
    );

    let inventory;

    if (operation === "INBOUND") {
      inventory = await tx.inventory.upsert({
        where: {
          variantId_warehouseId: {
            variantId: input.variantId,
            warehouseId: input.warehouseId,
          },
        },
        create: {
          variantId: input.variantId,
          warehouseId: input.warehouseId,
          availableQuantity: input.quantity,
        },
        update: {
          availableQuantity: { increment: input.quantity },
        },
      });
    } else {
      inventory = await tx.inventory.findUnique({
        where: {
          variantId_warehouseId: {
            variantId: input.variantId,
            warehouseId: input.warehouseId,
          },
        },
      });

      if (!inventory) {
        throw new Error("INVENTORY_NOT_FOUND");
      }

      let updated;

      if (operation === "RESERVATION") {
        updated = await tx.inventory.updateMany({
          where: {
            id: inventory.id,
            availableQuantity: { gte: input.quantity },
          },
          data: {
            availableQuantity: { decrement: input.quantity },
            reservedQuantity: { increment: input.quantity },
          },
        });
      } else if (operation === "RELEASE") {
        updated = await tx.inventory.updateMany({
          where: {
            id: inventory.id,
            reservedQuantity: { gte: input.quantity },
          },
          data: {
            availableQuantity: { increment: input.quantity },
            reservedQuantity: { decrement: input.quantity },
          },
        });
      } else {
        updated = await tx.inventory.updateMany({
          where: {
            id: inventory.id,
            reservedQuantity: { gte: input.quantity },
          },
          data: {
            reservedQuantity: { decrement: input.quantity },
          },
        });
      }

      if (updated.count !== 1) {
        throw new Error(
          operation === "RESERVATION"
            ? "INSUFFICIENT_STOCK"
            : "INSUFFICIENT_RESERVED_STOCK",
        );
      }
    }

    await tx.stockMovement.create({
      data: {
        variantId: input.variantId,
        warehouseId: input.warehouseId,
        type: operation as StockMovementType,
        quantity: input.quantity,
        reference: input.reference,
      },
    });

    await recordActivity(
      tx,
      userId,
      organizationId,
      `INVENTORY_${operation}`,
      inventory.id,
      {
        variantId: input.variantId,
        warehouseId: input.warehouseId,
        quantity: input.quantity,
        reference: input.reference ?? null,
      },
    );

    const updatedInventory = await tx.inventory.findUnique({
      where: { id: inventory.id },
      include: {
        variant: {
          include: { product: true },
        },
        warehouse: true,
      },
    });

    if (
      updatedInventory &&
      updatedInventory.availableQuantity <= updatedInventory.lowStockThreshold
    ) {
      const existingNotification = await tx.notification.findFirst({
        where: {
          organizationId,
          type: NotificationType.LOW_STOCK,
          status: {
            not: NotificationStatus.RESOLVED,
          },
          message: {
            contains: inventory.id,
          },
        },
        select: {
          id: true,
        },
      });

      if (!existingNotification) {
        await tx.notification.create({
          data: {
            organizationId,
            type: NotificationType.LOW_STOCK,
            title: "Low stock alert",
            message: `Product ${updatedInventory.variant.product.name} has low stock. Available quantity: ${updatedInventory.availableQuantity}. Inventory reference: ${inventory.id}`,
          },
        });
      }
    }

    return updatedInventory;
  });

  // Publish only after the central inventory transaction commits.
  if (operation !== "SHIPMENT" && updatedInventory) {
    try {
      await publishVariantStockToTrendyol({
        organizationId,
        variantId: input.variantId,
      });
    } catch (error) {
      console.error(
        "Automatic Trendyol stock synchronization failed:",
        error instanceof Error ? error.message : error,
      );
    }
  }

  return updatedInventory;
}

function createOperationHandler(
  schema: typeof inboundStockSchema,
  operation: "INBOUND" | "RESERVATION" | "RELEASE" | "SHIPMENT",
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      const validation = schema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid stock operation data",
          errors: validation.error.flatten(),
        });
      }

      const inventory = await performStockOperation(
        validation.data,
        req.user.organizationId,
        req.user.id,
        operation,
      );

      return res.json({
        success: true,
        message: `${operation} operation completed successfully`,
        data: inventory,
      });
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "RESOURCE_NOT_FOUND") {
          return res.status(404).json({
            success: false,
            message: "Variant or warehouse not found",
          });
        }

        if (error.message === "INVENTORY_NOT_FOUND") {
          return res.status(404).json({
            success: false,
            message: "Inventory record not found",
          });
        }

        if (error.message === "INSUFFICIENT_STOCK") {
          return res.status(409).json({
            success: false,
            message: "Insufficient available stock",
          });
        }

        if (error.message === "INSUFFICIENT_RESERVED_STOCK") {
          return res.status(409).json({
            success: false,
            message: "Insufficient reserved stock",
          });
        }
      }

      next(error);
    }
  };
}

export const receiveStock = createOperationHandler(
  inboundStockSchema,
  "INBOUND",
);

export const reserveStock = createOperationHandler(
  reserveStockSchema,
  "RESERVATION",
);

export const releaseStock = createOperationHandler(
  releaseStockSchema,
  "RELEASE",
);

export const shipStock = createOperationHandler(shipStockSchema, "SHIPMENT");

export async function getInventory(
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

    const inventory = await prisma.inventory.findMany({
      where: {
        variant: {
          organizationId: req.user.organizationId,
          product: {
            organizationId: req.user.organizationId,
          },
        },
        warehouse: {
          organizationId: req.user.organizationId,
        },
      },
      include: {
        variant: {
          include: {
            product: true,
          },
        },
        warehouse: true,
      },
      orderBy: {
        updatedAt: "desc",
      },
    });

    return res.json({
      success: true,
      count: inventory.length,
      data: inventory,
    });
  } catch (error) {
    next(error);
  }
}
