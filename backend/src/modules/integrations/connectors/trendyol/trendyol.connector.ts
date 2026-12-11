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
  MarketplaceProductBatchResult,
} from "../../core/marketplace.types";

import { TrendyolClient } from "./trendyol.client";
import {
  TrendyolProductV2Payload,
  TrendyolProductPublishMetadata,
  TrendyolVariantPublishMetadata,
} from "./trendyol-product.types";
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
    supportsProductPublish: true,
    supportsListingStatusUpdate: true,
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

  async publishProduct(product: MarketplaceProductInput): Promise<SyncResult> {
    if (!product.name.trim() || product.variants.length === 0) {
      throw new Error("TRENDYOL_PRODUCT_AND_VARIANTS_REQUIRED");
    }

    if (product.variants.length > 1000) {
      throw new Error("TRENDYOL_MAXIMUM_BATCH_SIZE_EXCEEDED");
    }

    const metadata =
      product.metadata as unknown as TrendyolProductPublishMetadata;

    if (
      !metadata?.productMainId?.trim() ||
      !Number.isInteger(metadata.brandId) ||
      !Number.isInteger(metadata.categoryId) ||
      !Number.isInteger(metadata.vatRate) ||
      !Array.isArray(metadata.images) ||
      metadata.images.length === 0 ||
      metadata.images.length > 8
    ) {
      throw new Error("INVALID_TRENDYOL_PRODUCT_METADATA");
    }

    const invalidImage = metadata.images.some(
      (image) => !image.url || !image.url.startsWith("https://"),
    );

    if (invalidImage) {
      throw new Error("TRENDYOL_IMAGES_MUST_USE_HTTPS");
    }

    const barcodes = new Set<string>();

    const payload: TrendyolProductV2Payload = {
      items: product.variants.map((variant) => {
        const barcode = variant.barcode?.trim();

        if (!barcode) {
          throw new Error("TRENDYOL_BARCODE_REQUIRED");
        }

        if (barcodes.has(barcode)) {
          throw new Error("DUPLICATE_TRENDYOL_BARCODE");
        }

        barcodes.add(barcode);

        if (
          !Number.isFinite(variant.price) ||
          variant.price <= 0 ||
          !Number.isInteger(variant.stock) ||
          variant.stock < 0
        ) {
          throw new Error("INVALID_TRENDYOL_VARIANT_PRICE_OR_STOCK");
        }

        const variantMetadata =
          variant.metadata as unknown as TrendyolVariantPublishMetadata;

        if (
          !Number.isFinite(variantMetadata?.listPrice) ||
          variantMetadata.listPrice <= 0 ||
          variantMetadata.listPrice < variant.price ||
          !Array.isArray(variantMetadata.attributes)
        ) {
          throw new Error("INVALID_TRENDYOL_VARIANT_METADATA");
        }

        return {
          barcode,
          title: product.name,
          productMainId: metadata.productMainId,
          brandId: metadata.brandId,
          categoryId: metadata.categoryId,
          quantity: variant.stock,
          description: product.description ?? "",
          listPrice: variantMetadata.listPrice,
          salePrice: variant.price,
          images: metadata.images,
          vatRate: metadata.vatRate,
          attributes: variantMetadata.attributes,
        };
      }),
    };

    const response = await this.client.request<{
      batchRequestId: string;
    }>(
      `/integration/product/sellers/${this.client.getSellerId()}/v2/products`,
      {
        method: "POST",
        body: payload,
      },
    );

    if (!response?.batchRequestId) {
      throw new Error("TRENDYOL_BATCH_REQUEST_ID_MISSING");
    }

    return {
      success: true,
      message: "Trendyol product publishing batch accepted",
      externalId: response.batchRequestId,
    };
  }

  async updateListingStatus(
    _externalProductId: string,
    barcodes: string[],
    status: "ACTIVE" | "INACTIVE",
  ): Promise<SyncResult> {
    if (!barcodes.length) {
      throw new Error("TRENDYOL_BARCODE_REQUIRED");
    }

    if (barcodes.length > 1000) {
      throw new Error("TRENDYOL_MAXIMUM_BATCH_SIZE_EXCEEDED");
    }

    const uniqueBarcodes = new Set<string>();

    const validatedItems = barcodes.map((value) => {
      const barcode = value.trim();

      if (!barcode) {
        throw new Error("TRENDYOL_BARCODE_REQUIRED");
      }

      if (barcode.length > 40) {
        throw new Error("TRENDYOL_BARCODE_TOO_LONG");
      }

      if (uniqueBarcodes.has(barcode)) {
        throw new Error("DUPLICATE_TRENDYOL_BARCODE");
      }

      uniqueBarcodes.add(barcode);

      return {
        barcode,
        archived: status === "INACTIVE",
      };
    });

    const response = await this.client.request<{
      batchRequestId: string;
    }>(
      `/integration/product/sellers/${this.client.getSellerId()}/products/archive-state`,
      {
        method: "PUT",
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
      message: `Trendyol listing status update batch accepted: ${status}`,
      externalId: response.batchRequestId,
    };
  }

  async getStockBatchResult(batchRequestId: string): Promise<StockBatchResult> {
    return this.client.getStockBatchResult(batchRequestId);
  }

  async getProductBatchResult(
    batchRequestId: string,
  ): Promise<MarketplaceProductBatchResult> {
    return this.client.getProductBatchResult(batchRequestId);
  }

  async getListingStatusBatchResult(
    batchRequestId: string,
  ): Promise<MarketplaceProductBatchResult> {
    return this.client.getProductBatchResult(batchRequestId);
  }
}
