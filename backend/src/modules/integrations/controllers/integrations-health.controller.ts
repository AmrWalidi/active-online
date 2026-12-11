import { Request, Response } from "express";
import { prisma } from "../../../config/prisma";

export async function getIntegrationHealth(req: Request, res: Response) {
  try {
    const organizationId = req.user!.organizationId;

    // Get all marketplace accounts belonging to this organization.
    const stores = await prisma.store.findMany({
      where: { organizationId },
      select: {
        id: true,
        name: true,
        platform: true,
        externalStoreId: true,
        status: true,
        lastSyncedAt: true,
        integrationSyncLogs: {
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            status: true,
            eventType: true,
            externalOrderId: true,
            message: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const storeIds = stores.map((store) => store.id);

    // Count all successful and failed syncs, not just recent ones.
    const syncCounts = storeIds.length
      ? await prisma.integrationSyncLog.groupBy({
          by: ["storeId", "status"],
          where: {
            storeId: { in: storeIds },
          },
          _count: { _all: true },
        })
      : [];

    const data = stores.map((store) => {
      const counts = syncCounts.filter((item) => item.storeId === store.id);

      const successCount =
        counts.find((item) => item.status === "SUCCESS")?._count._all ?? 0;

      const failureCount =
        counts.find((item) => item.status === "FAILED")?._count._all ?? 0;

      const lastSuccessfulSync =
        store.integrationSyncLogs.find((log) => log.status === "SUCCESS") ??
        null;

      const lastFailedSync =
        store.integrationSyncLogs.find((log) => log.status === "FAILED") ??
        null;

      return {
        id: store.id,
        name: store.name,
        platform: store.platform,
        externalStoreId: store.externalStoreId,
        connectionStatus: store.status,
        lastSyncedAt: store.lastSyncedAt,
        successCount,
        failureCount,
        lastSuccessfulSync,
        lastFailedSync,
        recentLogs: store.integrationSyncLogs,
      };
    });

    return res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("Integration health error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve integration health",
    });
  }
}
