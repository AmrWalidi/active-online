import { TrendyolClient } from "./trendyol.client";

import {
  MarketplaceOrder,
  OrderSyncParams,
} from "../../core/marketplace.types";

interface TrendyolOrderLine {
  stockCode?: string;
  barcode?: string;
  quantity: number;
  lineUnitPrice: number;
}

interface TrendyolOrderPackage {
  shipmentPackageId: number;
  orderNumber: string;
  customerFirstName?: string;
  customerLastName?: string;
  shipmentAddress?: {
    firstName?: string;
    lastName?: string;
    fullName?: string;
  };
  orderDate: number;
  shipmentPackageStatus?: string;
  status?: string;
  lines: TrendyolOrderLine[];
}

interface TrendyolOrderPage {
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
  content: TrendyolOrderPackage[];
}

const MAX_PAGE_SIZE = 200;
const MAX_PAGE = 49;
const MAX_DATE_RANGE_DAYS = 14;
const MAX_HISTORY_DAYS = 30;

function validateOrderParams(params: OrderSyncParams) {
  const page = params.page ?? 0;
  const size = params.pageSize ?? 50;

  if (!Number.isInteger(page) || page < 0 || page > MAX_PAGE) {
    throw new Error("Order page must be between 0 and 49");
  }

  if (!Number.isInteger(size) || size < 1 || size > MAX_PAGE_SIZE) {
    throw new Error("Order page size must be between 1 and 200");
  }

  if (
    (params.startDate && !params.endDate) ||
    (!params.startDate && params.endDate)
  ) {
    throw new Error("Both startDate and endDate must be provided together");
  }

  if (params.startDate && params.endDate) {
    const start = params.startDate.getTime();
    const end = params.endDate.getTime();

    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      throw new Error("Invalid order date range");
    }

    if (start >= end) {
      throw new Error("startDate must be before endDate");
    }

    const rangeDays = (end - start) / (1000 * 60 * 60 * 24);

    if (rangeDays > MAX_DATE_RANGE_DAYS) {
      throw new Error("Trendyol order date range cannot exceed 14 days");
    }

    const earliestAllowed = Date.now() - MAX_HISTORY_DAYS * 24 * 60 * 60 * 1000;

    if (start < earliestAllowed) {
      throw new Error(
        "Trendyol order retrieval is limited to the last 30 days",
      );
    }
  }

  return { page, size };
}

function mapTrendyolOrder(order: TrendyolOrderPackage): MarketplaceOrder {
  if (
    !order.shipmentPackageId ||
    !order.orderNumber ||
    !Number.isFinite(order.orderDate)
  ) {
    throw new Error("Invalid Trendyol order package");
  }

  const address = order.shipmentAddress;

  const customerName =
    address?.fullName ||
    [
      address?.firstName || order.customerFirstName,
      address?.lastName || order.customerLastName,
    ]
      .filter(Boolean)
      .join(" ") ||
    undefined;

  const items = (order.lines ?? []).map((line) => {
    const sku = line.stockCode || line.barcode;

    if (!sku) {
      throw new Error(
        `Missing SKU or barcode in Trendyol order ${order.orderNumber}`,
      );
    }

    return {
      sku,
      quantity: line.quantity,
      unitPrice: line.lineUnitPrice,
    };
  });

  return {
    externalOrderId: String(order.shipmentPackageId),
    orderNumber: order.orderNumber,
    customerName,
    status: order.shipmentPackageStatus || order.status || "UNKNOWN",
    orderDate: new Date(order.orderDate),
    items,
  };
}

export async function fetchTrendyolOrders(
  client: TrendyolClient,
  params: OrderSyncParams = {},
): Promise<MarketplaceOrder[]> {
  const { page, size } = validateOrderParams(params);

  const query: Record<string, string | number | undefined> = {
    page,
    size,
    orderByField: "PackageLastModifiedDate",
    orderByDirection: "DESC",
  };

  if (params.startDate && params.endDate) {
    query.startDate = params.startDate.getTime();
    query.endDate = params.endDate.getTime();
  }

  const response = await client.request<TrendyolOrderPage>(
    `/integration/order/sellers/${client.getSellerId()}/v2/orders`,
    { query },
  );

  if (!Array.isArray(response.content)) {
    throw new Error("Invalid Trendyol orders response");
  }

  return response.content.map(mapTrendyolOrder);
}
