import { Request, Response, NextFunction } from "express";
import {
  Prisma,
  ProductionStageType,
  StageStatus,
  StockMovementType,
  OrderStatus,
} from "@prisma/client";

import { prisma } from "../../config/prisma";
import { createOrderSchema, updateOrderStatusSchema } from "./orders.schemas";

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

export async function createOrder(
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

    const validation = createOrderSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid order data",
        errors: validation.error.flatten(),
      });
    }

    const input = validation.data;
    const organizationId = req.user.organizationId;
    const userId = req.user.id;

    // Calculate monetary amounts using Decimal.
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

    const order = await prisma.$transaction(async (tx) => {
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

      // Verify all variants and warehouses belong to this organization.
      for (const requirement of stockRequirements.values()) {
        const [variant, warehouse] = await Promise.all([
          tx.productVariant.findFirst({
            where: {
              id: requirement.variantId,
              organizationId,
              product: { organizationId },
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

      // Create the order and its items.
      const createdOrder = await tx.order.create({
        data: {
          organizationId,
          storeId: input.storeId,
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

      // Record reservations.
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
          },
          user: {
            connect: { id: userId },
          },
          organization: {
            connect: { id: organizationId },
          },
        },
      });

      return createdOrder;
    });

    return res.status(201).json({
      success: true,
      message: "Order created and stock reserved successfully",
      data: order,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "STORE_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Store not found",
        });
      }

      if (error.message === "RESOURCE_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Product variant or warehouse not found",
        });
      }

      if (error.message === "INSUFFICIENT_STOCK") {
        return res.status(409).json({
          success: false,
          message: "Insufficient stock for one or more order items",
        });
      }
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        success: false,
        message: "Order number or idempotency key already exists",
      });
    }

    next(error);
  }
}

export async function getOrders(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { organizationId } = req.user!;

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 10));

    const status =
      typeof req.query.status === "string" ? req.query.status : undefined;

    const storeId =
      typeof req.query.storeId === "string" ? req.query.storeId : undefined;

    const where: Prisma.OrderWhereInput = {
      organizationId,
      ...(status ? { status: status as any } : {}),
      ...(storeId ? { storeId } : {}),
    };

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          store: {
            select: {
              id: true,
              name: true,
              platform: true,
            },
          },
          items: {
            include: {
              variant: {
                include: {
                  product: {
                    select: {
                      id: true,
                      name: true,
                    },
                  },
                },
              },
            },
          },
          stages: true,
        },
        orderBy: {
          createdAt: "desc",
        },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      data: orders,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getOrderById(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { organizationId } = req.user!;
    const id = Array.isArray(req.params.id)
      ? (req.params.id[0] ?? "")
      : req.params.id;

    const order = await prisma.order.findFirst({
      where: {
        id,
        organizationId,
      },
      include: {
        store: true,
        items: {
          include: {
            variant: {
              include: {
                product: true,
              },
            },
          },
        },
        stages: {
          include: {
            assignedTo: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
          orderBy: {
            createdAt: "asc",
          },
        },
        costs: true,
        stockMovements: true,
      },
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateOrderStatus(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { organizationId, id: userId } = req.user!;
    const id = req.params.id;

    if (typeof id !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
      });
    }

    const validation = updateOrderStatusSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid order status",
        errors: validation.error.flatten(),
      });
    }

    const newStatus = validation.data.status as OrderStatus;

    const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
      NEW: ["PROCESSING", "DELAYED"],
      PROCESSING: ["SHIPPED", "DELAYED"],
      SHIPPED: ["DELIVERED"],
      DELIVERED: ["RETURNED"],
      DELAYED: ["PROCESSING"],
      CANCELLED: [],
      RETURNED: [],
    };

    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: {
          id,
          organizationId,
        },
        include: {
          stockMovements: {
            where: {
              type: StockMovementType.RESERVATION,
            },
          },
        },
      });

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      if (!allowedTransitions[order.status].includes(newStatus)) {
        throw new Error(`INVALID_TRANSITION:${order.status}:${newStatus}`);
      }

      // When shipping, consume the inventory reserved for this order.
      if (newStatus === OrderStatus.SHIPPED) {
        if (order.stockMovements.length === 0) {
          throw new Error("ORDER_RESERVATION_NOT_FOUND");
        }

        for (const movement of order.stockMovements) {
          const inventoryUpdate = await tx.inventory.updateMany({
            where: {
              variantId: movement.variantId,
              warehouseId: movement.warehouseId,
              reservedQuantity: {
                gte: movement.quantity,
              },
              variant: {
                organizationId,
              },
              warehouse: {
                organizationId,
              },
            },
            data: {
              reservedQuantity: {
                decrement: movement.quantity,
              },
            },
          });

          if (inventoryUpdate.count !== 1) {
            throw new Error("RESERVED_STOCK_INCONSISTENT");
          }

          await tx.stockMovement.create({
            data: {
              variantId: movement.variantId,
              warehouseId: movement.warehouseId,
              orderId: order.id,
              type: StockMovementType.SHIPMENT,
              quantity: movement.quantity,
              reference: order.orderNumber,
            },
          });
        }
      }

      // Conditional update protects against concurrent status changes.
      const updated = await tx.order.updateMany({
        where: {
          id: order.id,
          organizationId,
          status: order.status,
        },
        data: {
          status: newStatus,
        },
      });

      if (updated.count !== 1) {
        throw new Error("ORDER_STATUS_CONFLICT");
      }

      await tx.activityLog.create({
        data: {
          action: "ORDER_STATUS_UPDATED",
          entityType: "Order",
          entityId: order.id,
          metadata: {
            orderNumber: order.orderNumber,
            previousStatus: order.status,
            newStatus,
          },
          user: {
            connect: { id: userId },
          },
          organization: {
            connect: { id: organizationId },
          },
        },
      });

      return tx.order.findFirst({
        where: {
          id: order.id,
          organizationId,
        },
        include: {
          store: true,
          items: true,
          stages: true,
        },
      });
    });

    return res.status(200).json({
      success: true,
      message: "Order status updated successfully",
      data: result,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ORDER_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      if (error.message.startsWith("INVALID_TRANSITION:")) {
        const [, current, requested] = error.message.split(":");

        return res.status(409).json({
          success: false,
          message: `Cannot change order status from ${current} to ${requested}`,
        });
      }

      if (
        error.message === "RESERVED_STOCK_INCONSISTENT" ||
        error.message === "ORDER_RESERVATION_NOT_FOUND"
      ) {
        return res.status(409).json({
          success: false,
          message:
            "Unable to ship order because its reserved inventory is inconsistent",
        });
      }

      if (error.message === "ORDER_STATUS_CONFLICT") {
        return res.status(409).json({
          success: false,
          message: "Order status was changed by another request. Please retry.",
        });
      }
    }

    next(error);
  }
}

export async function cancelOrder(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { organizationId, id: userId } = req.user!;
    const id = req.params.id;

    if (typeof id !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: {
          id,
          organizationId,
        },
        include: {
          stockMovements: {
            where: {
              type: {
                in: [
                  StockMovementType.RESERVATION,
                  StockMovementType.RELEASE,
                  StockMovementType.SHIPMENT,
                ],
              },
            },
          },
        },
      });

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      const cancellableStatuses: OrderStatus[] = [
        OrderStatus.NEW,
        OrderStatus.PROCESSING,
        OrderStatus.DELAYED,
      ];

      if (!cancellableStatuses.includes(order.status)) {
        throw new Error(`ORDER_CANNOT_BE_CANCELLED:${order.status}`);
      }

      const reservations = order.stockMovements.filter(
        (movement) => movement.type === StockMovementType.RESERVATION,
      );

      const releases = order.stockMovements.filter(
        (movement) => movement.type === StockMovementType.RELEASE,
      );

      const shipments = order.stockMovements.filter(
        (movement) => movement.type === StockMovementType.SHIPMENT,
      );

      if (
        reservations.length === 0 ||
        releases.length > 0 ||
        shipments.length > 0
      ) {
        throw new Error("ORDER_RESERVATION_INCONSISTENT");
      }

      // Release each reservation back into available inventory.
      for (const movement of reservations) {
        const inventoryUpdate = await tx.inventory.updateMany({
          where: {
            variantId: movement.variantId,
            warehouseId: movement.warehouseId,
            reservedQuantity: {
              gte: movement.quantity,
            },
            variant: {
              organizationId,
            },
            warehouse: {
              organizationId,
            },
          },
          data: {
            reservedQuantity: {
              decrement: movement.quantity,
            },
            availableQuantity: {
              increment: movement.quantity,
            },
          },
        });

        if (inventoryUpdate.count !== 1) {
          throw new Error("RESERVED_STOCK_INCONSISTENT");
        }

        await tx.stockMovement.create({
          data: {
            variantId: movement.variantId,
            warehouseId: movement.warehouseId,
            orderId: order.id,
            type: StockMovementType.RELEASE,
            quantity: movement.quantity,
            reference: order.orderNumber,
          },
        });
      }

      // Update only if the order still has its original status.
      const updated = await tx.order.updateMany({
        where: {
          id: order.id,
          organizationId,
          status: order.status,
        },
        data: {
          status: OrderStatus.CANCELLED,
        },
      });

      if (updated.count !== 1) {
        throw new Error("ORDER_STATUS_CONFLICT");
      }

      // Record the cancellation in the audit log.
      await tx.activityLog.create({
        data: {
          action: "ORDER_CANCELLED",
          entityType: "Order",
          entityId: order.id,
          metadata: {
            orderNumber: order.orderNumber,
            previousStatus: order.status,
            newStatus: OrderStatus.CANCELLED,
            releasedReservationCount: reservations.length,
          },
          user: {
            connect: { id: userId },
          },
          organization: {
            connect: { id: organizationId },
          },
        },
      });

      return tx.order.findFirst({
        where: {
          id: order.id,
          organizationId,
        },
        include: {
          store: true,
          items: true,
          stages: true,
          stockMovements: true,
        },
      });
    });

    return res.status(200).json({
      success: true,
      message: "Order cancelled and reserved inventory released successfully",
      data: result,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ORDER_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      if (error.message.startsWith("ORDER_CANNOT_BE_CANCELLED:")) {
        const currentStatus = error.message.split(":")[1];

        return res.status(409).json({
          success: false,
          message: `Order cannot be cancelled from status ${currentStatus}`,
        });
      }

      if (
        error.message === "ORDER_RESERVATION_INCONSISTENT" ||
        error.message === "RESERVED_STOCK_INCONSISTENT"
      ) {
        return res.status(409).json({
          success: false,
          message:
            "Unable to cancel order because its inventory reservation is inconsistent",
        });
      }

      if (error.message === "ORDER_STATUS_CONFLICT") {
        return res.status(409).json({
          success: false,
          message: "Order status changed during cancellation. Please retry.",
        });
      }
    }

    next(error);
  }
}
