import { Prisma } from "@prisma/client";
import { prisma } from "../../../../config/prisma";
import { createTrendyolConnector } from "../../connectors/trendyol/trendyol.factory";
import { createMockTrendyolConnector } from "../../connectors/mock/mock-trendyol.factory";
import { ProductSyncParams } from "../../core/marketplace.types";
import { mapMarketplaceProductsToCatalog } from "./../marketplace-product-mapping.service";

const PAGE_SIZE = 200;
const MAX_PAGES = 50;

interface TrendyolProductSyncParams {
  organizationId: string;
  storeId: string;
  updatedSince?: Date;
}

export async function syncTrendyolProducts({
  organizationId,
  storeId,
  updatedSince,
}: TrendyolProductSyncParams) {
  // 1. Verify the marketplace account.
  const store = await prisma.store.findFirst({
    where: {
      id: storeId,
      organizationId,
      platform: "TRENDYOL",
      status: "ACTIVE",
    },
    select: {
      id: true,
    },
  });

  if (!store) {
    throw new Error("STORE_NOT_AVAILABLE");
  }

  // 2. Create a synchronization job.
  const job = await prisma.syncJob.create({
    data: {
      organizationId,
      storeId,
      operation: "SYNC_PRODUCTS",
      status: "PENDING",
      payload: {
        updatedSince: updatedSince?.toISOString() ?? null,
      },
    },
  });

  let totalFetched = 0;
  let totalProcessed = 0;

  try {
    // 3. Select the real or mock connector.
    const mockMode = process.env.MARKETPLACE_MOCK_MODE === "true";

    if (mockMode && process.env.NODE_ENV === "production") {
      throw new Error("Mock marketplace mode is disabled in production");
    }

    const connector = mockMode
      ? createMockTrendyolConnector(storeId)
      : await createTrendyolConnector(storeId, organizationId);

    // 4. Mark the job as running.
    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status: "RUNNING",
        startedAt: new Date(),
        attempts: { increment: 1 },
      },
    });

    // 5. Fetch all marketplace product pages.
    const marketplaceProducts = [];

    let completedPagination = false;

    for (let page = 0; page < MAX_PAGES; page++) {
      const params: ProductSyncParams = {
        page,
        pageSize: PAGE_SIZE,
        updatedSince,
      };

      const products = await connector.fetchProducts(params);

      marketplaceProducts.push(...products);
      totalFetched += products.length;

      if (products.length < PAGE_SIZE) {
        completedPagination = true;
        break;
      }
    }

    if (!completedPagination) {
      throw new Error("PRODUCT_SYNC_PAGINATION_LIMIT_REACHED");
    }

    // 6. Map marketplace products to the central catalog.
    const mappingResult = await mapMarketplaceProductsToCatalog({
      organizationId,
      storeId,
      products: marketplaceProducts,
    });

    totalProcessed = mappingResult.totalMatched;

    const status = mappingResult.totalUnmatched > 0 ? "FAILED" : "SUCCESS";

    // 7. Persist the synchronization result.
    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status,
        finishedAt: new Date(),
        totalFetched,
        totalProcessed,
        totalFailed: mappingResult.totalUnmatched,
        result: { ...mappingResult } as unknown as Prisma.InputJsonValue,
        lastError:
          mappingResult.totalUnmatched > 0
            ? `${mappingResult.totalUnmatched} marketplace products could not be mapped`
            : null,
      },
    });

    return {
      jobId: job.id,
      status,
      ...mappingResult,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown product synchronization error";

    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status: "FAILED",
        finishedAt: new Date(),
        totalFetched,
        totalProcessed,
        totalFailed: totalFetched - totalProcessed,
        result: {
          synchronizationError: message,
        } as unknown as Prisma.InputJsonValue,
        lastError: message.slice(0, 2000),
      },
    });

    throw error;
  }
}
