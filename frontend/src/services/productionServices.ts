import { apiRequest } from "./api";

import type {
  ProductionStagesResponse,
  ProductionStage,
  UpdateProductionStageInput,
  AssignProductionStageInput,
} from "../types/production";

import type { Order } from "../types/order";

interface ProductionStageResponse {
  success: boolean;
  message: string;
  data: ProductionStage;
}

export async function getOrderStages(orderId: string) {
  return apiRequest<ProductionStagesResponse>(`/orders/${orderId}/stages`);
}

export async function updateProductionStage(
  orderId: string,
  stageId: string,
  data: UpdateProductionStageInput,
) {
  return apiRequest<ProductionStageResponse>(
    `/orders/${orderId}/stages/${stageId}`,
    {
      method: "PATCH",
      body: JSON.stringify(data),
    },
  );
}

export async function assignProductionStage(
  orderId: string,
  stageId: string,
  data: AssignProductionStageInput,
) {
  return apiRequest<ProductionStageResponse>(
    `/orders/${orderId}/stages/${stageId}/assign`,
    {
      method: "PATCH",
      body: JSON.stringify(data),
    },
  );
}

export async function getMyProductionOrders() {
  return apiRequest<{
    success: boolean;
    count: number;
    data: Order[];
  }>("/orders/my-production-work");
}
