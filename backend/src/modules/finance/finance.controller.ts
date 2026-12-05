import { Request, Response, NextFunction } from "express";
import { Prisma, NotificationType, NotificationStatus } from "@prisma/client";
import { prisma } from "../../config/prisma";
import {
  createOrderCostSchema,
  updateOrderCostSchema,
} from "./finance.schemas";

function getParam(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

// POST /api/orders/:id/costs
export async function addOrderCost(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { organizationId, id: userId } = req.user!;
    const orderId = getParam(req.params.id);

    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
      });
    }

    const validation = createOrderCostSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid cost information",
        errors: validation.error.flatten(),
      });
    }

    const { type, amount, note } = validation.data;

    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: {
          id: orderId,
          organizationId,
        },
        select: {
          id: true,
          orderNumber: true,
          totalAmount: true,
        },
      });

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      const cost = await tx.orderCost.create({
        data: {
          orderId,
          type,
          amount: new Prisma.Decimal(amount),
          note,
        },
      });

      await tx.activityLog.create({
        data: {
          action: "ORDER_COST_ADDED",
          entityType: "OrderCost",
          entityId: cost.id,
          metadata: {
            orderId,
            type,
            amount,
            note: note ?? null,
          },
          user: {
            connect: { id: userId },
          },
          organization: {
            connect: { id: organizationId },
          },
        },
      });

      const costSummary = await tx.orderCost.aggregate({
        where: {
          orderId,
        },
        _sum: {
          amount: true,
        },
      });

      const totalCosts = costSummary._sum.amount ?? new Prisma.Decimal(0);

      const profit = new Prisma.Decimal(order.totalAmount).minus(totalCosts);

      if (profit.lessThan(0)) {
        const existingNotification = await tx.notification.findFirst({
          where: {
            organizationId,
            type: NotificationType.NEGATIVE_PROFIT,
            status: {
              not: NotificationStatus.RESOLVED,
            },
            message: {
              contains: order.id,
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
              type: NotificationType.NEGATIVE_PROFIT,
              title: "Negative order profit alert",
              message: `Order ${order.orderNumber} has a negative profit of ${profit.toFixed(2)} TRY. Order reference: ${order.id}`,
            },
          });
        }
      }

      return cost;
    });

    return res.status(201).json({
      success: true,
      message: "Order cost added successfully",
      data: result,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "ORDER_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    next(error);
  }
}

// PATCH /api/orders/:id/costs/:costId
export async function updateOrderCost(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { organizationId, id: userId } = req.user!;

    const orderId = getParam(req.params.id);
    const costId = getParam(req.params.costId);

    if (!orderId || !costId) {
      return res.status(400).json({
        success: false,
        message: "Invalid order or cost ID",
      });
    }

    const validation = updateOrderCostSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid cost information",
        errors: validation.error.flatten(),
      });
    }

    const { type, amount, note } = validation.data;

    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: {
          id: orderId,
          organizationId,
        },
        select: {
          id: true,
        },
      });

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      const existingCost = await tx.orderCost.findFirst({
        where: {
          id: costId,
          orderId,
        },
      });

      if (!existingCost) {
        throw new Error("COST_NOT_FOUND");
      }

      const updatedCost = await tx.orderCost.update({
        where: {
          id: costId,
        },
        data: {
          type,
          amount: new Prisma.Decimal(amount),
          note,
        },
      });

      await tx.activityLog.create({
        data: {
          action: "ORDER_COST_UPDATED",
          entityType: "OrderCost",
          entityId: costId,
          metadata: {
            orderId,
            previous: {
              type: existingCost.type,
              amount: existingCost.amount.toString(),
              note: existingCost.note,
            },
            updated: {
              type,
              amount,
              note: note ?? null,
            },
          },
          user: {
            connect: { id: userId },
          },
          organization: {
            connect: { id: organizationId },
          },
        },
      });

      return updatedCost;
    });

    return res.status(200).json({
      success: true,
      message: "Order cost updated successfully",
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

      if (error.message === "COST_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Order cost not found",
        });
      }
    }

    next(error);
  }
}

// GET /api/orders/:id/finance
export async function getOrderFinance(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { organizationId } = req.user!;
    const orderId = getParam(req.params.id);

    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
      });
    }

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        organizationId,
      },
      include: {
        store: {
          select: {
            id: true,
            name: true,
            platform: true,
          },
        },
        costs: {
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    const totalCosts = order.costs.reduce(
      (sum, cost) => sum.plus(cost.amount),
      new Prisma.Decimal(0),
    );

    const revenue = new Prisma.Decimal(order.totalAmount);
    const profit = revenue.minus(totalCosts);

    const profitMargin = revenue.greaterThan(0)
      ? profit.dividedBy(revenue).times(100)
      : new Prisma.Decimal(0);

    const costsByType = order.costs.reduce<Record<string, Prisma.Decimal>>(
      (groups, cost) => {
        groups[cost.type] = (groups[cost.type] ?? new Prisma.Decimal(0)).plus(
          cost.amount,
        );

        return groups;
      },
      {},
    );

    return res.status(200).json({
      success: true,
      data: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        store: order.store,
        currency: order.currency,
        revenue: revenue.toFixed(2),
        totalCosts: totalCosts.toFixed(2),
        profit: profit.toFixed(2),
        profitMargin: profitMargin.toFixed(2),
        isProfitable: profit.greaterThan(0),
        costsByType: Object.fromEntries(
          Object.entries(costsByType).map(([type, amount]) => [
            type,
            amount.toFixed(2),
          ]),
        ),
        costs: order.costs,
      },
    });
  } catch (error) {
    next(error);
  }
}

// DELETE /api/orders/:id/costs/:costId
export async function deleteOrderCost(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { organizationId, id: userId } = req.user!;

    const orderId = getParam(req.params.id);
    const costId = getParam(req.params.costId);

    if (!orderId || !costId) {
      return res.status(400).json({
        success: false,
        message: "Invalid order or cost ID",
      });
    }

    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: {
          id: orderId,
          organizationId,
        },
        select: {
          id: true,
        },
      });

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      const cost = await tx.orderCost.findFirst({
        where: {
          id: costId,
          orderId,
        },
      });

      if (!cost) {
        throw new Error("COST_NOT_FOUND");
      }

      await tx.orderCost.delete({
        where: {
          id: cost.id,
        },
      });

      await tx.activityLog.create({
        data: {
          action: "ORDER_COST_DELETED",
          entityType: "OrderCost",
          entityId: cost.id,
          metadata: {
            orderId,
            type: cost.type,
            amount: cost.amount.toString(),
          },
          user: {
            connect: { id: userId },
          },
          organization: {
            connect: { id: organizationId },
          },
        },
      });
    });

    return res.status(200).json({
      success: true,
      message: "Order cost deleted successfully",
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ORDER_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      if (error.message === "COST_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Order cost not found",
        });
      }
    }

    next(error);
  }
}
