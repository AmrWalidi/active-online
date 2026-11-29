import { apiRequest } from "./api";
import type { IntegrationStoresResponse } from "../types/integration";

export async function getIntegrationStores() {
  return apiRequest<IntegrationStoresResponse>("/stores");
}
