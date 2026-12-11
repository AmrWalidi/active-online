import { Prisma } from "@prisma/client";
import { prisma } from "../../../../config/prisma";

import { createTrendyolConnector } from "../../connectors/trendyol/trendyol.factory";
import { createMockTrendyolConnector } from "../../connectors/mock/mock-trendyol.factory";

interface CheckTrendyolProductBatchParams {
  organizationId: string;
  storeId: string;
  listingId: string;
}

export async function checkTrendyolProductBatch({
  organizationId,
  storeId,
  listingId,
}: CheckTrendyolProductBatchParams) {
  // 1. Retrieve the marketplace listing.
  const listing = await prisma.marketplaceListing.findFirst({
    where: {
      id: listingId,
      organizationId,
      storeId,
      store: {
        platform: "TRENDYOL",
        status: "ACTIVE",
      },
    },
    include: {
      variants: {
        include: {
          variant: {
            select: {
              id: true,
              sku: true,
              barcode: true,
            },
          },
        },
      },
    },
  });

  if (!listing) {
    throw new Error("MARKETPLACE_LISTING_NOT_FOUND");
  }

  if (listing.status !== "PENDING") {
    return {
      listingId: listing.id,
      status: listing.status,
      message: "Product publishing batch is already completed",
    };
  }

  // 2. Retrieve the saved publishing batch ID.
  const metadata =
    listing.metadata &&
    typeof listing.metadata === "object" &&
    !Array.isArray(listing.metadata)
      ? (listing.metadata as Prisma.JsonObject)
      : {};

  const batchRequestId = metadata.publishBatchRequestId;

  if (typeof batchRequestId !== "string" || !batchRequestId.trim()) {
    throw new Error("TRENDYOL_PRODUCT_BATCH_REQUEST_ID_MISSING");
  }

  // 3. Select the real or mock connector.
  const mockMode = process.env.MARKETPLACE_MOCK_MODE === "true";

  if (mockMode && process.env.NODE_ENV === "production") {
    throw new Error("Mock marketplace mode is disabled in production");
  }

  const connector = mockMode
    ? createMockTrendyolConnector(storeId)
    : await createTrendyolConnector(storeId, organizationId);

  if (!connector.getProductBatchResult) {
    throw new Error("PRODUCT_BATCH_STATUS_NOT_SUPPORTED");
  }

  // 4. Retrieve the publishing batch status.
  const batch = await connector.getProductBatchResult(batchRequestId);

  if (batch.batchRequestId !== batchRequestId) {
    throw new Error("TRENDYOL_PRODUCT_BATCH_ID_MISMATCH");
  }

  // 5. Validate returned batch items against listing variants.
  const submittedBarcodes = listing.variants
    .map((item) => item.externalBarcode ?? item.variant.barcode)
    .filter(
      (barcode): barcode is string =>
        typeof barcode === "string" && barcode.trim().length > 0,
    );

  const submittedBarcodeSet = new Set(submittedBarcodes);

  if (
    submittedBarcodes.length !== listing.variants.length ||
    submittedBarcodeSet.size !== listing.variants.length
  ) {
    throw new Error("TRENDYOL_SUBMITTED_VARIANT_BARCODES_INVALID");
  }

  const items = batch.items ?? [];

  const returnedBarcodes = items
    .map((item) => item.requestItem?.barcode)
    .filter(
      (barcode): barcode is string =>
        typeof barcode === "string" && barcode.trim().length > 0,
    );

  const returnedBarcodeSet = new Set(returnedBarcodes);

  const hasValidBarcodeResults =
    returnedBarcodes.length === items.length &&
    returnedBarcodeSet.size === returnedBarcodes.length &&
    returnedBarcodes.every((barcode) => submittedBarcodeSet.has(barcode)) &&
    items.length === listing.variants.length;

  if (!hasValidBarcodeResults) {
    throw new Error("TRENDYOL_PRODUCT_BATCH_MAPPING_INVALID");
  }

  // 6. Count successful, failed, and pending items.
  const successfulItems = items.filter(
    (item) => item.status.trim().toUpperCase() === "SUCCESS",
  );

  const failedItems = items.filter(
    (item) => item.status.trim().toUpperCase() === "FAILED",
  );

  const totalProcessed = successfulItems.length;
  const totalFailed = failedItems.length;

  // Unknown statuses remain pending.
  const pendingItems = Math.max(
    listing.variants.length - totalProcessed - totalFailed,
    0,
  );

  const isCompleted = pendingItems === 0;

  const status = !isCompleted
    ? "PENDING"
    : totalFailed > 0
      ? "ERROR"
      : "ACTIVE";

  const failureDetails = failedItems.map((item) => ({
    barcode: item.requestItem?.barcode ?? null,
    status: item.status,
    failureReasons: item.failureReasons ?? [],
  }));

  const errorMessage =
    totalFailed > 0
      ? `${totalFailed} Trendyol product publishing item(s) failed`
      : null;

  // 7. Persist the latest publishing results.
  const updatedMetadata = {
    ...metadata,
    publishBatchStatus: status,
    publishTotalProcessed: totalProcessed,
    publishTotalFailed: totalFailed,
    publishPendingItems: pendingItems,
    publishFailureDetails: failureDetails,
    publishLastCheckedAt: new Date().toISOString(),
  };

  const updatedListing = await prisma.marketplaceListing.update({
    where: {
      id: listing.id,
    },
    data: {
      status,
      syncStatus: isCompleted ? (totalFailed > 0 ? "FAILED" : "SUCCESS") : null,
      lastSyncedAt: isCompleted ? new Date() : listing.lastSyncedAt,
      lastSyncError: errorMessage,
      metadata: updatedMetadata as Prisma.InputJsonValue,
    },
  });

  return {
    listingId: updatedListing.id,
    batchRequestId,
    status: updatedListing.status,
    totalFetched: listing.variants.length,
    totalProcessed,
    totalFailed,
    pendingItems,
    failureDetails,
  };
}
