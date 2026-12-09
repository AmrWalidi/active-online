import { getMarketplaceCredentials } from "../../services/marketplace-credentials.service";

import { TrendyolClient } from "./trendyol.client";
import { TrendyolConnector } from "./trendyol.connector";
import { marketplaceRegistry } from "../../core/marketplace.registry";

export async function createTrendyolConnector(
  storeId: string,
  organizationId: string,
): Promise<TrendyolConnector> {
  const credentials = await getMarketplaceCredentials(storeId, organizationId);

  if (!credentials) {
    throw new Error(
      "Trendyol credentials have not been configured for this store",
    );
  }

  const requiredFields = [
    "sellerId",
    "apiKey",
    "apiSecret",
    "environment",
    "userAgentName",
  ];

  for (const field of requiredFields) {
    if (typeof credentials[field] !== "string" || !credentials[field].trim()) {
      throw new Error(`Missing Trendyol credential field: ${field}`);
    }
  }

  const environment = credentials.environment;

  if (environment !== "PRODUCTION" && environment !== "STAGE") {
    throw new Error("Invalid Trendyol environment");
  }

  const client = new TrendyolClient({
    sellerId: credentials.sellerId,
    apiKey: credentials.apiKey,
    apiSecret: credentials.apiSecret,
    environment,
    userAgentName: credentials.userAgentName,
    storeFrontCode: credentials.storeFrontCode,
  });

  const connector = new TrendyolConnector(client);

  marketplaceRegistry.register(storeId, connector);

  return connector;
}
