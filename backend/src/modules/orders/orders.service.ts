import {
  Prisma,
  ProductionStageType,
  StageStatus,
  StockMovementType,
} from "@prisma/client";

import { prisma } from "../../config/prisma";
import { CreateOrderInput } from "./orders.schemas";

const productionStages = [
  ProductionStageType.RECEIVED,
  ProductionStageType.INVENTORY_VERIFICATION,
  ProductionStageType.PRODUCTION,
  ProductionStageType.PRINTING_PREPARATION,
  ProductionStageType.QUALITY_CONTROL,
  ProductionStageType.PACKAGING,
  ProductionStageType.SHIPPING,
  ProductionStageType.DELIVERED,
];

type StockRequest = {
  variantId: string;
  warehouseId: string;
  quantity: number;
};

type CreateOrderOptions = {
  organizationId: string;
  input: CreateOrderInput;
  userId?: string;
  source: "MANUAL" | "MARKETPLACE";
  externalOrderId?: string;
};

export async function createOrderService({
  organizationId,
  input,
  userId,
  source,
  externalOrderId,
}: CreateOrderOptions) {
  const subtotal = input.items.reduce(
    (sum, item) =>
      sum.plus(new Prisma.Decimal(item.unitPrice).mul(item.quantity)),
    new Prisma.Decimal(0),
  );

  // Aggregate quantities for identical variant/warehouse pairs.
  const stockRequirements = new Map<string, StockRequest>();

  for (const item of input.items) {
    const key = `${item.variantId}:${item.warehouseId}`;
    const existing = stockRequirements.get(key);

    if (existing) {
      existing.quantity += item.quantity;
    } else {
      stockRequirements.set(key, {
        variantId: item.variantId,
        warehouseId: item.warehouseId,
        quantity: item.quantity,
      });
    }
  }

  return prisma.$transaction(async (tx) => {
    // Verify store ownership.
    const store = await tx.store.findFirst({
      where: {
        id: input.storeId,
        organizationId,
      },
    });

    if (!store) {
      throw new Error("STORE_NOT_FOUND");
    }

    // Return the existing order if this request was already processed.
    if (input.idempotencyKey) {
      const existingOrder = await tx.order.findFirst({
        where: {
          organizationId,
          idempotencyKey: input.idempotencyKey,
        },
        include: {
          items: {
            include: {
              variant: {
                include: { product: true },
              },
            },
          },
          stages: true,
          store: true,
        },
      });

      if (existingOrder) {
        return existingOrder;
      }
    }

    // Verify variants and warehouses belong to this organization.
    // Verify variants, products, store ownership, and warehouses.
    for (const requirement of stockRequirements.values()) {
      const [variant, warehouse] = await Promise.all([
        tx.productVariant.findFirst({
          where: {
            id: requirement.variantId,
            organizationId,
            product: {
              organizationId,
              storeId: input.storeId,
            },
          },
          include: {
            product: {
              select: {
                id: true,
                name: true,
                isActive: true,
                isBlocked: true,
              },
            },
          },
        }),

        tx.warehouse.findFirst({
          where: {
            id: requirement.warehouseId,
            organizationId,
          },
        }),
      ]);

      if (!variant || !warehouse) {
        throw new Error("RESOURCE_NOT_FOUND");
      }

      if (!variant.product.isActive) {
        throw new Error("PRODUCT_INACTIVE");
      }

      if (!variant.isActive) {
        throw new Error("VARIANT_INACTIVE");
      }

      if (variant.product.isBlocked) {
        throw new Error("PRODUCT_BLOCKED");
      }
    }

    // Reserve stock using conditional updates.
    for (const requirement of stockRequirements.values()) {
      const updated = await tx.inventory.updateMany({
        where: {
          variantId: requirement.variantId,
          warehouseId: requirement.warehouseId,
          availableQuantity: {
            gte: requirement.quantity,
          },
          variant: {
            organizationId,
            product: { organizationId },
          },
          warehouse: {
            organizationId,
          },
        },
        data: {
          availableQuantity: {
            decrement: requirement.quantity,
          },
          reservedQuantity: {
            increment: requirement.quantity,
          },
        },
      });

      if (updated.count !== 1) {
        throw new Error("INSUFFICIENT_STOCK");
      }
    }

    // Create order, items, and production stages.
    const createdOrder = await tx.order.create({
      data: {
        organizationId,
        storeId: input.storeId,
        externalOrderId,
        source,
        orderNumber: input.orderNumber,
        customerName: input.customerName,
        idempotencyKey: input.idempotencyKey,
        currency: "TRY",
        subtotal,
        totalAmount: subtotal,
        status: "NEW",
        items: {
          create: input.items.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
            unitPrice: new Prisma.Decimal(item.unitPrice),
            lineTotal: new Prisma.Decimal(item.unitPrice).mul(item.quantity),
          })),
        },
        stages: {
          create: productionStages.map((stage) => ({
            stage,
            status:
              stage === ProductionStageType.RECEIVED ||
              stage === ProductionStageType.INVENTORY_VERIFICATION
                ? StageStatus.COMPLETED
                : StageStatus.PENDING,
            completedAt:
              stage === ProductionStageType.RECEIVED ||
              stage === ProductionStageType.INVENTORY_VERIFICATION
                ? new Date()
                : null,
          })),
        },
      },
      include: {
        items: {
          include: {
            variant: {
              include: { product: true },
            },
          },
        },
        stages: true,
        store: true,
      },
    });

    // Record inventory reservations.
    for (const requirement of stockRequirements.values()) {
      await tx.stockMovement.create({
        data: {
          variantId: requirement.variantId,
          warehouseId: requirement.warehouseId,
          orderId: createdOrder.id,
          type: StockMovementType.RESERVATION,
          quantity: requirement.quantity,
          reference: createdOrder.orderNumber,
        },
      });
    }

    // Record audit activity.
    await tx.activityLog.create({
      data: {
        action: "ORDER_CREATED",
        entityType: "Order",
        entityId: createdOrder.id,
        metadata: {
          orderNumber: createdOrder.orderNumber,
          itemCount: input.items.length,
          subtotal: subtotal.toFixed(2),
          currency: "TRY",
          source,
        },
        organization: {
          connect: { id: organizationId },
        },
        ...(userId
          ? {
              user: {
                connect: { id: userId },
              },
            }
          : {}),
      },
    });

    return createdOrder;
  });
}
