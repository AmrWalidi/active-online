import { apiRequest } from "./api";

export interface TrendyolCredentialsInput {
  sellerId: string;
  apiKey: string;
  apiSecret: string;
  environment: "PRODUCTION" | "STAGE";
  userAgentName: string;
  storeFrontCode?: string;
}

export interface TrendyolCredentialMetadata {
  id: string;
  storeId: string;
  expiresAt: string | null;
  lastValidatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TrendyolCredentialsResponse {
  success: boolean;
  data: {
    configured: boolean;
    credentials: TrendyolCredentialMetadata | null;
  };
}

export interface TrendyolConnectionResponse {
  success: boolean;
  message: string;
  data: {
    mode: "MOCK" | "REAL";
    connection: {
      success: boolean;
      message: string;
    };
  };
}

// ============================================
// Request types
// ============================================

export interface TrendyolOrderSyncInput {
  storeId: string;
  startDate?: string;
  endDate?: string;
}

export interface TrendyolProductAttribute {
  attributeId: number;
  attributeValueIds?: number[];
  attributeValue?: string;
}

export interface TrendyolProductPublishInput {
  storeId: string;
  productId: string;
  productMainId: string;
  brandId: number;
  categoryId: number;
  vatRate: number;
  images: Array<{ url: string }>;
  variants: Array<{
    variantId: string;
    listPrice: number;
    attributes: TrendyolProductAttribute[];
  }>;
}

// ============================================
// Response types
// ============================================

export interface TrendyolApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface TrendyolOrderSyncResult {
  jobId: string;
  storeId: string;
  status: "SUCCESS" | "FAILED";
  totalFetched: number;
  totalProcessed: number;
  totalFailed: number;
  failedOrders: Array<{
    externalOrderId: string;
    message: string;
  }>;
}

export interface TrendyolStockPriceSyncResult {
  jobId: string;
  storeId: string;
  status: "SUCCESS" | "RUNNING" | "FAILED";
  batchRequestId: string | null;
  message: string;
  batchAccepted: boolean;
  totalFetched: number;
  totalProcessed: number;
  totalFailed: number;
  items: Array<{
    marketplaceVariantId?: string;
    sku: string;
    barcode?: string;
    quantity?: number;
    price?: number;
  }>;
}

export interface TrendyolProductPublishResult {
  listingId: string;
  productId: string;
  storeId: string;
  batchRequestId: string;
  status: "PENDING";
  message: string;
}

export interface TrendyolProductBatchResult {
  listingId: string;
  batchRequestId: string;
  status: "PENDING" | "ACTIVE" | "ERROR";
  totalFetched: number;
  totalProcessed: number;
  totalFailed: number;
  pendingItems: number;
  failureDetails: Array<{
    barcode: string | null;
    status: string;
    failureReasons: unknown[];
  }>;
}

export interface TrendyolStockBatchStatus {
  jobId: string;
  batchRequestId: string;
  status: "SUCCESS" | "RUNNING" | "FAILED";
  totalFetched: number;
  totalProcessed: number;
  totalFailed: number;
  pendingItems: number;
  failureDetails: Array<{
    barcode: string | null;
    status: string;
    failureReasons: string[];
  }>;
}

export async function getTrendyolCredentials(storeId: string) {
  return apiRequest<TrendyolCredentialsResponse>(
    `/integrations/trendyol/stores/${storeId}/credentials`,
  );
}

export async function saveTrendyolCredentials(
  storeId: string,
  credentials: TrendyolCredentialsInput,
) {
  return apiRequest(`/integrations/trendyol/stores/${storeId}/credentials`, {
    method: "PUT",
    body: JSON.stringify(credentials),
  });
}

export async function deleteTrendyolCredentials(storeId: string) {
  return apiRequest(`/integrations/trendyol/stores/${storeId}/credentials`, {
    method: "DELETE",
  });
}

export async function testTrendyolConnection(storeId: string) {
  return apiRequest<TrendyolConnectionResponse>(
    `/integrations/trendyol/stores/${storeId}/test-connection`,
    {
      method: "POST",
    },
  );
}

// ============================================
// Order synchronization
// ============================================

export async function syncTrendyolOrders(input: TrendyolOrderSyncInput) {
  return apiRequest<TrendyolApiResponse<TrendyolOrderSyncResult>>(
    "/integrations/trendyol/sync/orders",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
}

// ============================================
// Product synchronization and publishing
// ============================================

export async function syncTrendyolProducts(storeId: string) {
  return apiRequest<TrendyolApiResponse<unknown>>(
    "/integrations/trendyol/sync/products",
    {
      method: "POST",
      body: JSON.stringify({ storeId }),
    },
  );
}

export async function publishTrendyolProduct(
  input: TrendyolProductPublishInput,
) {
  return apiRequest<TrendyolApiResponse<TrendyolProductPublishResult>>(
    "/integrations/trendyol/products/publish",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
}

export async function checkTrendyolProductBatch(
  storeId: string,
  listingId: string,
) {
  return apiRequest<TrendyolApiResponse<TrendyolProductBatchResult>>(
    `/integrations/trendyol/stores/${storeId}/listings/${listingId}/product-batch`,
  );
}

// ============================================
// Stock synchronization
// ============================================

export async function syncTrendyolStock(storeId: string) {
  return apiRequest<TrendyolApiResponse<TrendyolStockPriceSyncResult>>(
    `/integrations/trendyol/stores/${storeId}/stock-sync`,
    {
      method: "POST",
    },
  );
}

export async function checkTrendyolStockBatchStatus(jobId: string) {
  return apiRequest<TrendyolApiResponse<TrendyolStockBatchStatus>>(
    `/integrations/trendyol/sync-jobs/${jobId}/stock-batch-status`,
  );
}

export async function importTrendyolStock(storeId: string) {
  return apiRequest<TrendyolApiResponse<TrendyolStockPriceSyncResult>>(
    `/integrations/trendyol/stores/${storeId}/stock-import`,
    {
      method: "POST",
    },
  );
}

// ============================================
// Price synchronization
// ============================================

export async function syncTrendyolPrices(storeId: string) {
  return apiRequest<TrendyolApiResponse<TrendyolStockPriceSyncResult>>(
    `/integrations/trendyol/stores/${storeId}/price-sync`,
    {
      method: "POST",
    },
  );
}
