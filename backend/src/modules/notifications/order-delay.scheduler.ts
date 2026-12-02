import { prisma } from "../../config/prisma";
import {
  NotificationType,
  NotificationStatus,
  OrderStatus,
} from "@prisma/client";

export async function detectDelayedOrders() {
  const now = new Date();

  const delayedOrders = await prisma.order.findMany({
    where: {
      expectedDeliveryAt: {
        lt: now,
      },
      status: {
        notIn: [
          OrderStatus.DELIVERED,
          OrderStatus.CANCELLED,
          OrderStatus.RETURNED,
          OrderStatus.DELAYED,
        ],
      },
    },
    select: {
      id: true,
      organizationId: true,
      orderNumber: true,
      expectedDeliveryAt: true,
    },
  });

  let createdCount = 0;

  for (const order of delayedOrders) {
    const existingNotification = await prisma.notification.findFirst({
      where: {
        organizationId: order.organizationId,
        type: NotificationType.ORDER_DELAY,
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

    if (existingNotification) continue;

    await prisma.notification.create({
      data: {
        organizationId: order.organizationId,
        type: NotificationType.ORDER_DELAY,
        title: "Order delivery overdue",
        message: `Order ${order.orderNumber} has passed its expected delivery deadline. Order reference: ${order.id}`,
      },
    });

    createdCount++;
  }

  return {
    checkedCount: delayedOrders.length,
    createdCount,
  };
}
