import { Prisma } from "@prisma/client";
import { prisma } from "../../../../config/prisma";

import { createTrendyolConnector } from "../../connectors/trendyol/trendyol.factory";
import { createMockTrendyolConnector } from "../../connectors/mock/mock-trendyol.factory";

interface CheckTrendyolStockBatchParams {
  organizationId: string;
  jobId: string;
}

export async function checkTrendyolStockBatch({
  organizationId,
  jobId,
}: CheckTrendyolStockBatchParams) {
  // 1. Find the stock synchronization job.
  const job = await prisma.syncJob.findFirst({
    where: {
      id: jobId,
      organizationId,
      operation: "SYNC_STOCK",
    },
    include: {
      store: {
        select: {
          id: true,
          platform: true,
        },
      },
    },
  });

  if (!job) {
    throw new Error("SYNC_JOB_NOT_FOUND");
  }

  if (job.store.platform !== "TRENDYOL") {
    throw new Error("INVALID_MARKETPLACE_PLATFORM");
  }

  // Already completed jobs do not need another poll.
  if (job.status === "SUCCESS" || job.status === "FAILED") {
    return {
      jobId: job.id,
      status: job.status,
      message: "Stock synchronization job is already completed",
      totalFetched: job.totalFetched,
      totalProcessed: job.totalProcessed,
      totalFailed: job.totalFailed,
    };
  }

  if (job.status !== "RUNNING") {
    throw new Error("SYNC_JOB_NOT_RUNNING");
  }

  // 2. Retrieve the saved batch request ID.
  const previousResult =
    job.result && typeof job.result === "object" && !Array.isArray(job.result)
      ? (job.result as Prisma.JsonObject)
      : {};

  const batchRequestId = previousResult.batchRequestId;

  if (typeof batchRequestId !== "string" || !batchRequestId.trim()) {
    throw new Error("TRENDYOL_BATCH_REQUEST_ID_MISSING");
  }

  // 3. Retrieve the batch status from Trendyol.
  const mockMode = process.env.MARKETPLACE_MOCK_MODE === "true";

  if (mockMode && process.env.NODE_ENV === "production") {
    throw new Error("Mock marketplace mode is disabled in production");
  }

  const submittedItems = Array.isArray(previousResult.items)
    ? previousResult.items.filter(
        (item): item is Prisma.JsonObject =>
          typeof item === "object" && item !== null && !Array.isArray(item),
      )
    : [];

  const batch = mockMode
    ? {
        batchRequestId,
        items: submittedItems.map((item) => ({
          requestItem: {
            barcode:
              typeof item.barcode === "string" ? item.barcode : undefined,
            quantity:
              typeof item.quantity === "number" ? item.quantity : undefined,
          },
          status: "SUCCESS",
          failureReasons: [],
        })),
        itemCount: submittedItems.length,
        failedItemCount: 0,
        batchRequestType: "STOCK" as const,
      }
    : await (async () => {
        const connector = await createTrendyolConnector(
          job.storeId,
          organizationId,
        );

        if (!connector.getStockBatchResult) {
          throw new Error("STOCK_BATCH_STATUS_NOT_SUPPORTED");
        }

        return connector.getStockBatchResult(batchRequestId);
      })();

  // 4. Count successful, failed, and pending items.
  const items = batch.items ?? [];

  const successfulItems = items.filter(
    (item) => item.status.trim().toUpperCase() === "SUCCESS",
  );

  const failedItems = items.filter(
    (item) => item.status.trim().toUpperCase() === "FAILED",
  );
  const totalProcessed = successfulItems.length;
  const totalFailed = failedItems.length;

  // Unknown statuses are treated as pending.
  const allItemsReturned = items.length === job.totalFetched;

  const allItemsTerminal = totalProcessed + totalFailed === job.totalFetched;

  const submittedBarcodes = new Set(
    submittedItems
      .map((item) => item.barcode)
      .filter((barcode): barcode is string => typeof barcode === "string"),
  );

  const returnedBarcodes = items
    .map((item) => item.requestItem?.barcode)
    .filter((barcode): barcode is string => typeof barcode === "string");

  const uniqueReturnedBarcodes = new Set(returnedBarcodes);

  const hasValidBarcodeResults =
    submittedBarcodes.size === job.totalFetched &&
    uniqueReturnedBarcodes.size === returnedBarcodes.length &&
    returnedBarcodes.every((barcode) => submittedBarcodes.has(barcode)) &&
    returnedBarcodes.length === job.totalFetched;

  // 5. Collect failure details.
  const failureDetails = failedItems.map((item) => ({
    barcode: item.requestItem?.barcode ?? null,
    status: item.status,
    failureReasons: item.failureReasons ?? [],
  }));

  const submittedByBarcode = new Map<
    string,
    { marketplaceVariantId: string; quantity: number }
  >();

  for (const item of submittedItems) {
    const barcode = item.barcode;
    const marketplaceVariantId = item.marketplaceVariantId;
    const quantity = item.quantity;

    if (
      typeof barcode === "string" &&
      typeof marketplaceVariantId === "string" &&
      typeof quantity === "number" &&
      Number.isInteger(quantity) &&
      quantity >= 0
    ) {
      submittedByBarcode.set(barcode, {
        marketplaceVariantId,
        quantity,
      });
    }
  }

  const hasValidSubmissionMappings =
    submittedByBarcode.size === job.totalFetched;

  const hasMappingIntegrityFailure =
    submittedItems.length !== job.totalFetched || !hasValidSubmissionMappings;

  const isCompleted =
    hasMappingIntegrityFailure ||
    (allItemsReturned && allItemsTerminal && hasValidBarcodeResults);

  const status = hasMappingIntegrityFailure
    ? "FAILED"
    : !isCompleted
      ? "RUNNING"
      : totalFailed > 0
        ? "FAILED"
        : "SUCCESS";

  const errorMessage = hasMappingIntegrityFailure
    ? "Trendyol stock batch submission mappings are invalid"
    : totalFailed > 0
      ? `${totalFailed} Trendyol stock update item(s) failed`
      : null;

  // 6. Persist the latest batch results.
  const result = {
    ...previousResult,
    batchRequestId,
    batchAccepted: true,
    batchStatus: status,
    totalFetched: job.totalFetched,
    totalProcessed,
    totalFailed,
    pendingItems: Math.max(job.totalFetched - totalProcessed - totalFailed, 0),
    failureDetails,
    checkedAt: new Date().toISOString(),
  };

  // Persist successful items only after validating the complete mapping.
  if (hasValidBarcodeResults && hasValidSubmissionMappings) {
    const updatesToPersist = successfulItems.map((item) => {
      const barcode = item.requestItem?.barcode;

      if (!barcode) {
        throw new Error("TRENDYOL_SUCCESSFUL_ITEM_BARCODE_MISSING");
      }

      const submitted = submittedByBarcode.get(barcode);

      if (!submitted) {
        throw new Error("TRENDYOL_SUBMITTED_VARIANT_MAPPING_MISSING");
      }

      return {
        marketplaceVariantId: submitted.marketplaceVariantId,
        quantity: submitted.quantity,
      };
    });

    await prisma.$transaction(async (tx) => {
      for (const update of updatesToPersist) {
        const result = await tx.marketplaceListingVariant.updateMany({
          where: {
            id: update.marketplaceVariantId,
            listing: {
              organizationId,
              storeId: job.storeId,
            },
          },
          data: {
            stockQuantity: update.quantity,
          },
        });

        if (result.count !== 1) {
          throw new Error("MARKETPLACE_VARIANT_UPDATE_FAILED");
        }
      }
    });
  }

  const updatedJob = await prisma.syncJob.update({
    where: {
      id: job.id,
    },
    data: {
      status,
      totalProcessed,
      totalFailed,
      finishedAt: isCompleted ? new Date() : null,
      result: result as Prisma.InputJsonValue,
      lastError: errorMessage,
    },
  });

  return {
    jobId: updatedJob.id,
    batchRequestId,
    status: updatedJob.status,
    totalFetched: updatedJob.totalFetched,
    totalProcessed: updatedJob.totalProcessed,
    totalFailed: updatedJob.totalFailed,
    pendingItems: result.pendingItems,
    failureDetails,
  };
}
