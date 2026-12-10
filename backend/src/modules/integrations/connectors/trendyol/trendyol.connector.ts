import { MarketplaceConnector } from "../../core/marketplace.connector";

import {
  MarketplacePlatform,
  MarketplaceCapabilities,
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
} from "../../core/marketplace.types";

import { TrendyolClient } from "./trendyol.client";

import { fetchTrendyolProducts, fetchTrendyolStock } from "./trendyol.products";
import { fetchTrendyolOrders } from "./trendyol.orders";

export class TrendyolConnector implements MarketplaceConnector {
  readonly platform: MarketplacePlatform = "TRENDYOL";

  readonly capabilities: MarketplaceCapabilities = {
    supportsOrderFetch: true,
    supportsProductFetch: true,
    supportsStockFetch: true,
    supportsStockUpdate: false,
    supportsPriceUpdate: false,
    supportsProductPublish: false,
    supportsListingStatusUpdate: false,
  };

  constructor(private readonly client: TrendyolClient) {}

  async testConnection(): Promise<ConnectionResult> {
    try {
      // A successful API response verifies authentication
      // and access to the approved-products service.
      await fetchTrendyolProducts(this.client, {
        page: 0,
        pageSize: 1,
      });

      return {
        success: true,
        message: "Trendyol connection successful",
      };
    } catch {
      return {
        success: false,
        message:
          "Unable to connect to Trendyol. Check credentials, seller ID, environment and API access.",
      };
    }
  }

  async fetchOrders(params: OrderSyncParams): Promise<MarketplaceOrder[]> {
    return fetchTrendyolOrders(this.client, params);
  }
  async fetchProducts(
    params: ProductSyncParams,
  ): Promise<MarketplaceProduct[]> {
    return fetchTrendyolProducts(this.client, params);
  }

  async fetchStock(params: StockSyncParams): Promise<MarketplaceStock[]> {
    return fetchTrendyolStock(this.client, params);
  }

  async updateStock(_items: StockUpdate[]): Promise<SyncResult> {
    throw new Error("Trendyol stock updates are not implemented yet");
  }

  async updatePrices(_items: PriceUpdate[]): Promise<SyncResult> {
    throw new Error("Trendyol price updates are not implemented yet");
  }

  async publishProduct(_product: MarketplaceProductInput): Promise<SyncResult> {
    throw new Error("Trendyol product publishing is not implemented yet");
  }

  async updateListingStatus(
    _externalProductId: string,
    _status: "ACTIVE" | "INACTIVE",
  ): Promise<SyncResult> {
    throw new Error("Trendyol listing status updates are not implemented yet");
  }
}
