import { MarketplaceConnector } from "../../core/marketplace.connector";
import {
  ConnectionResult,
  MarketplaceOrder,
  MarketplaceOrderItem,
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
  MarketplaceProductBatchResult,
  StockBatchResult,
} from "../../core/marketplace.types";

type MockProductBatchOutcome = "SUCCESS" | "PARTIAL" | "FAILED" | "PENDING";

export class MockTrendyolConnector implements MarketplaceConnector {
  readonly platform = "TRENDYOL" as const;

  readonly capabilities: MarketplaceCapabilities = {
    supportsOrderFetch: true,
    supportsProductFetch: true,
    supportsStockFetch: true,
    supportsStockUpdate: true,
    supportsPriceUpdate: true,
    supportsProductPublish: true,
    supportsListingStatusUpdate: true,
  };

  private readonly productBatchOutcome: MockProductBatchOutcome =
    process.env.MOCK_TRENDYOL_PRODUCT_BATCH_OUTCOME === "PARTIAL" ||
    process.env.MOCK_TRENDYOL_PRODUCT_BATCH_OUTCOME === "FAILED" ||
    process.env.MOCK_TRENDYOL_PRODUCT_BATCH_OUTCOME === "PENDING"
      ? process.env.MOCK_TRENDYOL_PRODUCT_BATCH_OUTCOME
      : "SUCCESS";

  private products: MarketplaceProduct[];
  private stock: MarketplaceStock[];
  private orders: MarketplaceOrder[];
  private listingStatusBatches = new Map<
    string,
    {
      externalProductId: string;
      status: "ACTIVE" | "INACTIVE";
      barcodes: string[];
    }
  >();
  private stockBatches = new Map<
    string,
    {
      items: StockUpdate[];
    }
  >();

  constructor(private readonly storeId: string) {
    const prefix = `MOCK-${storeId.slice(0, 8)}`;

    // Sample marketplace product.
    this.products = [
      {
        externalProductId: `${prefix}-PRODUCT-001`,
        externalVariantId: `${prefix}-VARIANT-001`,
        sku: "TSHIRT-BLK-M",
        barcode: "MOCK-BARCODE-001",
        name: "Classic T-Shirt - Black - Medium",
        description: "Mock Trendyol product for integration testing",
        price: 250,
        stock: 11,
        status: "ACTIVE",
      },
    ];

    this.stock = [
      {
        externalProductId: `${prefix}-PRODUCT-001`,
        externalVariantId: `${prefix}-VARIANT-001`,
        sku: "TSHIRT-BLK-M",
        barcode: "MOCK-BARCODE-001",
        quantity: 11,
      },
    ];

    // One deterministic order, dated one day before synchronization.
    this.orders = [
      {
        externalOrderId: `${prefix}-ORDER-001`,
        orderNumber: `${prefix}-1001`,
        customerName: "Mock Customer",
        status: "Created",
        orderDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
        items: [
          {
            sku: "TSHIRT-BLK-M",
            quantity: 2,
            unitPrice: 250,
          },
        ],
      },
    ];

    // Optional failure scenario for testing partial order imports.
    if (process.env.MARKETPLACE_MOCK_INCLUDE_INVALID_ORDER === "true") {
      this.orders.push({
        externalOrderId: `${prefix}-ORDER-INVALID-001`,
        orderNumber: `${prefix}-1002`,
        customerName: "Mock Invalid Customer",
        status: "Created",
        orderDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
        items: [
          {
            sku: "MOCK-UNKNOWN-SKU",
            quantity: 1,
            unitPrice: 150,
          },
        ],
      });
    }

    // Optional failure scenario for testing unmatched marketplace products.
    if (process.env.MARKETPLACE_MOCK_INCLUDE_INVALID_PRODUCT === "true") {
      this.products.push({
        externalProductId: `${prefix}-PRODUCT-INVALID-001`,
        externalVariantId: `${prefix}-VARIANT-INVALID-001`,
        sku: "MOCK-UNKNOWN-PRODUCT-SKU",
        barcode: "MOCK-UNKNOWN-PRODUCT-BARCODE",
        name: "Unknown Mock Product",
        description: "Product used to test unmatched catalog mapping",
        price: 150,
        stock: 5,
        status: "ACTIVE",
      });
    }
  }

  async testConnection(): Promise<ConnectionResult> {
    return {
      success: true,
      message: "Mock Trendyol connection is working",
    };
  }

  async fetchOrders(params: OrderSyncParams): Promise<MarketplaceOrder[]> {
    const page = params.page ?? 0;
    const pageSize = params.pageSize ?? 50;

    this.validatePagination(page, pageSize);

    let filteredOrders = [...this.orders];

    if (params.startDate) {
      filteredOrders = filteredOrders.filter(
        (order) => order.orderDate >= params.startDate!,
      );
    }

    if (params.endDate) {
      filteredOrders = filteredOrders.filter(
        (order) => order.orderDate <= params.endDate!,
      );
    }

    const startIndex = page * pageSize;

    return filteredOrders.slice(startIndex, startIndex + pageSize);
  }

  async fetchProducts(
    params: ProductSyncParams,
  ): Promise<MarketplaceProduct[]> {
    const page = params.page ?? 0;
    const pageSize = params.pageSize ?? 50;

    this.validatePagination(page, pageSize);

    if (process.env.MARKETPLACE_MOCK_EMPTY_PRODUCTS === "true") {
      return [];
    }

    const startIndex = page * pageSize;

    return this.products.slice(startIndex, startIndex + pageSize);
  }

  async fetchStock(params: StockSyncParams): Promise<MarketplaceStock[]> {
    const page = params.page ?? 0;
    const pageSize = params.pageSize ?? 50;

    this.validatePagination(page, pageSize);

    const startIndex = page * pageSize;

    return this.stock.slice(startIndex, startIndex + pageSize);
  }

  async updateStock(items: StockUpdate[]): Promise<SyncResult> {
    if (items.length === 0) {
      return {
        success: false,
        message: "No stock items provided",
      };
    }

    const seenSkus = new Set<string>();

    // Validate all items before modifying mock stock.
    for (const item of items) {
      if (!item.sku?.trim()) {
        return {
          success: false,
          message: "Stock item SKU is required",
        };
      }

      if (!Number.isInteger(item.quantity) || item.quantity < 0) {
        return {
          success: false,
          message: `Invalid stock quantity for SKU ${item.sku}`,
        };
      }

      if (seenSkus.has(item.sku)) {
        return {
          success: false,
          message: `Duplicate stock SKU: ${item.sku}`,
        };
      }

      seenSkus.add(item.sku);

      const stockItem = this.stock.find((entry) => entry.sku === item.sku);

      if (!stockItem) {
        return {
          success: false,
          message: `Mock marketplace SKU not found: ${item.sku}`,
        };
      }
    }

    if (process.env.MARKETPLACE_MOCK_ASYNC_STOCK === "true") {
      const batchRequestId = `MOCK-STOCK-${this.storeId.slice(0, 8)}-${crypto.randomUUID()}`;

      this.stockBatches.set(batchRequestId, {
        items: items.map((item) => ({ ...item })),
      });

      return {
        success: true,
        message: `${items.length} stock item(s) accepted for asynchronous processing`,
        externalId: batchRequestId,
      };
    }

    // Apply updates after all validation succeeds.
    for (const item of items) {
      const stockItem = this.stock.find((entry) => entry.sku === item.sku);

      if (stockItem) {
        stockItem.quantity = item.quantity;
      }

      const product = this.products.find((entry) => entry.sku === item.sku);

      if (product) {
        product.stock = item.quantity;
      }
    }

    return {
      success: true,
      message: `${items.length} stock item(s) updated in mock Trendyol`,
      externalId: `MOCK-STOCK-${Date.now()}`,
    };
  }

  async getStockBatchResult(batchRequestId: string): Promise<StockBatchResult> {
    const normalizedBatchRequestId = batchRequestId.trim();

    if (!normalizedBatchRequestId) {
      throw new Error("MOCK_STOCK_BATCH_REQUEST_ID_REQUIRED");
    }

    const batch = this.stockBatches.get(normalizedBatchRequestId);

    if (!batch) {
      throw new Error("MOCK_STOCK_BATCH_NOT_FOUND");
    }

    // Apply stock changes only when the batch is polled.
    for (const item of batch.items) {
      const stockItem = this.stock.find((entry) => entry.sku === item.sku);

      if (!stockItem) {
        throw new Error(`MOCK_STOCK_SKU_NOT_FOUND: ${item.sku}`);
      }
    }

    for (const item of batch.items) {
      const stockItem = this.stock.find((entry) => entry.sku === item.sku);

      const product = this.products.find((entry) => entry.sku === item.sku);

      if (stockItem) {
        stockItem.quantity = item.quantity;
      }

      if (product) {
        product.stock = item.quantity;
      }
    }

    return {
      batchRequestId: normalizedBatchRequestId,
      items: batch.items.map((item) => ({
        requestItem: {
          barcode: item.barcode,
          quantity: item.quantity,
        },
        status: "SUCCESS",
        failureReasons: [],
      })),
      itemCount: batch.items.length,
      failedItemCount: 0,
      batchRequestType: "STOCK",
    };
  }

  async updatePrices(items: PriceUpdate[]): Promise<SyncResult> {
    if (items.length === 0) {
      return {
        success: false,
        message: "No price updates provided",
      };
    }

    const seenSkus = new Set<string>();

    // Validate the complete batch before modifying any products.
    for (const item of items) {
      const sku = item.sku?.trim();

      if (!sku) {
        return {
          success: false,
          message: "SKU is required for every price update",
        };
      }

      if (!Number.isFinite(item.price) || item.price <= 0) {
        return {
          success: false,
          message: `Invalid price for SKU ${sku}`,
        };
      }

      if (seenSkus.has(sku)) {
        return {
          success: false,
          message: `Duplicate SKU in price update batch: ${sku}`,
        };
      }

      seenSkus.add(sku);

      const product = this.products.find((entry) => entry.sku === sku);

      if (!product) {
        return {
          success: false,
          message: `Mock marketplace SKU not found: ${sku}`,
        };
      }
    }

    // Apply updates only after every item has passed validation.
    for (const item of items) {
      const product = this.products.find(
        (entry) => entry.sku === item.sku.trim(),
      );

      if (product) {
        product.price = item.price;
      }
    }

    return {
      success: true,
      message: `${items.length} price item(s) updated in mock Trendyol`,
    };
  }

  async publishProduct(product: MarketplaceProductInput): Promise<SyncResult> {
    if (!product.name.trim() || product.variants.length === 0) {
      return {
        success: false,
        message: "Product name and at least one variant are required",
      };
    }

    const skus = product.variants.map((variant) => variant.sku);

    if (new Set(skus).size !== skus.length) {
      return {
        success: false,
        message: "Duplicate SKU found in publishing request",
      };
    }

    const existingSku = skus.find((sku) =>
      this.products.some((entry) => entry.sku === sku),
    );

    if (existingSku) {
      return {
        success: false,
        message: `SKU already exists in mock Trendyol: ${existingSku}`,
      };
    }

    const invalidVariant = product.variants.find(
      (variant) =>
        !variant.sku.trim() ||
        !Number.isFinite(variant.price) ||
        variant.price <= 0 ||
        !Number.isInteger(variant.stock) ||
        variant.stock < 0,
    );

    if (invalidVariant) {
      return {
        success: false,
        message: "Invalid variant SKU, price, or stock quantity",
      };
    }

    const externalProductId = `MOCK-${this.storeId.slice(0, 8)}-PRODUCT-${this.products.length + 1}`;

    for (const [index, variant] of product.variants.entries()) {
      const externalVariantId = `${externalProductId}-VARIANT-${index + 1}`;

      this.products.push({
        externalProductId,
        externalVariantId,
        sku: variant.sku,
        barcode: variant.barcode,
        name: product.name,
        description: product.description,
        price: variant.price,
        stock: variant.stock,
        status: "PENDING",
      });

      this.stock.push({
        externalProductId,
        externalVariantId,
        sku: variant.sku,
        barcode: variant.barcode,
        quantity: variant.stock,
      });
    }

    return {
      success: true,
      message: "Product submitted to mock Trendyol",
      externalId: externalProductId,
    };
  }

  async getProductBatchResult(
    batchRequestId: string,
  ): Promise<MarketplaceProductBatchResult> {
    const normalizedBatchRequestId = batchRequestId.trim();

    if (!normalizedBatchRequestId) {
      throw new Error("MOCK_PRODUCT_BATCH_REQUEST_ID_REQUIRED");
    }

    const batchProducts = this.products.filter(
      (product) => product.externalProductId === normalizedBatchRequestId,
    );

    if (batchProducts.length === 0) {
      throw new Error("MOCK_PRODUCT_BATCH_NOT_FOUND");
    }

    const items = batchProducts.map((product, index) => {
      let status: string;
      let failureReasons: string[] = [];

      switch (this.productBatchOutcome) {
        case "SUCCESS":
          status = "SUCCESS";
          break;

        case "PARTIAL":
          status = index === 0 ? "SUCCESS" : "FAILED";
          failureReasons = status === "FAILED" ? ["MOCK_VALIDATION_ERROR"] : [];
          break;

        case "FAILED":
          status = "FAILED";
          failureReasons = ["MOCK_PRODUCT_REJECTED"];
          break;

        case "PENDING":
          status = "IN_PROGRESS";
          break;
      }

      if (status === "SUCCESS") {
        product.status = "ACTIVE";
      } else if (status === "FAILED") {
        product.status = "ERROR";
      }

      return {
        requestItem: {
          barcode: product.barcode,
        },
        status,
        failureReasons,
      };
    });

    const failedItemCount = items.filter(
      (item) => item.status === "FAILED",
    ).length;

    return {
      batchRequestId: normalizedBatchRequestId,
      items,
      itemCount: items.length,
      failedItemCount,
      batchRequestType: "PRODUCT",
    };
  }

  async updateListingStatus(
    externalProductId: string,
    barcodes: string[],
    status: "ACTIVE" | "INACTIVE",
  ): Promise<SyncResult> {
    if (barcodes.length === 0) {
      return {
        success: false,
        message: "At least one barcode is required",
      };
    }

    const uniqueBarcodes = [...new Set(barcodes)];

    if (uniqueBarcodes.length !== barcodes.length) {
      return {
        success: false,
        message: "Duplicate barcodes found",
      };
    }

    const matchingProducts = this.products.filter(
      (product) =>
        product.externalProductId === externalProductId &&
        product.barcode &&
        uniqueBarcodes.includes(product.barcode),
    );

    if (matchingProducts.length !== uniqueBarcodes.length) {
      return {
        success: false,
        message: "One or more mock marketplace variants were not found",
      };
    }

    for (const product of matchingProducts) {
      product.status = status;
    }

    const batchRequestId = `MOCK-STATUS-${this.storeId.slice(0, 8)}-${crypto.randomUUID()}`;

    this.listingStatusBatches.set(batchRequestId, {
      externalProductId,
      status,
      barcodes: uniqueBarcodes,
    });

    return {
      success: true,
      message: `Mock listing status update submitted: ${status}`,
      externalId: batchRequestId,
    };
  }

  async getListingStatusBatchResult(
    batchRequestId: string,
  ): Promise<MarketplaceProductBatchResult> {
    const normalizedBatchRequestId = batchRequestId.trim();

    if (!normalizedBatchRequestId) {
      throw new Error("MOCK_LISTING_STATUS_BATCH_REQUEST_ID_REQUIRED");
    }

    const batch = this.listingStatusBatches.get(normalizedBatchRequestId);

    if (!batch) {
      throw new Error("MOCK_LISTING_STATUS_BATCH_NOT_FOUND");
    }

    const matchingProducts = this.products.filter(
      (product) =>
        product.externalProductId === batch.externalProductId &&
        product.barcode &&
        batch.barcodes.includes(product.barcode),
    );

    if (matchingProducts.length !== batch.barcodes.length) {
      throw new Error("MOCK_LISTING_STATUS_BATCH_VARIANTS_MISMATCH");
    }

    for (const product of matchingProducts) {
      product.status = batch.status;
    }

    return {
      batchRequestId: normalizedBatchRequestId,
      items: matchingProducts.map((product) => ({
        requestItem: {
          barcode: product.barcode,
        },
        status: "SUCCESS",
        failureReasons: [],
      })),
      itemCount: matchingProducts.length,
      failedItemCount: 0,
      batchRequestType: "LISTING_STATUS",
    };
  }

  private validatePagination(page: number, pageSize: number): void {
    if (!Number.isInteger(page) || page < 0) {
      throw new Error("Mock pagination page must be a non-negative integer");
    }

    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 200) {
      throw new Error("Mock pagination pageSize must be between 1 and 200");
    }
  }
}
