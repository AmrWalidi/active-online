export type MarketplacePlatform =
  | "TRENDYOL"
  | "HEPSIBURADA"
  | "AMAZON"
  | "SHOPIFY"
  | "OZON"
  | "PROPRIETARY";

export type ListingStatus =
  | "ACTIVE"
  | "INACTIVE"
  | "BLOCKED"
  | "PENDING"
  | "ERROR";

export interface ConnectionResult {
  success: boolean;
  message: string;
}

export interface MarketplaceOrder {
  externalOrderId: string;
  orderNumber: string;
  customerName?: string;
  status: string;
  orderDate: Date;
  items: MarketplaceOrderItem[];
}

export interface MarketplaceOrderItem {
  sku: string;
  quantity: number;
  unitPrice: number;
}

export interface OrderSyncParams {
  startDate?: Date;
  endDate?: Date;
  page?: number;
  pageSize?: number;
}

export interface ProductSyncParams {
  page?: number;
  pageSize?: number;
  updatedSince?: Date;
}

export interface StockSyncParams {
  page?: number;
  pageSize?: number;
  updatedSince?: Date;
}

/**
 * A product retrieved from a marketplace.
 * External identifiers are kept separate from Active Online IDs.
 */
export interface MarketplaceProduct {
  externalProductId: string;
  externalVariantId?: string;
  sku?: string;
  barcode?: string;
  name: string;
  description?: string;
  price?: number;
  stock?: number;
  status?: ListingStatus;
}

/**
 * A product payload that Active Online wants to publish.
 */
export interface MarketplaceProductVariantInput {
  variantId: string;
  sku: string;
  barcode?: string;
  price: number;
  stock: number;
  metadata?: Record<string, unknown>;
}
export interface MarketplaceProductInput {
  name: string;
  description?: string;
  variants: MarketplaceProductVariantInput[];
  metadata?: Record<string, unknown>;
}

export interface MarketplaceStock {
  externalProductId?: string;
  externalVariantId?: string;
  sku?: string;
  barcode?: string;
  quantity?: number;
}

export interface StockUpdate {
  sku: string;
  barcode?: string;
  quantity: number;
}

export interface PriceUpdate {
  sku: string;
  barcode?: string;
  price: number;
}

export interface SyncResult {
  success: boolean;
  message: string;
  externalId?: string;
}

export interface MarketplaceCapabilities {
  supportsOrderFetch: boolean;
  supportsProductFetch: boolean;
  supportsStockFetch: boolean;
  supportsStockUpdate: boolean;
  supportsPriceUpdate: boolean;
  supportsProductPublish: boolean;
  supportsListingStatusUpdate: boolean;
}

export interface StockBatchResult {
  batchRequestId: string;
  items: {
    requestItem?: {
      barcode?: string;
      quantity?: number;
    };
    status: string;
    failureReasons?: string[];
  }[];
  itemCount?: number;
  failedItemCount?: number;
  batchRequestType?: string;
}

export interface MarketplaceProductBatchResult {
  batchRequestId: string;
  items: {
    requestItem?: {
      barcode?: string;
      [key: string]: unknown;
    };
    status: string;
    failureReasons?: string[];
  }[];
  itemCount?: number;
  failedItemCount?: number;
  batchRequestType?: string;
}
