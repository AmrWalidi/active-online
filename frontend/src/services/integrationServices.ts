import { apiRequest } from "./api";
import type { IntegrationStoresResponse } from "../types/integration";
import type { IntegrationHealthResponse } from "../types/integrationHealth";

export async function getIntegrationStores() {
  return apiRequest<IntegrationStoresResponse>("/stores");
}

export async function getIntegrationHealth() {
  return apiRequest<IntegrationHealthResponse>("/integrations/health");
}
