import { TrendyolClient } from "./trendyol.client";

import {
  MarketplaceProduct,
  MarketplaceStock,
  ProductSyncParams,
  StockSyncParams,
  ListingStatus,
} from "../../core/marketplace.types";

interface TrendyolProductVariantResponse {
  variantId?: number;
  barcode?: string;
  stockCode?: string;
  onSale?: boolean;
  archived?: boolean;
  locked?: boolean;
  blacklisted?: boolean;
  stock?: {
    quantity?: number;
  };
  price?: {
    salePrice?: number;
    listPrice?: number;
  };
}

interface TrendyolProductResponse {
  contentId: number;
  title: string;
  description?: string;
  archived?: boolean;
  blacklisted?: boolean;
  variants: TrendyolProductVariantResponse[];
}

interface TrendyolProductPage {
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
  nextPageToken?: string;
  content: TrendyolProductResponse[];
}

interface TrendyolInventoryVariantResponse {
  variantId?: number;
  barcode?: string;
  stockCode?: string;
  quantity?: number;
  salePrice?: number;
  listPrice?: number;
}

interface TrendyolInventoryProductResponse {
  contentId: number;
  variants: TrendyolInventoryVariantResponse[];
}

interface TrendyolInventoryPage {
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
  nextPageToken?: string;
  content: TrendyolInventoryProductResponse[];
}

function getListingStatus(
  product: TrendyolProductResponse,
  variant: TrendyolProductVariantResponse,
): ListingStatus {
  if (product.blacklisted || variant.blacklisted || variant.locked) {
    return "BLOCKED";
  }

  if (product.archived || variant.archived) {
    return "INACTIVE";
  }

  if (variant.onSale) {
    return "ACTIVE";
  }

  return "PENDING";
}

function validatePagination(
  page?: number,
  pageSize?: number,
): { page: number; size: number } {
  const normalizedPage = page ?? 0;
  const normalizedSize = pageSize ?? 50;

  if (!Number.isInteger(normalizedPage) || normalizedPage < 0) {
    throw new Error("Invalid pagination page");
  }

  if (
    !Number.isInteger(normalizedSize) ||
    normalizedSize < 1 ||
    normalizedSize > 100
  ) {
    throw new Error("Page size must be between 1 and 100");
  }

  return {
    page: normalizedPage,
    size: normalizedSize,
  };
}

/**
 * Retrieves approved Trendyol products.
 * Each returned item represents one marketplace variant.
 */
export async function fetchTrendyolProducts(
  client: TrendyolClient,
  params: ProductSyncParams = {},
): Promise<MarketplaceProduct[]> {
  const { page, size } = validatePagination(params.page, params.pageSize);

  const query: Record<string, string | number | undefined> = {
    page,
    size,
  };

  if (params.updatedSince) {
    query.startDate = params.updatedSince.getTime();
    query.dateQueryType = "CONTENT_MODIFIED_DATE";
  }

  const response = await client.request<TrendyolProductPage>(
    `/integration/product/sellers/${client.getSellerId()}/products/approved`,
    { query },
  );

  if (!Array.isArray(response.content)) {
    throw new Error("Invalid Trendyol products response");
  }

  return response.content.flatMap((product) => {
    const variants = product.variants ?? [];

    if (variants.length === 0) {
      return [
        {
          externalProductId: String(product.contentId),
          name: product.title,
          description: product.description,
        },
      ];
    }

    return variants.map((variant) => ({
      externalProductId: String(product.contentId),
      externalVariantId:
        variant.variantId !== undefined ? String(variant.variantId) : undefined,
      sku: variant.stockCode,
      barcode: variant.barcode,
      name: product.title,
      description: product.description,
      price: variant.price?.salePrice,
      stock: variant.stock?.quantity,
      status: getListingStatus(product, variant),
    }));
  });
}

/**
 * Retrieves approved Trendyol variant inventory and prices.
 */

export async function fetchTrendyolStock(
  client: TrendyolClient,
  params: StockSyncParams = {},
): Promise<MarketplaceStock[]> {
  const { page, size } = validatePagination(params.page, params.pageSize);

  const response = await client.request<TrendyolInventoryPage>(
    `/integration/product/sellers/${client.getSellerId()}/products/approved/inventory-and-price`,
    {
      query: {
        page,
        size,
      },
    },
  );

  if (!Array.isArray(response.content)) {
    throw new Error("Invalid Trendyol inventory response");
  }

  return response.content.flatMap((product) =>
    (product.variants ?? []).map((variant) => ({
      externalProductId: String(product.contentId),
      externalVariantId:
        variant.variantId !== undefined ? String(variant.variantId) : undefined,
      sku: variant.stockCode,
      barcode: variant.barcode,
      quantity: variant.quantity,
    })),
  );
}
