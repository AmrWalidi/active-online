import { prisma } from "../../../config/prisma";

type CompareMarketplacePriceParams = {
  organizationId: string;
  storeId: string;
};

export async function compareMarketplacePrices({
  organizationId,
  storeId,
}: CompareMarketplacePriceParams) {
  // Verify that the store belongs to this organization.
  const store = await prisma.store.findFirst({
    where: {
      id: storeId,
      organizationId,
      status: "ACTIVE",
    },
  });

  if (!store) {
    throw new Error("STORE_NOT_FOUND_OR_INACTIVE");
  }

  // Retrieve marketplace listings and their mapped variants.
  const listings = await prisma.marketplaceListing.findMany({
    where: {
      organizationId,
      storeId,
    },
    include: {
      variants: true,
      product: {
        include: {
          variants: {
            select: {
              id: true,
              sku: true,
              barcode: true,
              basePrice: true,
            },
          },
        },
      },
    },
  });

  const comparisons = listings.flatMap((listing) =>
    listing.variants.map((marketplaceVariant) => {
      const centralVariant = listing.product.variants.find(
        (variant) =>
          variant.sku === marketplaceVariant.externalSku ||
          variant.barcode === marketplaceVariant.externalBarcode,
      );

      if (!centralVariant) {
        return {
          listingId: listing.id,
          marketplaceVariantId: marketplaceVariant.id,
          externalSku: marketplaceVariant.externalSku,
          externalBarcode: marketplaceVariant.externalBarcode,
          centralPrice: null,
          marketplacePrice: marketplaceVariant.price?.toNumber() ?? null,
          difference: null,
          status: "UNMAPPED",
        };
      }

      const centralPrice = centralVariant.basePrice;
      const marketplacePrice = marketplaceVariant.price;

      let status: "UNKNOWN" | "IN_SYNC" | "MISMATCH" = "UNKNOWN";

      if (centralPrice !== null && marketplacePrice !== null) {
        status = centralPrice.equals(marketplacePrice) ? "IN_SYNC" : "MISMATCH";
      }

      return {
        listingId: listing.id,
        marketplaceVariantId: marketplaceVariant.id,
        centralVariantId: centralVariant.id,
        centralSku: centralVariant.sku,
        externalSku: marketplaceVariant.externalSku,
        externalBarcode: marketplaceVariant.externalBarcode,
        centralPrice: centralPrice?.toNumber() ?? null,
        marketplacePrice: marketplacePrice?.toNumber() ?? null,
        // Positive means the marketplace price is higher.
        difference:
          centralPrice !== null && marketplacePrice !== null
            ? marketplacePrice.minus(centralPrice).toNumber()
            : null,
        status,
      };
    }),
  );

  return {
    store: {
      id: store.id,
      name: store.name,
      platform: store.platform,
    },
    totalVariants: comparisons.length,
    inSync: comparisons.filter((item) => item.status === "IN_SYNC").length,
    mismatched: comparisons.filter((item) => item.status === "MISMATCH").length,
    unmapped: comparisons.filter((item) => item.status === "UNMAPPED").length,
    unknown: comparisons.filter((item) => item.status === "UNKNOWN").length,
    comparisons,
  };
}
