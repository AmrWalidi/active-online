import { prisma } from "../../../../config/prisma";

import { createTrendyolConnector } from "../../connectors/trendyol/trendyol.factory";
import { createMockTrendyolConnector } from "../../connectors/mock/mock-trendyol.factory";

import { OrderSyncParams } from "../../core/marketplace.types";

import { importFetchedTrendyolOrder } from "../order-import.service";

const PAGE_SIZE = 200;
const MAX_PAGES = 50;

export interface TrendyolOrderSyncResult {
  jobId: string;
  storeId: string;
  status: "SUCCESS" | "FAILED";
  totalFetched: number;
  totalProcessed: number;
  totalFailed: number;
  failedOrders: {
    externalOrderId: string;
    message: string;
  }[];
}

export async function syncTrendyolOrders({
  organizationId,
  storeId,
  startDate,
  endDate,
}: {
  organizationId: string;
  storeId: string;
  startDate?: Date;
  endDate?: Date;
}): Promise<TrendyolOrderSyncResult> {
  // 1. Verify that this is an active Trendyol store
  // belonging to the requesting organization.
  const store = await prisma.store.findFirst({
    where: {
      id: storeId,
      organizationId,
      platform: "TRENDYOL",
      status: "ACTIVE",
    },
    select: {
      id: true,
    },
  });

  if (!store) {
    throw new Error("STORE_NOT_FOUND");
  }

  // 2. Create a persistent synchronization job.
  const job = await prisma.syncJob.create({
    data: {
      organizationId,
      storeId,
      operation: "IMPORT_ORDERS",
      status: "PENDING",
      payload: {
        startDate: startDate?.toISOString() ?? null,
        endDate: endDate?.toISOString() ?? null,
      },
    },
  });

  const result: TrendyolOrderSyncResult = {
    jobId: job.id,
    storeId,
    status: "FAILED",
    totalFetched: 0,
    totalProcessed: 0,
    totalFailed: 0,
    failedOrders: [],
  };

  try {
    // 3. Mark the job as running.
    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status: "RUNNING",
        startedAt: new Date(),
        attempts: { increment: 1 },
      },
    });

    // 4. Create the account-specific connector.
    const mockMode = process.env.MARKETPLACE_MOCK_MODE === "true";

    // Never allow simulated marketplace data in production.
    if (mockMode && process.env.NODE_ENV === "production") {
      throw new Error("Mock marketplace mode is disabled in production");
    }

    const connector = mockMode
      ? createMockTrendyolConnector(storeId)
      : await createTrendyolConnector(storeId, organizationId);
    // 5. Retrieve and import orders page by page.
    let completedPagination = false;

    for (let page = 0; page < MAX_PAGES; page++) {
      const params: OrderSyncParams = {
        page,
        pageSize: PAGE_SIZE,
        startDate,
        endDate,
      };

      const orders = await connector.fetchOrders(params);

      result.totalFetched += orders.length;

      for (const order of orders) {
        try {
          await importFetchedTrendyolOrder({
            organizationId,
            storeId,
            order,
          });

          result.totalProcessed++;
        } catch (error) {
          result.totalFailed++;

          result.failedOrders.push({
            externalOrderId: order.externalOrderId,
            message:
              error instanceof Error
                ? error.message
                : "Unknown order import error",
          });
        }
      }

      if (orders.length < PAGE_SIZE) {
        completedPagination = true;
        break;
      }
    }

    if (!completedPagination) {
      throw new Error(
        "Pagination limit reached. Run another synchronization with a narrower date range.",
      );
    }

    // 6. Mark partial imports as failed so they can
    // be investigated and retried later.
    if (result.totalFailed > 0) {
      result.status = "FAILED";
    } else {
      result.status = "SUCCESS";
    }

    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status: result.status,
        finishedAt: new Date(),

        totalFetched: result.totalFetched,
        totalProcessed: result.totalProcessed,
        totalFailed: result.totalFailed,

        result: {
          failedOrders: result.failedOrders,
        },

        lastError:
          result.totalFailed > 0
            ? `${result.totalFailed} of ${result.totalFetched} packages failed to import`
            : null,
      },
    });

    return result;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown synchronization error";

    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status: "FAILED",
        finishedAt: new Date(),

        totalFetched: result.totalFetched,
        totalProcessed: result.totalProcessed,
        totalFailed: result.totalFailed,

        result: {
          failedOrders: result.failedOrders,
          synchronizationError: message,
        },

        lastError: message.slice(0, 2000),
      },
    });

    throw error;
  }
}
