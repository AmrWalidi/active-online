import { MockTrendyolConnector } from "./mock-trendyol.connector";
import { marketplaceRegistry } from "../../core/marketplace.registry";

export function createMockTrendyolConnector(storeId: string) {
  if (!storeId.trim()) {
    throw new Error("Store ID is required");
  }

  // Reuse the existing mock instance to preserve its in-memory state.
  if (marketplaceRegistry.has(storeId, "TRENDYOL")) {
    const existing = marketplaceRegistry.get(storeId, "TRENDYOL");

    if (existing instanceof MockTrendyolConnector) {
      return existing;
    }
  }

  const connector = new MockTrendyolConnector(storeId);

  marketplaceRegistry.register(storeId, connector);

  return connector;
}
