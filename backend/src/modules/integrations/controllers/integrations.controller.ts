import { Request, Response } from "express";
import {
  IntegrationSyncStatus,
  NotificationType,
  NotificationStatus,
} from "@prisma/client";
import { prisma } from "../../../config/prisma";

import { compareMarketplaceStock } from "../services/marketplace-stock-comparison.service";
import { compareMarketplacePrices } from "../services/marketplace-price-comparison.service";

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

export async function compareMarketplaceStockController(
  req: Request,
  res: Response,
) {
  try {
    // Ensure the request is authenticated.
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    // Express route parameters can be string or string[].
    const storeId = req.params.storeId;

    if (typeof storeId !== "string" || !storeId.trim()) {
      return res.status(400).json({
        success: false,
        message: "Invalid store ID",
      });
    }

    const result = await compareMarketplaceStock({
      organizationId: req.user.organizationId,
      storeId,
    });

    return res.status(200).json({
      success: true,
      message: "Marketplace stock comparison completed",
      data: result,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "STORE_NOT_FOUND_OR_INACTIVE"
    ) {
      return res.status(404).json({
        success: false,
        message: "Store not found or inactive",
      });
    }

    console.error("Marketplace stock comparison failed:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to compare marketplace stock",
    });
  }
}

export async function compareMarketplacePricesController(
  req: Request,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const storeId = req.params.storeId;

    if (typeof storeId !== "string" || !storeId.trim()) {
      return res.status(400).json({
        success: false,
        message: "Invalid store ID",
      });
    }

    const result = await compareMarketplacePrices({
      organizationId: req.user.organizationId,
      storeId,
    });

    return res.status(200).json({
      success: true,
      message: "Marketplace price comparison completed",
      data: result,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    if (message === "STORE_NOT_FOUND_OR_INACTIVE") {
      return res.status(404).json({
        success: false,
        message: "Active store not found",
      });
    }

    console.error("Marketplace price comparison failed:", message);

    return res.status(500).json({
      success: false,
      message: "Marketplace price comparison failed",
      error: message,
    });
  }
}
