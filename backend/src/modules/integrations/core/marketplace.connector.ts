import {
  ConnectionResult,
  MarketplaceOrder,
  OrderSyncParams,
  ProductSyncParams,
  StockSyncParams,
  MarketplaceProduct,
  MarketplaceProductInput,
  MarketplaceStock,
  StockUpdate,
  PriceUpdate,
  SyncResult,
  MarketplaceCapabilities,
  MarketplacePlatform,
} from "./marketplace.types";

export interface MarketplaceConnector {
  readonly platform: MarketplacePlatform;
  readonly capabilities: MarketplaceCapabilities;

  testConnection(): Promise<ConnectionResult>;

  // Marketplace -> Active Online
  fetchOrders(params: OrderSyncParams): Promise<MarketplaceOrder[]>;
  fetchProducts(params: ProductSyncParams): Promise<MarketplaceProduct[]>;
  fetchStock(params: StockSyncParams): Promise<MarketplaceStock[]>;

  // Active Online -> Marketplace
  updateStock(items: StockUpdate[]): Promise<SyncResult>;
  updatePrices(items: PriceUpdate[]): Promise<SyncResult>;
  publishProduct(product: MarketplaceProductInput): Promise<SyncResult>;

  updateListingStatus(
    externalProductId: string,
    status: "ACTIVE" | "INACTIVE",
  ): Promise<SyncResult>;
}
