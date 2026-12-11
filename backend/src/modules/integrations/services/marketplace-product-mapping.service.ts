import { prisma } from "../../../config/prisma";
import { MarketplaceProduct } from "../core/marketplace.types";
import { ListingStatus as PrismaListingStatus } from "@prisma/client";

interface MapMarketplaceProductsParams {
  organizationId: string;
  storeId: string;
  products: MarketplaceProduct[];
}

interface MappingFailure {
  externalProductId: string;
  externalVariantId?: string;
  sku?: string;
  message: string;
}

interface MatchedProduct {
  marketplaceProduct: MarketplaceProduct;
  variantId: string;
  productId: string;
}

function mapListingStatus(
  status: MarketplaceProduct["status"],
): PrismaListingStatus | undefined {
  if (status === undefined) {
    return undefined;
  }

  return status;
}

export async function mapMarketplaceProductsToCatalog({
  organizationId,
  storeId,
  products,
}: MapMarketplaceProductsParams) {
  // 1. Verify that the marketplace account belongs to this organization.
  const store = await prisma.store.findFirst({
    where: {
      id: storeId,
      organizationId,
      status: "ACTIVE",
    },
    select: {
      id: true,
    },
  });

  if (!store) {
    throw new Error("STORE_NOT_AVAILABLE");
  }

  const failures: MappingFailure[] = [];
  const groups = new Map<string, MatchedProduct[]>();

  let totalMatched = 0;
  let totalUnmatched = 0;
  let totalListingsCreated = 0;
  let totalListingsUpdated = 0;
  let totalVariantsMapped = 0;

  // 2. Match each marketplace variant to the central catalog.
  for (const marketplaceProduct of products) {
    if (!marketplaceProduct.externalProductId?.trim()) {
      totalUnmatched++;

      failures.push({
        externalProductId: marketplaceProduct.externalProductId ?? "",
        externalVariantId: marketplaceProduct.externalVariantId,
        sku: marketplaceProduct.sku,
        message: "MISSING_EXTERNAL_PRODUCT_ID",
      });

      continue;
    }

    let variant = null;

    // Prefer SKU matching.
    if (marketplaceProduct.sku?.trim()) {
      variant = await prisma.productVariant.findFirst({
        where: {
          organizationId,
          sku: marketplaceProduct.sku,
          product: {
            is: {
              organizationId,
              storeId,
            },
          },
        },
        include: {
          product: {
            select: {
              id: true,
              organizationId: true,
            },
          },
        },
      });
    }

    // Use barcode only when SKU did not match.
    if (!variant && marketplaceProduct.barcode?.trim()) {
      variant = await prisma.productVariant.findFirst({
        where: {
          organizationId,
          barcode: marketplaceProduct.barcode,
          product: {
            is: {
              organizationId,
              storeId,
            },
          },
        },
        include: {
          product: {
            select: {
              id: true,
              organizationId: true,
            },
          },
        },
      });
    }

    if (!variant || variant.product.organizationId !== organizationId) {
      totalUnmatched++;

      failures.push({
        externalProductId: marketplaceProduct.externalProductId,
        externalVariantId: marketplaceProduct.externalVariantId,
        sku: marketplaceProduct.sku,
        message: "CENTRAL_VARIANT_NOT_FOUND",
      });

      continue;
    }

    const matchedProduct: MatchedProduct = {
      marketplaceProduct,
      variantId: variant.id,
      productId: variant.productId,
    };

    const group = groups.get(marketplaceProduct.externalProductId) ?? [];
    group.push(matchedProduct);
    groups.set(marketplaceProduct.externalProductId, group);

    totalMatched++;
  }

  // 3. Create or update listings and their variant mappings.
  for (const [externalProductId, matchedVariants] of groups) {
    const productIds = [
      ...new Set(matchedVariants.map((item) => item.productId)),
    ];

    // One marketplace listing must map to one central product.
    if (productIds.length !== 1) {
      for (const item of matchedVariants) {
        failures.push({
          externalProductId,
          externalVariantId: item.marketplaceProduct.externalVariantId,
          sku: item.marketplaceProduct.sku,
          message: "MARKETPLACE_PRODUCT_MATCHES_MULTIPLE_CENTRAL_PRODUCTS",
        });
      }

      totalUnmatched += matchedVariants.length;
      totalMatched -= matchedVariants.length;
      continue;
    }

    const productId = productIds[0];

    try {
      const outcome = await prisma.$transaction(async (tx) => {
        // Prevent an external listing from being reassigned to another
        // central product accidentally.
        const existingExternalListing = await tx.marketplaceListing.findUnique({
          where: {
            storeId_externalProductId: {
              storeId,
              externalProductId,
            },
          },
          select: {
            id: true,
            productId: true,
          },
        });

        if (
          existingExternalListing &&
          existingExternalListing.productId !== productId
        ) {
          throw new Error("EXTERNAL_LISTING_ALREADY_MAPPED");
        }

        const existingProductListing = await tx.marketplaceListing.findUnique({
          where: {
            storeId_productId: {
              storeId,
              productId,
            },
          },
          select: {
            id: true,
            externalProductId: true,
          },
        });

        if (
          existingProductListing?.externalProductId &&
          existingProductListing.externalProductId !== externalProductId
        ) {
          throw new Error("CENTRAL_PRODUCT_ALREADY_MAPPED_TO_ANOTHER_LISTING");
        }

        // Synchronize central product details from the marketplace.
        // Only update fields supplied by the marketplace.
        const firstMarketplaceProduct = matchedVariants[0].marketplaceProduct;

        const listingStatus = mapListingStatus(
          matchedVariants[0].marketplaceProduct.status,
        );

        const listing = await tx.marketplaceListing.upsert({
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
            externalProductId,
            marketplaceName: firstMarketplaceProduct.name,
            marketplaceDescription: firstMarketplaceProduct.description ?? null,
            lastSyncedAt: new Date(),
            lastSyncError: null,
            ...(listingStatus !== undefined ? { status: listingStatus } : {}),
          },
          update: {
            externalProductId,
            lastSyncedAt: new Date(),
            lastSyncError: null,
            marketplaceName: firstMarketplaceProduct.name,
            ...(firstMarketplaceProduct.description !== undefined
              ? {
                  marketplaceDescription: firstMarketplaceProduct.description,
                }
              : {}),
            ...(listingStatus !== undefined ? { status: listingStatus } : {}),
          },
        });

        let variantsMapped = 0;

        for (const item of matchedVariants) {
          await tx.marketplaceListingVariant.upsert({
            where: {
              listingId_variantId: {
                listingId: listing.id,
                variantId: item.variantId,
              },
            },
            create: {
              listingId: listing.id,
              variantId: item.variantId,
              externalVariantId:
                item.marketplaceProduct.externalVariantId ?? null,
              externalSku: item.marketplaceProduct.sku ?? null,
              externalBarcode: item.marketplaceProduct.barcode ?? null,
              ...(item.marketplaceProduct.price !== undefined &&
              Number.isFinite(item.marketplaceProduct.price) &&
              item.marketplaceProduct.price >= 0
                ? { price: item.marketplaceProduct.price }
                : {}),
              ...(item.marketplaceProduct.stock !== undefined &&
              Number.isInteger(item.marketplaceProduct.stock) &&
              item.marketplaceProduct.stock >= 0
                ? { stockQuantity: item.marketplaceProduct.stock }
                : {}),
            },
            update: {
              externalVariantId:
                item.marketplaceProduct.externalVariantId ?? null,
              externalSku: item.marketplaceProduct.sku ?? null,
              externalBarcode: item.marketplaceProduct.barcode ?? null,
              ...(item.marketplaceProduct.price !== undefined &&
              Number.isFinite(item.marketplaceProduct.price) &&
              item.marketplaceProduct.price >= 0
                ? { price: item.marketplaceProduct.price }
                : {}),
              ...(item.marketplaceProduct.stock !== undefined &&
              Number.isInteger(item.marketplaceProduct.stock) &&
              item.marketplaceProduct.stock >= 0
                ? { stockQuantity: item.marketplaceProduct.stock }
                : {}),
            },
          });

          variantsMapped++;
        }

        return {
          listingCreated: !existingProductListing,
          variantsMapped,
        };
      });

      if (outcome.listingCreated) {
        totalListingsCreated++;
      } else {
        totalListingsUpdated++;
      }

      totalVariantsMapped += outcome.variantsMapped;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "UNKNOWN_MAPPING_ERROR";

      for (const item of matchedVariants) {
        failures.push({
          externalProductId,
          externalVariantId: item.marketplaceProduct.externalVariantId,
          sku: item.marketplaceProduct.sku,
          message,
        });
      }

      totalUnmatched += matchedVariants.length;
      totalMatched -= matchedVariants.length;
    }
  }

  return {
    totalReceived: products.length,
    totalMatched,
    totalUnmatched,
    totalListingsCreated,
    totalListingsUpdated,
    totalVariantsMapped,
    failures,
  };
}
