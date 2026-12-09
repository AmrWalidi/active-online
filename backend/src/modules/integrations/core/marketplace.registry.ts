import { MarketplaceConnector } from "./marketplace.connector";
import { MarketplacePlatform } from "./marketplace.types";

class MarketplaceRegistry {
  // Each Active Online store represents one marketplace account.
  private connectors = new Map<string, MarketplaceConnector>();

  register(storeId: string, connector: MarketplaceConnector): void {
    if (!storeId.trim()) {
      throw new Error("Store ID is required");
    }

    const existing = this.connectors.get(storeId);

    if (existing && existing.platform !== connector.platform) {
      throw new Error(
        `Store ${storeId} is already registered for ${existing.platform}`,
      );
    }

    // Replacing the connector allows refreshed credentials
    // to be used without restarting the application.
    this.connectors.set(storeId, connector);
  }

  get(
    storeId: string,
    expectedPlatform?: MarketplacePlatform,
  ): MarketplaceConnector {
    const connector = this.connectors.get(storeId);

    if (!connector) {
      throw new Error(
        `No marketplace connector registered for store: ${storeId}`,
      );
    }

    if (expectedPlatform && connector.platform !== expectedPlatform) {
      throw new Error(
        `Store ${storeId} is not connected to ${expectedPlatform}`,
      );
    }

    return connector;
  }

  has(storeId: string, platform?: MarketplacePlatform): boolean {
    const connector = this.connectors.get(storeId);

    if (!connector) {
      return false;
    }

    return !platform || connector.platform === platform;
  }

  unregister(storeId: string): void {
    this.connectors.delete(storeId);
  }

  getRegisteredStoreIds(platform?: MarketplacePlatform): string[] {
    return Array.from(this.connectors.entries())
      .filter(([, connector]) => !platform || connector.platform === platform)
      .map(([storeId]) => storeId);
  }
}

export const marketplaceRegistry = new MarketplaceRegistry();
