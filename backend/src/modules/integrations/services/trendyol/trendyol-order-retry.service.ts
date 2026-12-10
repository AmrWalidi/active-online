import { prisma } from "../../../../config/prisma";
import { Prisma } from "@prisma/client";
import { createTrendyolConnector } from "../../connectors/trendyol/trendyol.factory";
import { createMockTrendyolConnector } from "../../connectors/mock/mock-trendyol.factory";
import {
  OrderSyncParams,
  MarketplaceOrder,
} from "../../core/marketplace.types";
import { importFetchedTrendyolOrder } from "../order-import.service";

const PAGE_SIZE = 200;
const MAX_PAGES = 50;

interface RetryJobParams {
  organizationId: string;
  jobId: string;
}

export async function getRetryableTrendyolSyncJob({
  organizationId,
  jobId,
}: RetryJobParams) {
  // 1. Find the job belonging to this organization.
  const job = await prisma.syncJob.findFirst({
    where: {
      id: jobId,
      organizationId,
    },
    include: {
      store: {
        select: {
          id: true,
          platform: true,
          status: true,
        },
      },
    },
  });

  if (!job) {
    throw new Error("SYNC_JOB_NOT_FOUND");
  }

  // 2. Only order-import jobs can use this retry service.
  if (job.operation !== "IMPORT_ORDERS") {
    throw new Error("INVALID_SYNC_OPERATION");
  }

  // 3. Only failed jobs can be retried.
  if (job.status !== "FAILED") {
    throw new Error("SYNC_JOB_NOT_RETRYABLE");
  }

  // 4. Enforce the maximum retry attempts.
  if (job.attempts >= job.maxAttempts) {
    throw new Error("MAX_RETRY_ATTEMPTS_REACHED");
  }

  // 5. Verify the marketplace account is still active.
  if (job.store.platform !== "TRENDYOL" || job.store.status !== "ACTIVE") {
    throw new Error("STORE_NOT_AVAILABLE");
  }

  return job;
}

export function extractTrendyolRetryData(
  job: Awaited<ReturnType<typeof getRetryableTrendyolSyncJob>>,
) {
  // 1. Validate the original synchronization payload.
  if (
    !job.payload ||
    typeof job.payload !== "object" ||
    Array.isArray(job.payload)
  ) {
    throw new Error("INVALID_SYNC_PAYLOAD");
  }

  const payload = job.payload as Prisma.JsonObject;

  // 2. Parse the original date range.
  const parseDate = (value: Prisma.JsonValue | undefined): Date | undefined => {
    if (value === null || value === undefined) {
      return undefined;
    }

    if (typeof value !== "string") {
      throw new Error("INVALID_SYNC_DATE");
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      throw new Error("INVALID_SYNC_DATE");
    }

    return date;
  };

  const startDate = parseDate(payload.startDate);
  const endDate = parseDate(payload.endDate);

  if (startDate && endDate && startDate >= endDate) {
    throw new Error("INVALID_SYNC_DATE_RANGE");
  }

  // 3. Validate the previous synchronization result.
  if (
    !job.result ||
    typeof job.result !== "object" ||
    Array.isArray(job.result)
  ) {
    throw new Error("INVALID_SYNC_RESULT");
  }

  const result = job.result as Prisma.JsonObject;
  const failedOrders = result.failedOrders;

  if (!Array.isArray(failedOrders)) {
    throw new Error("INVALID_FAILED_ORDERS");
  }

  // 4. Extract unique external order IDs.
  const failedOrderIds = [
    ...new Set(
      failedOrders.map((order) => {
        if (
          !order ||
          typeof order !== "object" ||
          Array.isArray(order) ||
          typeof order.externalOrderId !== "string" ||
          !order.externalOrderId.trim()
        ) {
          throw new Error("INVALID_FAILED_ORDER_DATA");
        }

        return order.externalOrderId;
      }),
    ),
  ];

  if (failedOrderIds.length === 0) {
    throw new Error("NO_FAILED_ORDERS_TO_RETRY");
  }

  return {
    startDate,
    endDate,
    failedOrderIds,
  };
}

export async function fetchFailedTrendyolOrders({
  organizationId,
  storeId,
  startDate,
  endDate,
  failedOrderIds,
}: {
  organizationId: string;
  storeId: string;
  startDate?: Date;
  endDate?: Date;
  failedOrderIds: string[];
}): Promise<MarketplaceOrder[]> {
  const mockMode = process.env.MARKETPLACE_MOCK_MODE === "true";

  if (mockMode && process.env.NODE_ENV === "production") {
    throw new Error("Mock marketplace mode is disabled in production");
  }

  const connector = mockMode
    ? createMockTrendyolConnector(storeId)
    : await createTrendyolConnector(storeId, organizationId);

  const failedIds = new Set(failedOrderIds);
  const matchedOrders = new Map<string, MarketplaceOrder>();

  let completedPagination = false;

  for (let page = 0; page < MAX_PAGES; page++) {
    const params: OrderSyncParams = {
      page,
      pageSize: PAGE_SIZE,
      startDate,
      endDate,
    };

    const orders = await connector.fetchOrders(params);

    for (const order of orders) {
      if (failedIds.has(order.externalOrderId)) {
        matchedOrders.set(order.externalOrderId, order);
      }
    }

    if (orders.length < PAGE_SIZE) {
      completedPagination = true;
      break;
    }
  }

  if (!completedPagination) {
    throw new Error("RETRY_PAGINATION_LIMIT_REACHED");
  }

  const missingIds = failedOrderIds.filter((id) => !matchedOrders.has(id));

  if (missingIds.length > 0) {
    throw new Error(`FAILED_ORDERS_NOT_FOUND:${missingIds.join(",")}`);
  }

  return [...matchedOrders.values()];
}

export async function retryFailedTrendyolOrders({
  organizationId,
  jobId,
}: RetryJobParams): Promise<{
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
}> {
  // 1. Validate the original job.
  const job = await getRetryableTrendyolSyncJob({
    organizationId,
    jobId,
  });

  const retryData = extractTrendyolRetryData(job);

  // 2. Atomically claim the job to prevent concurrent retries.
  const claim = await prisma.syncJob.updateMany({
    where: {
      id: jobId,
      organizationId,
      status: "FAILED",
      attempts: {
        lt: job.maxAttempts,
      },
    },
    data: {
      status: "RUNNING",
      startedAt: new Date(),
      finishedAt: null,
      attempts: {
        increment: 1,
      },
    },
  });

  if (claim.count !== 1) {
    throw new Error("SYNC_JOB_NOT_RETRYABLE");
  }

  const result = {
    jobId,
    storeId: job.storeId,
    status: "FAILED" as "SUCCESS" | "FAILED",
    totalFetched: 0,
    totalProcessed: 0,
    totalFailed: 0,
    failedOrders: [] as {
      externalOrderId: string;
      message: string;
    }[],
  };

  const processedIds = new Set<string>();

  let synchronizationError: string | null = null;

  // 3. Fetch and import the previously failed marketplace orders.
  try {
    const orders = await fetchFailedTrendyolOrders({
      organizationId,
      storeId: job.storeId,
      startDate: retryData.startDate,
      endDate: retryData.endDate,
      failedOrderIds: retryData.failedOrderIds,
    });

    result.totalFetched = orders.length;

    // 4. Import each failed order independently.
    for (const order of orders) {
      try {
        await importFetchedTrendyolOrder({
          organizationId,
          storeId: job.storeId,
          order,
        });

        result.totalProcessed++;
        processedIds.add(order.externalOrderId);
      } catch (error) {
        result.failedOrders.push({
          externalOrderId: order.externalOrderId,
          message:
            error instanceof Error
              ? error.message
              : "Unknown order import error",
        });
      }
    }
  } catch (error) {
    synchronizationError =
      error instanceof Error ? error.message : "Unknown retry error";

    // Orders not successfully processed remain eligible for retry.
    const remainingIds = retryData.failedOrderIds.filter(
      (id) => !processedIds.has(id),
    );

    result.failedOrders = remainingIds.map((id) => ({
      externalOrderId: id,
      message: synchronizationError!,
    }));
  }

  // 5. Determine the final status.
  result.totalFailed = result.failedOrders.length;
  result.status = result.totalFailed > 0 ? "FAILED" : "SUCCESS";

  // 6. Persist the result separately from the execution try/catch.
  // A persistence failure must not be mistaken for an order import failure.
  const persistence = await prisma.syncJob.updateMany({
    where: {
      id: jobId,
      organizationId,
      status: "RUNNING",
    },
    data: {
      status: result.status,
      finishedAt: new Date(),
      totalFetched: result.totalFetched,
      totalProcessed: result.totalProcessed,
      totalFailed: result.totalFailed,
      result: {
        failedOrders: result.failedOrders,
        ...(synchronizationError ? { synchronizationError } : {}),
        lastRetryAt: new Date().toISOString(),
      },
      lastError: synchronizationError
        ? synchronizationError.slice(0, 2000)
        : result.totalFailed > 0
          ? `${result.totalFailed} of ${result.totalFetched} retried packages failed`
          : null,
    },
  });

  if (persistence.count !== 1) {
    throw new Error("SYNC_JOB_RESULT_PERSISTENCE_FAILED");
  }

  return result;
}
