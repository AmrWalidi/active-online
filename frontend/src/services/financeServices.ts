import { apiRequest } from "./api";

export type OrderCostType =
  | "PRODUCT"
  | "PRINTING"
  | "PACKAGING"
  | "PLATFORM_COMMISSION"
  | "SHIPPING"
  | "TAX"
  | "ADVERTISING"
  | "RETURN"
  | "OTHER";

export interface OrderCost {
  id: string;
  orderId: string;
  type: OrderCostType;
  amount: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderFinance {
  orderId: string;
  orderNumber: string;
  store: {
    id: string;
    name: string;
    platform: string;
  };
  currency: string;
  revenue: string;
  totalCosts: string;
  profit: string;
  profitMargin: string;
  isProfitable: boolean;
  costsByType: Record<string, string>;
  costs: OrderCost[];
}

export interface OrderFinanceResponse {
  success: boolean;
  data: OrderFinance;
}

export interface OrderCostResponse {
  success: boolean;
  message: string;
  data: OrderCost;
}

export interface OrderCostInput {
  type: OrderCostType;
  amount: string;
  note?: string | null;
}

export async function getOrderFinance(
  orderId: string,
): Promise<OrderFinanceResponse> {
  return apiRequest<OrderFinanceResponse>(`/orders/${orderId}/finance`);
}

export async function addOrderCost(
  orderId: string,
  data: OrderCostInput,
): Promise<OrderCostResponse> {
  return apiRequest<OrderCostResponse>(`/orders/${orderId}/costs`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateOrderCost(
  orderId: string,
  costId: string,
  data: OrderCostInput,
): Promise<OrderCostResponse> {
  return apiRequest<OrderCostResponse>(`/orders/${orderId}/costs/${costId}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function deleteOrderCost(
  orderId: string,
  costId: string,
): Promise<{ success: boolean; message: string }> {
  return apiRequest(`/orders/${orderId}/costs/${costId}`, {
    method: "DELETE",
  });
}
