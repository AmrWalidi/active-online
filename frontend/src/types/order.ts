export type OrderStatus =
  | "NEW"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "DELAYED"
  | "CANCELLED"
  | "RETURNED";

export type OrderSource = "MANUAL" | "MARKETPLACE";

export interface OrderStore {
  id: string;
  name: string;
  platform: string;
}

export interface OrderProduct {
  id: string;
  sku: string;
  product: {
    id: string;
    name: string;
  };
}

export interface OrderItem {
  id: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  variant: OrderProduct;
}

export interface OrderCostSummary {
  id: string;
  orderId: string;
  type:
    | "PRODUCT"
    | "PRINTING"
    | "PACKAGING"
    | "PLATFORM_COMMISSION"
    | "SHIPPING"
    | "TAX"
    | "ADVERTISING"
    | "RETURN"
    | "OTHER";
  amount: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  externalOrderId?: string | null;
  customerName: string | null;
  source: OrderSource;
  status: OrderStatus;
  currency: string;
  subtotal: string;
  totalAmount: string;
  createdAt: string;
  store: OrderStore;
  items?: OrderItem[];
  costs?: OrderCostSummary[];
}

export interface OrdersResponse {
  success: boolean;
  data: Order[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  message?: string;
}

export interface OrderDetailResponse {
  success: boolean;
  data: Order;
  message?: string;
}
