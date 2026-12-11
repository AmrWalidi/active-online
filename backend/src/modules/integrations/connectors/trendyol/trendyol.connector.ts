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
  StockBatchResult,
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
    supportsStockUpdate: true,
    supportsPriceUpdate: true,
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

  async updateStock(items: StockUpdate[]): Promise<SyncResult> {
    if (!items.length) {
      throw new Error("STOCK_UPDATE_ITEMS_REQUIRED");
    }

    if (items.length > 1000) {
      throw new Error("TRENDYOL_MAXIMUM_BATCH_SIZE_EXCEEDED");
    }

    const barcodes = new Set<string>();

    const validatedItems = items.map((item) => {
      const barcode = item.barcode?.trim();

      if (!barcode) {
        throw new Error("TRENDYOL_BARCODE_REQUIRED");
      }

      if (!Number.isInteger(item.quantity) || item.quantity < 0) {
        throw new Error("INVALID_STOCK_QUANTITY");
      }

      if (barcodes.has(barcode)) {
        throw new Error("DUPLICATE_TRENDYOL_BARCODE");
      }

      barcodes.add(barcode);

      return {
        barcode,
        quantity: item.quantity,
      };
    });

    const response = await this.client.request<{
      batchRequestId: string;
    }>(
      `/integration/inventory/sellers/${this.client.getSellerId()}/products/price-and-inventory`,
      {
        method: "POST",
        body: {
          items: validatedItems,
        },
      },
    );

    if (!response?.batchRequestId) {
      throw new Error("TRENDYOL_BATCH_REQUEST_ID_MISSING");
    }

    return {
      success: true,
      message: "Trendyol stock update batch accepted",
      externalId: response.batchRequestId,
    };
  }

  async updatePrices(items: PriceUpdate[]): Promise<SyncResult> {
    if (items.length === 0) {
      throw new Error("PRICE_UPDATE_ITEMS_REQUIRED");
    }

    if (items.length > 1000) {
      throw new Error("TRENDYOL_MAXIMUM_BATCH_SIZE_EXCEEDED");
    }

    const barcodes = new Set<string>();

    const validatedItems = items.map((item) => {
      const barcode = item.barcode?.trim();

      if (!barcode) {
        throw new Error("TRENDYOL_BARCODE_REQUIRED");
      }

      if (!Number.isFinite(item.price) || item.price <= 0) {
        throw new Error("INVALID_PRODUCT_PRICE");
      }

      if (barcodes.has(barcode)) {
        throw new Error("DUPLICATE_TRENDYOL_BARCODE");
      }

      barcodes.add(barcode);

      return {
        barcode,
        salePrice: item.price,
      };
    });

    const response = await this.client.request<{
      batchRequestId: string;
    }>(
      `/integration/inventory/sellers/${this.client.getSellerId()}/products/price-and-inventory`,
      {
        method: "POST",
        body: {
          items: validatedItems,
        },
      },
    );

    if (!response?.batchRequestId) {
      throw new Error("TRENDYOL_BATCH_REQUEST_ID_MISSING");
    }

    return {
      success: true,
      message: "Trendyol price update batch accepted",
      externalId: response.batchRequestId,
    };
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

  async getStockBatchResult(batchRequestId: string): Promise<StockBatchResult> {
    return this.client.getStockBatchResult(batchRequestId);
  }
}
