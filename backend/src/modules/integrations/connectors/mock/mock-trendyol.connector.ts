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
} from "../../core/marketplace.types";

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

  private products: MarketplaceProduct[];
  private stock: MarketplaceStock[];
  private orders: MarketplaceOrder[];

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
    if (this.products.some((entry) => entry.sku === product.sku)) {
      return {
        success: false,
        message: `SKU already exists in mock Trendyol: ${product.sku}`,
      };
    }

    if (
      !Number.isFinite(product.price) ||
      product.price <= 0 ||
      !Number.isInteger(product.stock) ||
      product.stock < 0
    ) {
      return {
        success: false,
        message: "Invalid product price or stock quantity",
      };
    }

    const externalProductId = `MOCK-${this.storeId.slice(0, 8)}-PRODUCT-${this.products.length + 1}`;

    const externalVariantId = `${externalProductId}-VARIANT`;

    this.products.push({
      externalProductId,
      externalVariantId,
      sku: product.sku,
      barcode: product.barcode,
      name: product.name,
      description: product.description,
      price: product.price,
      stock: product.stock,
      status: "ACTIVE",
    });

    this.stock.push({
      externalProductId,
      externalVariantId,
      sku: product.sku,
      barcode: product.barcode,
      quantity: product.stock,
    });

    return {
      success: true,
      message: "Product published to mock Trendyol",
      externalId: externalProductId,
    };
  }

  async updateListingStatus(
    externalProductId: string,
    status: "ACTIVE" | "INACTIVE",
  ): Promise<SyncResult> {
    const product = this.products.find(
      (entry) => entry.externalProductId === externalProductId,
    );

    if (!product) {
      return {
        success: false,
        message: "Mock marketplace product not found",
      };
    }

    product.status = status;

    return {
      success: true,
      message: `Mock listing status updated to ${status}`,
      externalId: externalProductId,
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
