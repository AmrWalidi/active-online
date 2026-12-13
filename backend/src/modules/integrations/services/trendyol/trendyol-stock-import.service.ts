import { Prisma } from "@prisma/client";
import { prisma } from "../../../../config/prisma";

import { createTrendyolConnector } from "../../connectors/trendyol/trendyol.factory";
import { createMockTrendyolConnector } from "../../connectors/mock/mock-trendyol.factory";

import { MarketplaceStock } from "../../core/marketplace.types";

interface TrendyolStockImportParams {
  organizationId: string;
  storeId: string;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 50;

export async function importTrendyolStock({
  organizationId,
  storeId,
}: TrendyolStockImportParams) {
  const store = await prisma.store.findFirst({
    where: {
      id: storeId,
      organizationId,
      platform: "TRENDYOL",
      status: "ACTIVE",
    },
    select: { id: true },
  });

  if (!store) {
    throw new Error("STORE_NOT_AVAILABLE");
  }

  const job = await prisma.syncJob.create({
    data: {
      organizationId,
      storeId,
      operation: "IMPORT_STOCK",
      status: "PENDING",
      payload: {
        source: "TRENDYOL",
        destination: "CENTRAL_INVENTORY",
        warehouse: "Main Warehouse",
        existingInventoryPolicy: "PRESERVE",
      },
    },
  });

  let totalFetched = 0;
  let totalProcessed = 0;
  let totalFailed = 0;

  try {
    const mockMode = process.env.MARKETPLACE_MOCK_MODE === "true";

    if (mockMode && process.env.NODE_ENV === "production") {
      throw new Error("Mock marketplace mode is disabled in production");
    }

    const connector = mockMode
      ? createMockTrendyolConnector(storeId)
      : await createTrendyolConnector(storeId, organizationId);

    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status: "RUNNING",
        startedAt: new Date(),
        attempts: { increment: 1 },
      },
    });

    const warehouse = await prisma.warehouse.findFirst({
      where: {
        organizationId,
        name: "Main Warehouse",
      },
      select: { id: true },
    });

    if (!warehouse) {
      throw new Error("MAIN_WAREHOUSE_NOT_FOUND");
    }

    // Fetch all pages. An empty page indicates the end.
    const marketplaceStock: MarketplaceStock[] = [];

    let reachedEnd = false;

    for (let page = 0; page <= MAX_PAGES; page++) {
      const items = await connector.fetchStock({
        page,
        pageSize: PAGE_SIZE,
      });

      if (items.length === 0) {
        reachedEnd = true;
        break;
      }

      marketplaceStock.push(...items);

      if (page === MAX_PAGES) {
        throw new Error("TRENDYOL_STOCK_MAXIMUM_PAGE_LIMIT_EXCEEDED");
      }
    }

    if (!reachedEnd) {
      throw new Error("TRENDYOL_STOCK_PAGINATION_INCOMPLETE");
    }

    totalFetched = marketplaceStock.length;

    if (totalFetched === 0) {
      throw new Error("NO_TRENDYOL_STOCK_FOUND");
    }

    const successfulItems: Array<{
      sku: string | null;
      barcode: string | null;
      quantity: number;
      variantId: string;
      inventoryId: string;
      action: "CREATED" | "EXISTING";
    }> = [];

    const failures: Array<{
      sku: string | null;
      barcode: string | null;
      message: string;
    }> = [];

    for (const item of marketplaceStock) {
      const sku = item.sku?.trim() || null;
      const barcode = item.barcode?.trim() || null;

      if (!sku && !barcode) {
        totalFailed++;

        failures.push({
          sku,
          barcode,
          message: "SKU_AND_BARCODE_MISSING",
        });

        continue;
      }

      if (
        item.quantity === undefined ||
        !Number.isSafeInteger(item.quantity) ||
        item.quantity < 0
      ) {
        totalFailed++;

        failures.push({
          sku,
          barcode,
          message: "INVALID_STOCK_QUANTITY",
        });

        continue;
      }

      try {
        // Match SKU first, then barcode.
        let variant = sku
          ? await prisma.productVariant.findFirst({
              where: {
                organizationId,
                sku,
              },
              select: { id: true },
            })
          : null;

        if (!variant && barcode) {
          variant = await prisma.productVariant.findFirst({
            where: {
              organizationId,
              barcode,
            },
            select: { id: true },
          });
        }

        if (!variant) {
          throw new Error("CENTRAL_VARIANT_NOT_FOUND");
        }

        const result = await prisma.$transaction(async (tx) => {
          const existing = await tx.inventory.findUnique({
            where: {
              variantId_warehouseId: {
                variantId: variant.id,
                warehouseId: warehouse.id,
              },
            },
            select: { id: true },
          });

          const inventory = await tx.inventory.upsert({
            where: {
              variantId_warehouseId: {
                variantId: variant.id,
                warehouseId: warehouse.id,
              },
            },
            create: {
              variantId: variant.id,
              warehouseId: warehouse.id,
              availableQuantity: item.quantity!,
            },
            // Never overwrite an existing central inventory quantity.
            update: {},
          });

          return {
            inventory,
            action: existing ? ("EXISTING" as const) : ("CREATED" as const),
          };
        });

        successfulItems.push({
          sku,
          barcode,
          quantity: item.quantity,
          variantId: variant.id,
          inventoryId: result.inventory.id,
          action: result.action,
        });

        totalProcessed++;
      } catch (error) {
        totalFailed++;

        failures.push({
          sku,
          barcode,
          message:
            error instanceof Error ? error.message : "UNKNOWN_IMPORT_ERROR",
        });
      }
    }

    const result = {
      warehouse: "Main Warehouse",
      totalFetched,
      totalProcessed,
      totalFailed,
      created: successfulItems.filter((item) => item.action === "CREATED")
        .length,
      existing: successfulItems.filter((item) => item.action === "EXISTING")
        .length,
      items: successfulItems,
      failures,
    };

    const status =
      totalFailed === 0 ? "SUCCESS" : totalProcessed > 0 ? "SUCCESS" : "FAILED";

    await prisma.syncJob.update({
      where: { id: job.id },
      data: {
        status,
        finishedAt: new Date(),
        totalFetched,
        totalProcessed,
        totalFailed,
        result: result as unknown as Prisma.InputJsonValue,
        lastError:
          totalFailed > 0
            ? `${totalFailed} stock item(s) failed to import`
            : null,
      },
    });

    return {
      jobId: job.id,
      storeId,
      status,
      ...result,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown stock import error";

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
