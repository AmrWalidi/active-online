import { Prisma } from "@prisma/client";
import { prisma } from "../../../../config/prisma";

import { createTrendyolConnector } from "../../connectors/trendyol/trendyol.factory";
import { createMockTrendyolConnector } from "../../connectors/mock/mock-trendyol.factory";

interface CheckTrendyolListingStatusBatchParams {
  organizationId: string;
  storeId: string;
  listingId: string;
}

export async function checkTrendyolListingStatusBatch({
  organizationId,
  storeId,
  listingId,
}: CheckTrendyolListingStatusBatchParams) {
  // 1. Retrieve the listing and its marketplace variants.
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

  // 2. Retrieve the pending status batch metadata.
  const metadata =
    listing.metadata &&
    typeof listing.metadata === "object" &&
    !Array.isArray(listing.metadata)
      ? (listing.metadata as Prisma.JsonObject)
      : {};

  const batchRequestId =
    typeof metadata.statusBatchRequestId === "string"
      ? metadata.statusBatchRequestId.trim()
      : "";

  const requestedStatus = metadata.requestedListingStatus;

  if (!batchRequestId || !metadata.statusUpdateSubmittedAt) {
    throw new Error("TRENDYOL_LISTING_STATUS_BATCH_NOT_FOUND");
  }

  if (requestedStatus !== "ACTIVE" && requestedStatus !== "INACTIVE") {
    throw new Error("TRENDYOL_LISTING_STATUS_BATCH_METADATA_INVALID");
  }

  // 3. Select the real or mock connector.
  const mockMode = process.env.MARKETPLACE_MOCK_MODE === "true";

  if (mockMode && process.env.NODE_ENV === "production") {
    throw new Error("Mock marketplace mode is disabled in production");
  }

  const connector = mockMode
    ? createMockTrendyolConnector(storeId)
    : await createTrendyolConnector(storeId, organizationId);

  if (!connector.getListingStatusBatchResult) {
    throw new Error("TRENDYOL_LISTING_STATUS_BATCH_CHECK_NOT_SUPPORTED");
  }

  // 4. Retrieve the batch result.
  const batch = await connector.getListingStatusBatchResult(batchRequestId);

  if (batch.batchRequestId !== batchRequestId) {
    throw new Error("TRENDYOL_LISTING_STATUS_BATCH_ID_MISMATCH");
  }

  // 5. Validate the returned variant barcodes.
  const expectedBarcodes = listing.variants.map(
    (item) => item.externalBarcode ?? item.variant.barcode,
  );

  if (
    expectedBarcodes.length === 0 ||
    expectedBarcodes.some(
      (barcode) => typeof barcode !== "string" || !barcode.trim(),
    )
  ) {
    throw new Error("TRENDYOL_LISTING_VARIANT_BARCODE_MISSING");
  }

  const normalizedExpectedBarcodes = expectedBarcodes.map((barcode) =>
    barcode!.trim(),
  );

  if (
    new Set(normalizedExpectedBarcodes).size !==
    normalizedExpectedBarcodes.length
  ) {
    throw new Error("DUPLICATE_TRENDYOL_LISTING_BARCODE");
  }

  if (batch.items.length === 0) {
    return {
      listingId: listing.id,
      batchRequestId,
      status: "PENDING",
      message: "Trendyol has not returned batch items yet",
    };
  }

  const returnedBarcodes = batch.items.map((item) =>
    item.requestItem?.barcode?.trim(),
  );

  if (
    returnedBarcodes.some(
      (barcode) => typeof barcode !== "string" || !barcode,
    ) ||
    new Set(returnedBarcodes).size !== returnedBarcodes.length ||
    returnedBarcodes.length !== normalizedExpectedBarcodes.length ||
    normalizedExpectedBarcodes.some(
      (barcode) => !returnedBarcodes.includes(barcode),
    )
  ) {
    throw new Error("TRENDYOL_LISTING_STATUS_BATCH_VARIANT_MAPPING_INVALID");
  }

  // 6. Classify the batch result.
  const successfulItems = batch.items.filter(
    (item) => item.status.toUpperCase() === "SUCCESS",
  );

  const failedItems = batch.items.filter(
    (item) => item.status.toUpperCase() === "FAILED",
  );

  const pendingItems = batch.items.filter(
    (item) => !["SUCCESS", "FAILED"].includes(item.status.toUpperCase()),
  );

  const isPending = pendingItems.length > 0;
  const hasFailures = failedItems.length > 0;
  const isComplete = !isPending;

  const nextStatus = isPending
    ? listing.status
    : hasFailures
      ? listing.status
      : requestedStatus;

  const failureReasons = failedItems.flatMap(
    (item) => item.failureReasons ?? [],
  );

  // 7. Persist the confirmed result.
  await prisma.marketplaceListing.update({
    where: {
      id: listing.id,
    },
    data: {
      status: nextStatus,
      syncStatus: isPending ? undefined : hasFailures ? "FAILED" : "SUCCESS",
      lastSyncedAt: isComplete ? new Date() : undefined,
      lastSyncError: isPending
        ? undefined
        : hasFailures
          ? failureReasons.join("; ") ||
            "One or more listing status updates failed"
          : null,
      metadata: {
        ...metadata,
        statusBatchStatus: isPending
          ? "PENDING"
          : hasFailures
            ? "FAILED"
            : "SUCCESS",
        statusBatchItemCount: batch.items.length,
        statusBatchFailedItemCount: failedItems.length,
        statusBatchCheckedAt: new Date().toISOString(),
        statusBatchCompletedAt: isComplete ? new Date().toISOString() : null,
        statusBatchFailureReasons: failureReasons,
      } as Prisma.InputJsonValue,
    },
  });

  return {
    listingId: listing.id,
    batchRequestId,
    status: isPending ? "PENDING" : hasFailures ? "FAILED" : "SUCCESS",
    requestedStatus,
    currentStatus: nextStatus,
    totalItems: batch.items.length,
    successfulItems: successfulItems.length,
    failedItems: failedItems.length,
    pendingItems: pendingItems.length,
    failureReasons,
  };
}
