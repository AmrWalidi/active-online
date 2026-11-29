import { apiRequest } from "./api";
import type {
  OrderStatus,
  OrdersResponse,
  OrderDetailResponse,
} from "../types/order";

interface GetOrdersParams {
  page?: number;
  limit?: number;
  status?: OrderStatus;
  storeId?: string;
}

export async function getOrders(
  params: GetOrdersParams = {},
): Promise<OrdersResponse> {
  const query = new URLSearchParams();

  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.status) query.set("status", params.status);
  if (params.storeId) query.set("storeId", params.storeId);

  const queryString = query.toString();

  return apiRequest<OrdersResponse>(
    `/orders${queryString ? `?${queryString}` : ""}`,
  );
}

export async function getOrderById(id: string): Promise<OrderDetailResponse> {
  return apiRequest<OrderDetailResponse>(`/orders/${id}`);
}

export async function updateOrderStatus(
  id: string,
  status: OrderStatus,
): Promise<{ success: boolean; message: string }> {
  return apiRequest(`/orders/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function cancelOrder(
  id: string,
): Promise<{ success: boolean; message: string }> {
  return apiRequest(`/orders/${id}/cancel`, {
    method: "POST",
  });
}
