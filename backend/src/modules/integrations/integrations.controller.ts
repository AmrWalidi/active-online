import {
  IntegrationSyncStatus,
  NotificationType,
  NotificationStatus,
} from "@prisma/client";
import { prisma } from "../../config/prisma";

export async function recordSyncLog(data: {
  storeId: string;
  status: IntegrationSyncStatus;
  externalOrderId?: string;
  message?: string;
}) {
  try {
    const syncLog = await prisma.integrationSyncLog.create({
      data: {
        storeId: data.storeId,
        status: data.status,
        eventType: "ORDER_IMPORT",
        externalOrderId: data.externalOrderId ?? null,
        message: data.message ?? null,
      },
      include: {
        store: {
          select: {
            organizationId: true,
            name: true,
          },
        },
      },
    });

    if (data.status === IntegrationSyncStatus.FAILED) {
      const existingNotification = await prisma.notification.findFirst({
        where: {
          organizationId: syncLog.store.organizationId,
          type: NotificationType.SYNC_FAILURE,
          status: { not: NotificationStatus.RESOLVED },
          message: { contains: syncLog.id },
        },
        select: { id: true },
      });

      if (!existingNotification) {
        await prisma.notification.create({
          data: {
            organizationId: syncLog.store.organizationId,
            type: NotificationType.SYNC_FAILURE,
            title: "Marketplace sync failed",
            message: `Order import failed for store ${syncLog.store.name}. Error: ${data.message ?? "Unknown error"}. Sync reference: ${syncLog.id}`,
          },
        });
      }
    }
  } catch (error) {
    // Logging failure must not undo an already-created order.
    console.error("Failed to record integration sync log:", error);
  }
}
