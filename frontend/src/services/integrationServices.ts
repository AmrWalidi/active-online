import { apiRequest } from "./api";
import type { IntegrationStoresResponse } from "../types/integration";
import type { IntegrationHealthResponse } from "../types/integrationHealth";

export interface TrendyolCredentialsInput {
  sellerId: string;
  apiKey: string;
  apiSecret: string;
  environment: "PRODUCTION" | "STAGE";
  userAgentName: string;
  storeFrontCode?: string;
}

export interface TrendyolCredentialMetadata {
  id: string;
  storeId: string;
  expiresAt: string | null;
  lastValidatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TrendyolCredentialsResponse {
  success: boolean;
  data: {
    configured: boolean;
    credentials: TrendyolCredentialMetadata | null;
  };
}

export interface TrendyolConnectionResponse {
  success: boolean;
  message: string;
  data: {
    mode: "MOCK" | "REAL";
    connection: {
      success: boolean;
      message: string;
    };
  };
}

export async function getIntegrationStores() {
  return apiRequest<IntegrationStoresResponse>("/stores");
}

export async function getIntegrationHealth() {
  return apiRequest<IntegrationHealthResponse>("/integrations/health");
}

export async function getTrendyolCredentials(storeId: string) {
  return apiRequest<TrendyolCredentialsResponse>(
    `/integrations/trendyol/stores/${storeId}/credentials`,
  );
}

export async function saveTrendyolCredentials(
  storeId: string,
  credentials: TrendyolCredentialsInput,
) {
  return apiRequest(`/integrations/trendyol/stores/${storeId}/credentials`, {
    method: "PUT",
    body: JSON.stringify(credentials),
  });
}

export async function deleteTrendyolCredentials(storeId: string) {
  return apiRequest(`/integrations/trendyol/stores/${storeId}/credentials`, {
    method: "DELETE",
  });
}

export async function testTrendyolConnection(storeId: string) {
  return apiRequest<TrendyolConnectionResponse>(
    `/integrations/trendyol/stores/${storeId}/test-connection`,
    {
      method: "POST",
    },
  );
}
