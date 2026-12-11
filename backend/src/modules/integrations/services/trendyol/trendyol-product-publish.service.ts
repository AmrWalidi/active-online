import { Prisma } from "@prisma/client";
import { prisma } from "../../../../config/prisma";

import { createTrendyolConnector } from "../../connectors/trendyol/trendyol.factory";
import { createMockTrendyolConnector } from "../../connectors/mock/mock-trendyol.factory";

import {
  MarketplaceProductInput,
  MarketplaceProductVariantInput,
} from "../../core/marketplace.types";

import { TrendyolProductPublishInput } from "../../schemas/trendyol-integrations.schemas";

interface PublishTrendyolProductParams {
  organizationId: string;
  input: TrendyolProductPublishInput;
}

export async function publishTrendyolProduct({
  organizationId,
  input,
}: PublishTrendyolProductParams) {
  const { storeId, productId } = input;

  // 1. Verify the marketplace account.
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
    throw new Error("STORE_NOT_AVAILABLE");
  }

  // 2. Verify the central product belongs to this store.
  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      organizationId,
      storeId,
      isActive: true,
      isBlocked: false,
    },
    include: {
      variants: {
        where: {
          isActive: true,
        },
        include: {
          inventory: {
            where: {
              warehouse: {
                organizationId,
              },
            },
          },
        },
        orderBy: {
          createdAt: "asc",
        },
      },
    },
  });

  if (!product) {
    throw new Error("PRODUCT_NOT_AVAILABLE_FOR_PUBLISHING");
  }

  if (product.variants.length === 0) {
    throw new Error("PRODUCT_HAS_NO_ACTIVE_VARIANTS");
  }

  // 3. Validate the requested variants.
  const requestedVariantIds = input.variants.map(
    (variant) => variant.variantId,
  );

  if (new Set(requestedVariantIds).size !== requestedVariantIds.length) {
    throw new Error("DUPLICATE_PRODUCT_VARIANT");
  }

  if (requestedVariantIds.length !== product.variants.length) {
    throw new Error("ALL_ACTIVE_VARIANTS_MUST_BE_INCLUDED");
  }

  const requestedVariantIdSet = new Set(requestedVariantIds);

  for (const variant of product.variants) {
    if (!requestedVariantIdSet.has(variant.id)) {
      throw new Error("ACTIVE_PRODUCT_VARIANT_MISSING");
    }

    if (!variant.barcode?.trim()) {
      throw new Error("PRODUCT_VARIANT_BARCODE_REQUIRED");
    }

    if (
      variant.basePrice === null ||
      !Number.isFinite(Number(variant.basePrice)) ||
      Number(variant.basePrice) <= 0
    ) {
      throw new Error("PRODUCT_VARIANT_BASE_PRICE_INVALID");
    }
  }

  // 4. Prepare marketplace-specific variant metadata.
  const requestedVariantsById = new Map(
    input.variants.map((variant) => [variant.variantId, variant]),
  );

  const barcodes = new Set<string>();

  const variants: MarketplaceProductVariantInput[] = product.variants.map(
    (variant) => {
      const requestedVariant = requestedVariantsById.get(variant.id);

      if (!requestedVariant) {
        throw new Error("ACTIVE_PRODUCT_VARIANT_MISSING");
      }

      const barcode = variant.barcode!.trim();

      if (barcodes.has(barcode)) {
        throw new Error("DUPLICATE_PRODUCT_VARIANT_BARCODE");
      }

      barcodes.add(barcode);

      const stock = variant.inventory.reduce(
        (total, inventory) => total + inventory.availableQuantity,
        0,
      );

      return {
        variantId: variant.id,
        sku: variant.sku,
        barcode,
        price: Number(variant.basePrice),
        stock,
        metadata: {
          listPrice: requestedVariant.listPrice,
          attributes: requestedVariant.attributes,
        },
      };
    },
  );

  const marketplaceProduct: MarketplaceProductInput = {
    name: product.name,
    description: product.description ?? undefined,
    variants,
    metadata: {
      productMainId: input.productMainId,
      brandId: input.brandId,
      categoryId: input.categoryId,
      vatRate: input.vatRate,
      images: input.images,
    },
  };

  // 5. Check for an existing marketplace listing.
  const existingListing = await prisma.marketplaceListing.findUnique({
    where: {
      storeId_productId: {
        storeId,
        productId,
      },
    },
    select: {
      id: true,
      externalProductId: true,
      status: true,
      metadata: true,
    },
  });

  if (existingListing?.externalProductId) {
    throw new Error("PRODUCT_ALREADY_PUBLISHED_TO_TRENDYOL");
  }

  const existingMetadata =
    existingListing?.metadata &&
    typeof existingListing.metadata === "object" &&
    !Array.isArray(existingListing.metadata)
      ? (existingListing.metadata as Prisma.JsonObject)
      : {};

  const existingBatchRequestId = existingMetadata.publishBatchRequestId;

  if (
    existingListing?.status === "PENDING" &&
    typeof existingBatchRequestId === "string" &&
    existingBatchRequestId.trim()
  ) {
    throw new Error("PRODUCT_PUBLISH_BATCH_ALREADY_PENDING");
  }

  // 6. Create or reuse the marketplace listing.
  const listing = await prisma.marketplaceListing.upsert({
    where: {
      storeId_productId: {
        storeId,
        productId,
      },
    },
    create: {
      organizationId,
      storeId,
      productId,
      status: "DRAFT",
      metadata: existingMetadata as Prisma.InputJsonValue,
    },
    update: {},
    select: {
      id: true,
      status: true,
    },
  });

  // 7. Persist central-to-marketplace variant mappings.
  await prisma.$transaction(
    product.variants.map((variant) => {
      const marketplaceVariant = variants.find(
        (item) => item.variantId === variant.id,
      );

      if (!marketplaceVariant) {
        throw new Error("MARKETPLACE_VARIANT_MAPPING_MISSING");
      }

      const requestedVariant = requestedVariantsById.get(variant.id);

      if (!requestedVariant) {
        throw new Error("REQUESTED_VARIANT_METADATA_MISSING");
      }

      return prisma.marketplaceListingVariant.upsert({
        where: {
          listingId_variantId: {
            listingId: listing.id,
            variantId: variant.id,
          },
        },
        create: {
          listingId: listing.id,
          variantId: variant.id,
          externalSku: variant.sku,
          externalBarcode: marketplaceVariant.barcode,
          price: marketplaceVariant.price,
          stockQuantity: marketplaceVariant.stock,
          metadata: {
            listPrice: requestedVariant.listPrice,
            attributes: requestedVariant.attributes,
          } as Prisma.InputJsonValue,
        },
        update: {
          externalSku: variant.sku,
          externalBarcode: marketplaceVariant.barcode,
          price: marketplaceVariant.price,
          stockQuantity: marketplaceVariant.stock,
          metadata: {
            listPrice: requestedVariant.listPrice,
            attributes: requestedVariant.attributes,
          } as Prisma.InputJsonValue,
        },
      });
    }),
  );

  try {
    // 8. Select the real or mock connector.
    const mockMode = process.env.MARKETPLACE_MOCK_MODE === "true";

    if (mockMode && process.env.NODE_ENV === "production") {
      throw new Error("Mock marketplace mode is disabled in production");
    }

    const connector = mockMode
      ? createMockTrendyolConnector(storeId)
      : await createTrendyolConnector(storeId, organizationId);

    // 9. Submit the product to Trendyol.
    const publishResult = await connector.publishProduct(marketplaceProduct);

    if (!publishResult.success || !publishResult.externalId?.trim()) {
      throw new Error(
        publishResult.message || "TRENDYOL_PRODUCT_PUBLISH_FAILED",
      );
    }

    const batchRequestId = publishResult.externalId.trim();

    // Persist the accepted publishing batch.
    await prisma.marketplaceListing.update({
      where: {
        id: listing.id,
      },
      data: {
        status: "PENDING",
        syncStatus: null,
        lastSyncError: null,
        metadata: {
          ...existingMetadata,
          publishBatchRequestId: batchRequestId,
          publishSubmittedAt: new Date().toISOString(),
        } as Prisma.InputJsonValue,
      },
    });

    return {
      listingId: listing.id,
      productId,
      storeId,
      batchRequestId,
      status: "PENDING" as const,
      message: publishResult.message,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "UNKNOWN_TRENDYOL_PUBLISH_ERROR";

    await prisma.marketplaceListing.update({
      where: {
        id: listing.id,
      },
      data: {
        status: "ERROR",
        syncStatus: "FAILED",
        lastSyncError: message.slice(0, 2000),
      },
    });

    throw error;
  }
}
