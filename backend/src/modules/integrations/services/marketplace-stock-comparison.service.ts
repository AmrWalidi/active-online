import { prisma } from "../../../config/prisma";

type CompareMarketplaceStockParams = {
  organizationId: string;
  storeId: string;
};

export async function compareMarketplaceStock({
  organizationId,
  storeId,
}: CompareMarketplaceStockParams) {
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
            include: {
              inventory: {
                where: {
                  warehouse: {
                    organizationId,
                  },
                },
                include: {
                  warehouse: {
                    select: {
                      id: true,
                      name: true,
                    },
                  },
                },
              },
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
          marketplaceStock: marketplaceVariant.stockQuantity,
          centralStock: null,
          difference: null,
          status: "UNMAPPED",
        };
      }

      const centralStock = centralVariant.inventory.reduce(
        (total, inventory) => total + inventory.availableQuantity,
        0,
      );

      const marketplaceStock = marketplaceVariant.stockQuantity;

      let status: "UNKNOWN" | "IN_SYNC" | "MISMATCH" = "UNKNOWN";

      if (marketplaceStock !== null) {
        status = centralStock === marketplaceStock ? "IN_SYNC" : "MISMATCH";
      }

      return {
        listingId: listing.id,
        marketplaceVariantId: marketplaceVariant.id,
        centralVariantId: centralVariant.id,
        centralSku: centralVariant.sku,
        externalSku: marketplaceVariant.externalSku,
        marketplaceStock,
        centralStock,
        difference:
          marketplaceStock === null ? null : centralStock - marketplaceStock,
        status,
        warehouses: centralVariant.inventory.map((inventory) => ({
          warehouseId: inventory.warehouse.id,
          warehouseName: inventory.warehouse.name,
          availableQuantity: inventory.availableQuantity,
          reservedQuantity: inventory.reservedQuantity,
        })),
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
