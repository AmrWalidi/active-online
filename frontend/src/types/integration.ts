export type StorePlatform =
  | "TRENDYOL"
  | "HEPSIBURADA"
  | "OZON"
  | "SHOPIFY"
  | "AMAZON"
  | "PROPRIETARY";

export type StoreStatus = "ACTIVE" | "INACTIVE" | "ERROR" | "PENDING";

export interface IntegrationStore {
  id: string;
  name: string;
  platform: StorePlatform;
  externalStoreId: string | null;
  status: StoreStatus;
  lastSyncedAt: string | null;
  createdAt: string;
}

export interface IntegrationStoresResponse {
  success: boolean;
  count: number;
  data: IntegrationStore[];
}
