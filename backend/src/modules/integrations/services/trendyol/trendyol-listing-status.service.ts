import { Prisma } from "@prisma/client";
import { prisma } from "../../../../config/prisma";

import { createTrendyolConnector } from "../../connectors/trendyol/trendyol.factory";
import { createMockTrendyolConnector } from "../../connectors/mock/mock-trendyol.factory";

interface UpdateTrendyolListingStatusParams {
  organizationId: string;
  storeId: string;
  listingId: string;
  status: "ACTIVE" | "INACTIVE";
}

export async function updateTrendyolListingStatus({
  organizationId,
  storeId,
  listingId,
  status,
}: UpdateTrendyolListingStatusParams) {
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

  if (!listing.externalProductId) {
    throw new Error("TRENDYOL_EXTERNAL_PRODUCT_ID_NOT_AVAILABLE");
  }

  if (listing.status === "PENDING") {
    throw new Error("TRENDYOL_PRODUCT_PUBLISHING_STILL_PENDING");
  }

  if (listing.status === "ERROR" || listing.status === "DRAFT") {
    throw new Error("TRENDYOL_LISTING_NOT_READY");
  }

  if (listing.status === status) {
    return {
      listingId: listing.id,
      status: listing.status,
      message: "Listing already has the requested status",
    };
  }

  if (listing.status === "BLOCKED") {
    throw new Error("TRENDYOL_LISTING_IS_BLOCKED");
  }

  // 2. Collect and validate marketplace variant barcodes.
  const barcodes = listing.variants.map(
    (item) => item.externalBarcode ?? item.variant.barcode,
  );

  if (
    barcodes.length === 0 ||
    barcodes.some((barcode) => typeof barcode !== "string" || !barcode.trim())
  ) {
    throw new Error("TRENDYOL_LISTING_VARIANT_BARCODE_MISSING");
  }

  const normalizedBarcodes = barcodes.map((barcode) => barcode!.trim());

  if (new Set(normalizedBarcodes).size !== normalizedBarcodes.length) {
    throw new Error("DUPLICATE_TRENDYOL_LISTING_BARCODE");
  }

  const metadata =
    listing.metadata &&
    typeof listing.metadata === "object" &&
    !Array.isArray(listing.metadata)
      ? (listing.metadata as Prisma.JsonObject)
      : {};

  const previousBatchStatus = metadata.statusBatchStatus;

  if (
    typeof metadata.statusBatchRequestId === "string" &&
    metadata.statusBatchRequestId.trim() &&
    previousBatchStatus !== "SUCCESS" &&
    previousBatchStatus !== "FAILED"
  ) {
    throw new Error("TRENDYOL_LISTING_STATUS_UPDATE_ALREADY_PENDING");
  }

  // 3. Select the real or mock connector.
  const mockMode = process.env.MARKETPLACE_MOCK_MODE === "true";

  if (mockMode && process.env.NODE_ENV === "production") {
    throw new Error("Mock marketplace mode is disabled in production");
  }

  const connector = mockMode
    ? createMockTrendyolConnector(storeId)
    : await createTrendyolConnector(storeId, organizationId);

  // 4. Submit the listing status update.
  const updateResult = await connector.updateListingStatus(
    listing.externalProductId,
    normalizedBarcodes,
    status,
  );

  if (!updateResult.success || !updateResult.externalId?.trim()) {
    throw new Error(
      updateResult.message || "TRENDYOL_LISTING_STATUS_UPDATE_FAILED",
    );
  }

  const batchRequestId = updateResult.externalId.trim();

  // 5. Persist the pending status update.

  await prisma.marketplaceListing.update({
    where: {
      id: listing.id,
    },
    data: {
      metadata: {
        ...metadata,
        statusBatchRequestId: batchRequestId,
        requestedListingStatus: status,
        statusUpdateSubmittedAt: new Date().toISOString(),
        statusBatchStatus: "PENDING",
        statusBatchCompletedAt: null,
        statusBatchFailureReasons: [],
      } as Prisma.InputJsonValue,
    },
  });

  return {
    listingId: listing.id,
    currentStatus: listing.status,
    requestedStatus: status,
    batchRequestId,
    message: updateResult.message,
  };
}
