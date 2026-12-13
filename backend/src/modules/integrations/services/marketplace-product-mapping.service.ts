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
  // 1. Verify the marketplace account.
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

  const groups = new Map<string, MarketplaceProduct[]>();

  let totalMatched = 0;
  let totalUnmatched = 0;
  let totalListingsCreated = 0;
  let totalListingsUpdated = 0;
  let totalVariantsMapped = 0;

  // 2. Group marketplace variants by their parent product.
  for (const marketplaceProduct of products) {
    const externalProductId = marketplaceProduct.externalProductId?.trim();

    if (!externalProductId) {
      totalUnmatched++;

      failures.push({
        externalProductId: "",
        externalVariantId: marketplaceProduct.externalVariantId,
        sku: marketplaceProduct.sku,
        message: "MISSING_EXTERNAL_PRODUCT_ID",
      });

      continue;
    }

    const group = groups.get(externalProductId) ?? [];
    group.push(marketplaceProduct);
    groups.set(externalProductId, group);
  }

  // 3. Process each marketplace product independently.
  for (const [externalProductId, marketplaceVariants] of groups) {
    try {
      const outcome = await prisma.$transaction(async (tx) => {
        const groupFailures: MappingFailure[] = [];

        // Find an existing listing using its external product ID.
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

        // Resolve existing central variants.
        const resolvedVariants: Array<{
          marketplaceProduct: MarketplaceProduct;
          variantId: string | null;
          productId: string | null;
          error?: string;
        }> = [];

        for (const marketplaceProduct of marketplaceVariants) {
          const sku = marketplaceProduct.sku?.trim();
          const barcode = marketplaceProduct.barcode?.trim();

          if (!sku) {
            resolvedVariants.push({
              marketplaceProduct,
              variantId: null,
              productId: null,
              error: "MISSING_SKU",
            });

            continue;
          }

          const skuVariant = await tx.productVariant.findFirst({
            where: {
              organizationId,
              sku,
            },
            include: {
              product: {
                select: {
                  id: true,
                  organizationId: true,
                  storeId: true,
                },
              },
            },
          });

          const barcodeVariant = barcode
            ? await tx.productVariant.findFirst({
                where: {
                  organizationId,
                  barcode,
                },
                include: {
                  product: {
                    select: {
                      id: true,
                      organizationId: true,
                      storeId: true,
                    },
                  },
                },
              })
            : null;

          // SKU and barcode must not identify different variants.
          if (
            skuVariant &&
            barcodeVariant &&
            skuVariant.id !== barcodeVariant.id
          ) {
            resolvedVariants.push({
              marketplaceProduct,
              variantId: null,
              productId: null,
              error: "SKU_BARCODE_MATCH_CONFLICT",
            });

            continue;
          }

          const variant = skuVariant ?? barcodeVariant;

          if (
            variant &&
            (variant.product.organizationId !== organizationId ||
              variant.product.storeId !== storeId)
          ) {
            resolvedVariants.push({
              marketplaceProduct,
              variantId: null,
              productId: null,
              error: "VARIANT_BELONGS_TO_ANOTHER_STORE_OR_ORGANIZATION",
            });

            continue;
          }

          resolvedVariants.push({
            marketplaceProduct,
            variantId: variant?.id ?? null,
            productId: variant?.productId ?? null,
          });
        }

        // Determine which central product owns this marketplace listing.
        const matchedProductIds = [
          ...new Set(
            resolvedVariants
              .filter((item) => item.variantId && !item.error && item.productId)
              .map((item) => item.productId as string),
          ),
        ];

        if (
          existingExternalListing &&
          matchedProductIds.some(
            (productId) => productId !== existingExternalListing.productId,
          )
        ) {
          throw new Error("EXTERNAL_LISTING_VARIANT_PRODUCT_CONFLICT");
        }

        if (!existingExternalListing && matchedProductIds.length > 1) {
          throw new Error(
            "MARKETPLACE_PRODUCT_MATCHES_MULTIPLE_CENTRAL_PRODUCTS",
          );
        }

        // Do not create empty products when every variant lacks a SKU
        // or has an invalid mapping.
        const hasUsableVariant = resolvedVariants.some(
          (item) => !item.error && item.marketplaceProduct.sku?.trim(),
        );

        if (!hasUsableVariant) {
          return {
            listingCreated: false,
            listingUpdated: false,
            variantsMapped: 0,
            failures: resolvedVariants.map((item) => ({
              externalProductId,
              externalVariantId: item.marketplaceProduct.externalVariantId,
              sku: item.marketplaceProduct.sku,
              message: item.error ?? "NO_VALID_VARIANTS",
            })),
          };
        }

        // 4. Reuse or create the central product.
        let productId =
          existingExternalListing?.productId ?? matchedProductIds[0];

        const firstProduct = marketplaceVariants[0];
        const productName = firstProduct.name?.trim();

        if (!productId) {
          if (!productName) {
            throw new Error("MISSING_PRODUCT_NAME");
          }

          const product = await tx.product.create({
            data: {
              organizationId,
              storeId,
              name: productName,
              description: firstProduct.description ?? null,
            },
            select: {
              id: true,
            },
          });

          productId = product.id;
        }

        // 5. Prevent accidental reassignment of an existing listing.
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

        const listingStatus = mapListingStatus(firstProduct.status);

        // 6. Create or update the marketplace listing.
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
            marketplaceName: firstProduct.name,
            marketplaceDescription: firstProduct.description ?? null,
            lastSyncedAt: new Date(),
            lastSyncError: null,
            ...(listingStatus !== undefined ? { status: listingStatus } : {}),
          },
          update: {
            externalProductId,
            marketplaceName: firstProduct.name,
            ...(firstProduct.description !== undefined
              ? {
                  marketplaceDescription: firstProduct.description,
                }
              : {}),
            ...(listingStatus !== undefined ? { status: listingStatus } : {}),
            lastSyncedAt: new Date(),
            lastSyncError: null,
          },
        });

        // 7. Create missing variants and map them to the listing.
        let variantsMapped = 0;

        for (const item of resolvedVariants) {
          const marketplaceProduct = item.marketplaceProduct;

          if (item.error) {
            groupFailures.push({
              externalProductId,
              externalVariantId: marketplaceProduct.externalVariantId,
              sku: marketplaceProduct.sku,
              message: item.error,
            });

            continue;
          }

          const sku = marketplaceProduct.sku?.trim();

          if (!sku) {
            groupFailures.push({
              externalProductId,
              externalVariantId: marketplaceProduct.externalVariantId,
              sku: marketplaceProduct.sku,
              message: "MISSING_SKU",
            });

            continue;
          }

          let variantId = item.variantId;

          // A matched variant must belong to this marketplace product.
          if (item.productId && item.productId !== productId) {
            groupFailures.push({
              externalProductId,
              externalVariantId: marketplaceProduct.externalVariantId,
              sku,
              message: "VARIANT_PRODUCT_MISMATCH",
            });

            continue;
          }

          // Create the central variant if it does not exist.
          if (!variantId) {
            const variant = await tx.productVariant.create({
              data: {
                organizationId,
                productId,
                sku,
                barcode: marketplaceProduct.barcode?.trim() || null,
                ...(marketplaceProduct.price !== undefined &&
                Number.isFinite(marketplaceProduct.price) &&
                marketplaceProduct.price >= 0
                  ? { basePrice: marketplaceProduct.price }
                  : {}),
              },
              select: {
                id: true,
              },
            });

            variantId = variant.id;
          }

          if (
            item.variantId &&
            marketplaceProduct.price !== undefined &&
            Number.isFinite(marketplaceProduct.price) &&
            marketplaceProduct.price >= 0
          ) {
            await tx.productVariant.updateMany({
              where: {
                id: variantId!,
                organizationId,
                basePrice: null,
              },
              data: {
                basePrice: marketplaceProduct.price,
              },
            });
          }

          // Create or update the marketplace variant mapping.
          await tx.marketplaceListingVariant.upsert({
            where: {
              listingId_variantId: {
                listingId: listing.id,
                variantId,
              },
            },
            create: {
              listingId: listing.id,
              variantId,
              externalVariantId: marketplaceProduct.externalVariantId ?? null,
              externalSku: sku,
              externalBarcode: marketplaceProduct.barcode ?? null,
              ...(marketplaceProduct.price !== undefined &&
              Number.isFinite(marketplaceProduct.price) &&
              marketplaceProduct.price >= 0
                ? { price: marketplaceProduct.price }
                : {}),
              ...(marketplaceProduct.stock !== undefined &&
              Number.isInteger(marketplaceProduct.stock) &&
              marketplaceProduct.stock >= 0
                ? { stockQuantity: marketplaceProduct.stock }
                : {}),
            },
            update: {
              externalVariantId: marketplaceProduct.externalVariantId ?? null,
              externalSku: sku,
              externalBarcode: marketplaceProduct.barcode ?? null,
              ...(marketplaceProduct.price !== undefined &&
              Number.isFinite(marketplaceProduct.price) &&
              marketplaceProduct.price >= 0
                ? { price: marketplaceProduct.price }
                : {}),
              ...(marketplaceProduct.stock !== undefined &&
              Number.isInteger(marketplaceProduct.stock) &&
              marketplaceProduct.stock >= 0
                ? { stockQuantity: marketplaceProduct.stock }
                : {}),
            },
          });

          variantsMapped++;
        }

        return {
          listingCreated: !existingProductListing,
          listingUpdated: !!existingProductListing,
          variantsMapped,
          failures: groupFailures,
        };
      });

      // 8. Update synchronization counters.
      totalMatched += outcome.variantsMapped;
      totalVariantsMapped += outcome.variantsMapped;
      totalUnmatched += outcome.failures.length;

      totalListingsCreated += outcome.listingCreated ? 1 : 0;
      totalListingsUpdated += outcome.listingUpdated ? 1 : 0;

      failures.push(...outcome.failures);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "UNKNOWN_MAPPING_ERROR";

      totalUnmatched += marketplaceVariants.length;

      for (const item of marketplaceVariants) {
        failures.push({
          externalProductId,
          externalVariantId: item.externalVariantId,
          sku: item.sku,
          message,
        });
      }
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
