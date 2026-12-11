import { Prisma } from "@prisma/client";
import { prisma } from "../../../../config/prisma";

import { createTrendyolConnector } from "../../connectors/trendyol/trendyol.factory";
import { createMockTrendyolConnector } from "../../connectors/mock/mock-trendyol.factory";

import { StockUpdate } from "../../core/marketplace.types";

interface TrendyolStockSyncParams {
  organizationId: string;
  storeId: string;
}

export async function syncTrendyolStock({
  organizationId,
  storeId,
}: TrendyolStockSyncParams) {
  // 1. Verify the active Trendyol store.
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
      operation: "SYNC_STOCK",
      status: "PENDING",
      payload: {
        source: "CENTRAL_INVENTORY",
        stockPolicy: "AVAILABLE_QUANTITY",
      },
    },
  });

  let totalFetched = 0;
  let totalProcessed = 0;
  let totalFailed = 0;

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

    // 5. Retrieve active marketplace listings and central inventory.
    const listings = await prisma.marketplaceListing.findMany({
      where: {
        organizationId,
        storeId,
        status: "ACTIVE",
      },
      include: {
        variants: true,
        product: {
          include: {
            variants: {
              include: {
                inventory: {
                  where: {
                    warehouse: {
                      organizationId,
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const updates: StockUpdate[] = [];
    const marketplaceVariantIds = new Map<string, string>();
    const validationFailures: {
      marketplaceVariantId: string;
      message: string;
    }[] = [];

    for (const listing of listings) {
      for (const marketplaceVariant of listing.variants) {
        totalFetched++;

        // Match the marketplace variant to the central catalog.
        const centralVariant = listing.product.variants.find(
          (variant) =>
            (marketplaceVariant.externalSku &&
              variant.sku === marketplaceVariant.externalSku) ||
            (marketplaceVariant.externalBarcode &&
              variant.barcode === marketplaceVariant.externalBarcode),
        );

        if (!centralVariant) {
          validationFailures.push({
            marketplaceVariantId: marketplaceVariant.id,
            message: "CENTRAL_VARIANT_NOT_FOUND",
          });
          continue;
        }

        // Trendyol requires a barcode for stock updates.
        const barcode = marketplaceVariant.externalBarcode?.trim();

        if (!barcode) {
          validationFailures.push({
            marketplaceVariantId: marketplaceVariant.id,
            message: "TRENDYOL_BARCODE_REQUIRED",
          });
          continue;
        }

        // Only available stock is published.
        // Reserved quantities are deliberately excluded.
        const availableQuantity = centralVariant.inventory.reduce(
          (total, inventory) => total + inventory.availableQuantity,
          0,
        );

        updates.push({
          sku: marketplaceVariant.externalSku ?? centralVariant.sku,
          barcode,
          quantity: availableQuantity,
        });

        marketplaceVariantIds.set(barcode, marketplaceVariant.id);
      }
    }

    // 6. Do not partially synchronize if mapping validation fails.
    if (validationFailures.length > 0) {
      totalFailed = validationFailures.length;

      throw new Error(
        `${totalFailed} marketplace variant(s) failed stock validation`,
      );
    }

    if (updates.length === 0) {
      throw new Error("NO_ACTIVE_MAPPED_VARIANTS_FOUND");
    }

    // Keep the first implementation within Trendyol's batch limit.
    if (updates.length > 1000) {
      throw new Error("TRENDYOL_MAXIMUM_BATCH_SIZE_EXCEEDED");
    }

    // 7. Publish central available stock.
    const syncResult = await connector.updateStock(updates);

    if (!syncResult.success) {
      totalFailed = updates.length;
      throw new Error(syncResult.message);
    }

    const batchRequestId = syncResult.externalId ?? null;

    // A real Trendyol response only confirms batch acceptance.
    // The mock connector processes updates synchronously.
    if (!mockMode && !batchRequestId) {
      throw new Error("TRENDYOL_BATCH_REQUEST_ID_MISSING");
    }

    const isCompleted =
      mockMode && process.env.MARKETPLACE_MOCK_ASYNC_STOCK !== "true";

    totalProcessed = isCompleted ? updates.length : 0;

    const result = {
      batchRequestId,
      message: syncResult.message,
      stockPolicy: "AVAILABLE_QUANTITY",
      batchAccepted: true,
      totalFetched,
      totalProcessed,
      totalFailed,
      items: updates.map((item) => ({
        marketplaceVariantId: marketplaceVariantIds.get(item.barcode!),
        sku: item.sku,
        barcode: item.barcode,
        quantity: item.quantity,
      })),
    };

    const jobStatus = isCompleted ? "SUCCESS" : "RUNNING";

    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status: jobStatus,
        finishedAt: isCompleted ? new Date() : null,
        totalFetched,
        totalProcessed,
        totalFailed,
        result: result as unknown as Prisma.InputJsonValue,
        lastError: null,
      },
    });

    return {
      jobId: job.id,
      storeId,
      status: jobStatus,
      ...result,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown stock synchronization error";

    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status: "FAILED",
        finishedAt: new Date(),
        totalFetched,
        totalProcessed,
        totalFailed:
          totalFailed > 0 ? totalFailed : totalFetched - totalProcessed,
        result: {
          synchronizationError: message,
          totalFetched,
          totalProcessed,
          totalFailed,
        } as unknown as Prisma.InputJsonValue,
        lastError: message.slice(0, 2000),
      },
    });

    throw error;
  }
}
