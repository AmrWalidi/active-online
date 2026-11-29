import { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";

export async function getDashboardSummary(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const organizationId = req.user!.organizationId;

    const [
      totalOrders,
      ordersByStatus,
      revenueResult,
      inventory,
      pendingStages,
      inProgressStages,
      recentOrders,
      unreadNotifications,
    ] = await Promise.all([
      // Total number of orders
      prisma.order.count({
        where: { organizationId },
      }),

      // Order count grouped by status
      prisma.order.groupBy({
        by: ["status"],
        where: { organizationId },
        _count: { id: true },
      }),

      // Total revenue
      prisma.order.aggregate({
        where: {
          organizationId,
          status: { notIn: ["CANCELLED", "RETURNED"] },
        },
        _sum: { totalAmount: true },
      }),

      // Inventory records for low-stock calculation
      prisma.inventory.findMany({
        where: {
          variant: { organizationId },
        },
        select: {
          availableQuantity: true,
          lowStockThreshold: true,
          variant: {
            select: {
              sku: true,
              product: {
                select: { name: true },
              },
            },
          },
          warehouse: {
            select: { name: true },
          },
        },
      }),

      // Pending production stages
      prisma.orderStage.count({
        where: {
          status: "PENDING",
          order: { organizationId },
        },
      }),

      // In-progress production stages
      prisma.orderStage.count({
        where: {
          status: "IN_PROGRESS",
          order: { organizationId },
        },
      }),

      // Latest five orders
      prisma.order.findMany({
        where: { organizationId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          totalAmount: true,
          currency: true,
          createdAt: true,
          store: {
            select: {
              name: true,
              platform: true,
            },
          },
        },
      }),

      // New notifications
      prisma.notification.count({
        where: {
          organizationId,
          status: "NEW",
        },
      }),
    ]);

    const lowStockItems = inventory.filter(
      (item) => item.availableQuantity <= item.lowStockThreshold,
    );

    // Calculate total costs from non-cancelled, non-returned orders
    const financeOrders = await prisma.order.findMany({
      where: {
        organizationId,
        status: { notIn: ["CANCELLED", "RETURNED"] },
      },
      select: {
        totalAmount: true,
        costs: {
          select: { amount: true },
        },
      },
    });

    let totalCosts = new Prisma.Decimal(0);
    let totalProfit = new Prisma.Decimal(0);

    for (const order of financeOrders) {
      const orderCosts = order.costs.reduce(
        (sum, cost) => sum.plus(cost.amount),
        new Prisma.Decimal(0),
      );

      totalCosts = totalCosts.plus(orderCosts);
      totalProfit = totalProfit.plus(
        new Prisma.Decimal(order.totalAmount).minus(orderCosts),
      );
    }

    const totalRevenue =
      revenueResult._sum.totalAmount ?? new Prisma.Decimal(0);

    const statusBreakdown = Object.fromEntries(
      ordersByStatus.map((item) => [item.status, item._count.id]),
    );

    return res.json({
      success: true,
      data: {
        totalOrders,
        statusBreakdown,
        totalRevenue: totalRevenue.toFixed(2),
        totalCosts: totalCosts.toFixed(2),
        totalProfit: totalProfit.toFixed(2),
        lowStockCount: lowStockItems.length,
        lowStockItems: lowStockItems.slice(0, 10).map((item) => ({
          productName: item.variant.product.name,
          sku: item.variant.sku,
          warehouse: item.warehouse.name,
          availableQuantity: item.availableQuantity,
          threshold: item.lowStockThreshold,
        })),
        production: {
          pending: pendingStages,
          inProgress: inProgressStages,
        },
        unreadNotifications,
        recentOrders,
      },
    });
  } catch (error) {
    next(error);
  }
}
