import { Prisma } from "@prisma/client";
import { prisma } from "../../../../config/prisma";

import { createTrendyolConnector } from "../../connectors/trendyol/trendyol.factory";

interface CheckTrendyolPriceBatchParams {
  organizationId: string;
  jobId: string;
}

export async function checkTrendyolPriceBatch({
  organizationId,
  jobId,
}: CheckTrendyolPriceBatchParams) {
  // 1. Find the price synchronization job.
  const job = await prisma.syncJob.findFirst({
    where: {
      id: jobId,
      organizationId,
      operation: "SYNC_PRICES",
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
      message: "Price synchronization job is already completed",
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
  const connector = await createTrendyolConnector(job.storeId, organizationId);

  if (!connector.getStockBatchResult) {
    throw new Error("PRICE_BATCH_STATUS_NOT_SUPPORTED");
  }

  // Trendyol uses the same batch-status endpoint for price and stock updates.
  const batch = await connector.getStockBatchResult(batchRequestId);

  // 4. Count successful, failed, and pending items.
  const items = batch.items ?? [];

  const successfulItems = items.filter(
    (item) => item.status.trim().toUpperCase() === "SUCCESS",
  );

  const failedItems = items.filter(
    (item) => item.status.trim().toUpperCase() === "FAILED",
  );

  const submittedItems = Array.isArray(previousResult.items)
    ? previousResult.items.filter(
        (item): item is Prisma.JsonObject =>
          typeof item === "object" && item !== null && !Array.isArray(item),
      )
    : [];

  const totalProcessed = successfulItems.length;
  const totalFailed = failedItems.length;

  const allItemsReturned = items.length === job.totalFetched;

  const allItemsTerminal = totalProcessed + totalFailed === job.totalFetched;

  // 5. Validate submitted and returned barcode mappings.
  const submittedBarcodes = new Set(
    submittedItems
      .map((item) => item.barcode)
      .filter(
        (barcode): barcode is string =>
          typeof barcode === "string" && barcode.trim().length > 0,
      ),
  );

  const returnedBarcodes = items
    .map((item) => item.requestItem?.barcode)
    .filter(
      (barcode): barcode is string =>
        typeof barcode === "string" && barcode.trim().length > 0,
    );

  const uniqueReturnedBarcodes = new Set(returnedBarcodes);

  const hasValidBarcodeResults =
    submittedBarcodes.size === job.totalFetched &&
    uniqueReturnedBarcodes.size === returnedBarcodes.length &&
    returnedBarcodes.every((barcode) => submittedBarcodes.has(barcode)) &&
    returnedBarcodes.length === job.totalFetched;

  // 6. Collect failure details.
  const failureDetails = failedItems.map((item) => ({
    barcode: item.requestItem?.barcode ?? null,
    status: item.status,
    failureReasons: item.failureReasons ?? [],
  }));

  const submittedByBarcode = new Map<
    string,
    {
      marketplaceVariantId: string;
      price: number;
    }
  >();

  for (const item of submittedItems) {
    const barcode = item.barcode;
    const marketplaceVariantId = item.marketplaceVariantId;
    const price = item.price;

    if (
      typeof barcode === "string" &&
      barcode.trim().length > 0 &&
      typeof marketplaceVariantId === "string" &&
      typeof price === "number" &&
      Number.isFinite(price) &&
      price > 0
    ) {
      submittedByBarcode.set(barcode, {
        marketplaceVariantId,
        price,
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
    ? "Trendyol price batch submission mappings are invalid"
    : totalFailed > 0
      ? `${totalFailed} Trendyol price update item(s) failed`
      : null;

  // 7. Prepare successful marketplace price updates.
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
      price: submitted.price,
    };
  });

  // Persist only successful items after validating the complete mapping.
  if (hasValidBarcodeResults && hasValidSubmissionMappings) {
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
            price: update.price,
          },
        });

        if (result.count !== 1) {
          throw new Error("MARKETPLACE_VARIANT_UPDATE_FAILED");
        }
      }
    });
  }

  // 8. Persist the latest batch results.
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
