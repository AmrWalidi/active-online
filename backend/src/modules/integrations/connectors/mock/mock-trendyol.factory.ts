import { MockTrendyolConnector } from "./mock-trendyol.connector";
import { marketplaceRegistry } from "../../core/marketplace.registry";

export function createMockTrendyolConnector(storeId: string) {
  if (!storeId.trim()) {
    throw new Error("Store ID is required");
  }

  const connector = new MockTrendyolConnector(storeId);

  marketplaceRegistry.register(storeId, connector);

  return connector;
}
