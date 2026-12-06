import { apiRequest } from "./api";
import type { IntegrationStore, StorePlatform } from "../types/integration";
interface StoreResponse {
  success: boolean;
  message: string;
  data: IntegrationStore;
}

export interface CreateStoreInput {
  name: string;
  platform: StorePlatform;
  externalStoreId?: string | null;
}

export type UpdateStoreInput = Partial<CreateStoreInput> & {
  status?: "ACTIVE" | "INACTIVE";
};

export async function getStores() {
  return apiRequest<{
    success: boolean;
    count: number;
    data: IntegrationStore[];
  }>("/stores");
}

export async function createStore(data: CreateStoreInput) {
  return apiRequest<StoreResponse>("/stores", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateStore(storeId: string, data: UpdateStoreInput) {
  return apiRequest<StoreResponse>(`/stores/${storeId}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}
