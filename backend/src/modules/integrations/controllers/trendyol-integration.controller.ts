import { Request, Response } from "express";
import { Prisma, IntegrationSyncStatus } from "@prisma/client";
import { prisma } from "../../../config/prisma";
import { marketplaceOrderSchema } from "../schemas/integrations.schemas";
import {
  trendyolOrderSyncSchema,
  trendyolProductPublishSchema,
  trendyolCredentialsSchema,
} from "../schemas/trendyol-integrations.schemas";
import { recordSyncLog } from "./integrations.controller";
import { syncTrendyolOrders } from "./../services/trendyol/trendyol-order-sync.service";
import { importTrendyolOrder } from "./../services/order-import.service";
import { retryFailedTrendyolOrders } from "./../services/trendyol/trendyol-order-retry.service";
import { syncTrendyolProducts } from "./../services/trendyol/trendyol-product-sync.service";
import { syncTrendyolStock } from "../services/trendyol/trendyol-stock-sync.service";
import { checkTrendyolStockBatch } from "../services/trendyol/trendyol-stock-batch-status.service";
import { importTrendyolStock } from "../services/trendyol/trendyol-stock-import.service";
import { syncTrendyolPrices } from "../services/trendyol/trendyol-price-sync.service";
import { publishTrendyolProduct } from "../services/trendyol/trendyol-product-publish.service";
import { updateTrendyolListingStatus } from "../services/trendyol/trendyol-listing-status.service";
import { checkTrendyolListingStatusBatch } from "../services/trendyol/trendyol-listing-status-batch.service";
import { checkTrendyolProductBatch } from "../services/trendyol/trendyol-product-publish-status.service";
import {
  saveMarketplaceCredentials,
  getMarketplaceCredentialMetadata,
  deleteMarketplaceCredentials,
  markCredentialsValidated,
} from "../services/marketplace-credentials.service";

import { createTrendyolConnector } from "../connectors/trendyol/trendyol.factory";
import { createMockTrendyolConnector } from "../connectors/mock/mock-trendyol.factory";

export async function saveTrendyolCredentialsController(
  req: Request,
  res: Response,
) {
  try {
    const organizationId = req.user?.organizationId;
    const storeIdParam = req.params.storeId;
    const storeId = Array.isArray(storeIdParam)
      ? storeIdParam[0]
      : storeIdParam;

    if (!storeId) {
      return res.status(400).json({
        success: false,
        message: "Invalid store ID",
      });
    }

    if (!organizationId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const parsed = trendyolCredentialsSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid Trendyol credentials",
        errors: parsed.error.flatten(),
      });
    }

    const store = await prisma.store.findFirst({
      where: {
        id: storeId,
        organizationId,
        platform: "TRENDYOL",
      },
      select: {
        id: true,
      },
    });

    if (!store) {
      return res.status(404).json({
        success: false,
        message: "Trendyol store not found",
      });
    }

    const credentials = await saveMarketplaceCredentials(
      storeId,
      organizationId,
      parsed.data,
    );

    return res.status(200).json({
      success: true,
      message: "Trendyol credentials saved successfully",
      data: credentials,
    });
  } catch (error) {
    console.error("Save Trendyol credentials error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save Trendyol credentials",
    });
  }
}

export async function getTrendyolCredentialsController(
  req: Request,
  res: Response,
) {
  try {
    const organizationId = req.user?.organizationId;
    const storeIdParam = req.params.storeId;
    const storeId = Array.isArray(storeIdParam)
      ? storeIdParam[0]
      : storeIdParam;

    if (!organizationId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    if (!storeId) {
      return res.status(400).json({
        success: false,
        message: "Invalid store ID",
      });
    }

    const store = await prisma.store.findFirst({
      where: {
        id: storeId,
        organizationId,
        platform: "TRENDYOL",
      },
      select: {
        id: true,
      },
    });

    if (!store) {
      return res.status(404).json({
        success: false,
        message: "Trendyol store not found",
      });
    }

    const metadata = await getMarketplaceCredentialMetadata(
      storeId,
      organizationId,
    );

    return res.status(200).json({
      success: true,
      data: {
        configured: metadata !== null,
        credentials: metadata,
      },
    });
  } catch (error) {
    console.error("Get Trendyol credentials error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve Trendyol credential status",
    });
  }
}

export async function deleteTrendyolCredentialsController(
  req: Request,
  res: Response,
) {
  try {
    const organizationId = req.user?.organizationId;
    const storeIdParam = req.params.storeId;
    const storeId = Array.isArray(storeIdParam)
      ? storeIdParam[0]
      : storeIdParam;

    if (!organizationId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    if (!storeId) {
      return res.status(400).json({
        success: false,
        massage: "Invalid store ID",
      });
    }

    const store = await prisma.store.findFirst({
      where: {
        id: storeId,
        organizationId,
        platform: "TRENDYOL",
      },
      select: {
        id: true,
      },
    });

    if (!store) {
      return res.status(404).json({
        success: false,
        message: "Trendyol store not found",
      });
    }

    await deleteMarketplaceCredentials(storeId, organizationId);

    return res.status(200).json({
      success: true,
      message: "Trendyol credentials deleted successfully",
    });
  } catch (error) {
    console.error("Delete Trendyol credentials error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete Trendyol credentials",
    });
  }
}

export async function testTrendyolConnectionController(
  req: Request,
  res: Response,
) {
  try {
    const organizationId = req.user?.organizationId;
    const storeIdParam = req.params.storeId;
    const storeId = Array.isArray(storeIdParam)
      ? storeIdParam[0]
      : storeIdParam;

    if (!organizationId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    if (!storeId) {
      return res.status(400).json({
        success: false,
        massage: "Invalid store ID",
      });
    }

    const store = await prisma.store.findFirst({
      where: {
        id: storeId,
        organizationId,
        platform: "TRENDYOL",
      },
      select: {
        id: true,
      },
    });

    if (!store) {
      return res.status(404).json({
        success: false,
        message: "Trendyol store not found",
      });
    }

    const mockMode = process.env.MARKETPLACE_MOCK_MODE === "true";

    if (mockMode && process.env.NODE_ENV === "production") {
      return res.status(403).json({
        success: false,
        message: "Mock mode is not permitted in production",
      });
    }

    const connector = mockMode
      ? createMockTrendyolConnector(storeId)
      : await createTrendyolConnector(storeId, organizationId);

    const result = await connector.testConnection();

    if (result.success && !mockMode) {
      await markCredentialsValidated(storeId, organizationId);
    }

    return res.status(result.success ? 200 : 502).json({
      success: result.success,
      message: result.message,
      data: {
        mode: mockMode ? "MOCK" : "REAL",
        connection: result,
      },
    });
  } catch (error) {
    console.error("Test Trendyol connection error:", error);

    return res.status(502).json({
      success: false,
      message: "Trendyol connection test failed",
    });
  }
}

export async function receiveTrendyolOrder(req: Request, res: Response) {
  let storeId: string | undefined;
  let externalOrderId: string | undefined;

  try {
    // 1. Verify webhook secret.
    const expectedSecret = process.env.MARKETPLACE_WEBHOOK_SECRET;
    const receivedSecret = req.header("x-webhook-secret");

    if (!expectedSecret || receivedSecret !== expectedSecret) {
      return res.status(401).json({
        success: false,
        message: "Invalid webhook credentials",
      });
    }

    // 2. Validate payload.
    const validation = marketplaceOrderSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid marketplace order payload",
        errors: validation.error.flatten(),
      });
    }

    const input = validation.data;
    externalOrderId = input.externalOrderId;

    // 3. Resolve connected store.
    const store = await prisma.store.findFirst({
      where: {
        externalStoreId: input.externalStoreId,
        platform: "TRENDYOL",
        status: "ACTIVE",
      },
      select: {
        id: true,
        organizationId: true,
      },
    });

    if (!store) {
      return res.status(404).json({
        success: false,
        message: "Connected Trendyol store not found",
      });
    }

    storeId = store.id;

    // 4. Import order.
    const order = await importTrendyolOrder({
      organizationId: store.organizationId,
      input,
    });

    // 5. Record successful import.
    await recordSyncLog({
      storeId,
      status: IntegrationSyncStatus.SUCCESS,
      externalOrderId,
      message: "Order imported successfully",
    });

    return res.status(201).json({
      success: true,
      message: "Trendyol order imported successfully",
      data: {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown integration error";

    // 6. Record failed import when the store is known.
    if (storeId) {
      await recordSyncLog({
        storeId,
        status: IntegrationSyncStatus.FAILED,
        externalOrderId,
        message: errorMessage,
      });
    }

    // 7. Handle duplicate database records.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        success: false,
        message: "This marketplace order has already been imported",
      });
    }

    if (errorMessage === "STORE_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Connected Trendyol store not found",
      });
    }

    if (errorMessage === "WAREHOUSE_NOT_FOUND") {
      return res.status(409).json({
        success: false,
        message: "No warehouse is configured for this organization",
      });
    }

    if (
      errorMessage === "CONFLICTING_SKU_PRICES" ||
      errorMessage.startsWith("VARIANT_NOT_FOUND:") ||
      errorMessage.startsWith("INSUFFICIENT_STOCK:")
    ) {
      return res.status(409).json({
        success: false,
        message: errorMessage,
      });
    }

    console.error("Trendyol webhook error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to import marketplace order",
    });
  }
}

export async function syncTrendyolOrdersController(
  req: Request,
  res: Response,
) {
  try {
    // 1. Validate request.
    const validation = trendyolOrderSyncSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid Trendyol synchronization request",
        errors: validation.error.flatten(),
      });
    }

    // 2. Get organization from authenticated user.
    const organizationId = req.user?.organizationId;

    if (!organizationId) {
      return res.status(401).json({
        success: false,
        message: "Authenticated organization not found",
      });
    }

    const { storeId, startDate, endDate } = validation.data;

    // 3. Verify store ownership and platform.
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
      return res.status(404).json({
        success: false,
        message: "Active Trendyol store not found",
      });
    }

    // 4. Run synchronization.
    const result = await syncTrendyolOrders({
      organizationId,
      storeId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
    });

    return res.status(result.status === "SUCCESS" ? 200 : 207).json({
      success: result.status === "SUCCESS",
      message:
        result.status === "SUCCESS"
          ? "Trendyol orders synchronized successfully"
          : "Trendyol synchronization completed with failed orders",
      data: result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown synchronization error";

    if (
      message === "STORE_NOT_FOUND" ||
      message.includes("No marketplace connector registered")
    ) {
      return res.status(404).json({
        success: false,
        message: "Trendyol store or connector not found",
      });
    }

    console.error("Trendyol order synchronization error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to synchronize Trendyol orders",
    });
  }
}

export async function retryFailedTrendyolOrdersController(
  req: Request,
  res: Response,
) {
  try {
    const organizationId = req.user?.organizationId;

    if (!organizationId) {
      return res.status(401).json({
        success: false,
        message: "Authenticated organization not found",
      });
    }

    const jobIdParam = req.params.jobId;
    const jobId = Array.isArray(jobIdParam) ? jobIdParam[0] : jobIdParam;

    if (!jobId) {
      return res.status(400).json({
        success: false,
        message: "Synchronization job ID is required",
      });
    }

    const result = await retryFailedTrendyolOrders({
      organizationId,
      jobId,
    });

    return res.status(result.status === "SUCCESS" ? 200 : 207).json({
      success: result.status === "SUCCESS",
      message:
        result.status === "SUCCESS"
          ? "Failed Trendyol orders retried successfully"
          : "Retry completed with remaining failed orders",
      data: result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown retry error";

    if (message === "SYNC_JOB_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Synchronization job not found",
      });
    }

    if (
      message === "INVALID_SYNC_OPERATION" ||
      message === "SYNC_JOB_NOT_RETRYABLE" ||
      message === "MAX_RETRY_ATTEMPTS_REACHED" ||
      message === "STORE_NOT_AVAILABLE" ||
      message === "NO_FAILED_ORDERS_TO_RETRY"
    ) {
      return res.status(409).json({
        success: false,
        message,
      });
    }

    console.error("Trendyol order retry error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retry Trendyol orders",
    });
  }
}

export async function syncTrendyolProductsController(
  req: Request,
  res: Response,
) {
  try {
    const organizationId = req.user?.organizationId;

    if (!organizationId) {
      return res.status(401).json({
        success: false,
        message: "Authenticated organization not found",
      });
    }

    const storeId = req.body?.storeId;
    const updatedSinceValue = req.body?.updatedSince;

    if (typeof storeId !== "string") {
      return res.status(400).json({
        success: false,
        message: "A valid storeId is required",
      });
    }

    let updatedSince: Date | undefined;

    if (updatedSinceValue !== undefined) {
      if (typeof updatedSinceValue !== "string") {
        return res.status(400).json({
          success: false,
          message: "updatedSince must be a valid ISO date string",
        });
      }

      updatedSince = new Date(updatedSinceValue);

      if (Number.isNaN(updatedSince.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid updatedSince date",
        });
      }
    }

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
      return res.status(404).json({
        success: false,
        message: "Active Trendyol store not found",
      });
    }

    const result = await syncTrendyolProducts({
      organizationId,
      storeId,
      updatedSince,
    });

    return res.status(result.status === "SUCCESS" ? 200 : 207).json({
      success: result.status === "SUCCESS",
      message:
        result.status === "SUCCESS"
          ? "Trendyol products synchronized successfully"
          : "Product synchronization completed with unmatched products",
      data: result,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown product synchronization error";

    if (message === "STORE_NOT_AVAILABLE") {
      return res.status(404).json({
        success: false,
        message: "Active Trendyol store not found",
      });
    }

    console.error("Trendyol product synchronization error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to synchronize Trendyol products",
    });
  }
}

export async function syncTrendyolStockController(req: Request, res: Response) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const storeId = req.params.storeId;

    if (typeof storeId !== "string" || !storeId.trim()) {
      return res.status(400).json({
        success: false,
        message: "Invalid store ID",
      });
    }

    const result = await syncTrendyolStock({
      organizationId: req.user.organizationId,
      storeId,
    });

    return res.status(200).json({
      success: true,
      message: "Trendyol stock synchronization completed",
      data: result,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    if (message === "STORE_NOT_AVAILABLE") {
      return res.status(404).json({
        success: false,
        message: "Active Trendyol store not found",
      });
    }

    console.error("Trendyol stock synchronization failed:", message);

    return res.status(500).json({
      success: false,
      message: "Trendyol stock synchronization failed",
      error: message,
    });
  }
}

export async function importTrendyolStockController(
  req: Request,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const storeId = req.params.storeId;

    if (typeof storeId !== "string" || !storeId.trim()) {
      return res.status(400).json({
        success: false,
        message: "Invalid store ID",
      });
    }

    const result = await importTrendyolStock({
      organizationId: req.user.organizationId,
      storeId,
    });

    return res.status(result.status === "SUCCESS" ? 200 : 207).json({
      success: result.status === "SUCCESS",
      message:
        result.status === "SUCCESS"
          ? "Trendyol stock imported successfully"
          : "Stock import completed with failures",
      data: result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown stock import error";

    if (message === "STORE_NOT_AVAILABLE") {
      return res.status(404).json({
        success: false,
        message: "Active Trendyol store not found",
      });
    }

    if (message === "MAIN_WAREHOUSE_NOT_FOUND") {
      return res.status(409).json({
        success: false,
        message: "Main Warehouse not found for this organization",
      });
    }

    console.error("Trendyol stock import failed:", message);

    return res.status(500).json({
      success: false,
      message: "Trendyol stock import failed",
      error: message,
    });
  }
}

export async function checkTrendyolStockBatchController(
  req: Request,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const jobId = req.params.jobId;

    if (typeof jobId !== "string" || !jobId.trim()) {
      return res.status(400).json({
        success: false,
        message: "Valid synchronization job ID is required",
      });
    }

    const result = await checkTrendyolStockBatch({
      organizationId: req.user.organizationId,
      jobId,
    });

    return res.status(200).json({
      success: true,
      message: "Trendyol stock batch status retrieved",
      data: result,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    if (message === "SYNC_JOB_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Synchronization job not found",
      });
    }

    if (
      message === "SYNC_JOB_NOT_RUNNING" ||
      message === "TRENDYOL_BATCH_REQUEST_ID_MISSING" ||
      message === "INVALID_MARKETPLACE_PLATFORM"
    ) {
      return res.status(400).json({
        success: false,
        message,
      });
    }

    console.error("Trendyol stock batch status check failed:", message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve Trendyol stock batch status",
    });
  }
}

export async function syncTrendyolPricesController(
  req: Request,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const storeId = req.params.storeId;

    if (typeof storeId !== "string" || !storeId.trim()) {
      return res.status(400).json({
        success: false,
        message: "Invalid store ID",
      });
    }

    const result = await syncTrendyolPrices({
      organizationId: req.user.organizationId,
      storeId,
    });

    return res.status(200).json({
      success: true,
      message: "Trendyol price synchronization submitted",
      data: result,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";

    if (message === "STORE_NOT_AVAILABLE") {
      return res.status(404).json({
        success: false,
        message: "Active Trendyol store not found",
      });
    }

    console.error("Trendyol price synchronization failed:", message);

    return res.status(500).json({
      success: false,
      message: "Trendyol price synchronization failed",
      error: message,
    });
  }
}

export async function publishTrendyolProductController(
  req: Request,
  res: Response,
) {
  try {
    const organizationId = req.user?.organizationId;

    if (!organizationId) {
      return res.status(401).json({
        success: false,
        message: "Authenticated organization not found",
      });
    }

    const validation = trendyolProductPublishSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid Trendyol product publishing request",
        errors: validation.error.flatten(),
      });
    }

    const result = await publishTrendyolProduct({
      organizationId,
      input: validation.data,
    });

    return res.status(202).json({
      success: true,
      message: "Trendyol product publishing submitted",
      data: result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown publishing error";

    if (
      message === "STORE_NOT_AVAILABLE" ||
      message === "PRODUCT_NOT_AVAILABLE" ||
      message === "PRODUCT_VARIANT_NOT_FOUND"
    ) {
      return res.status(404).json({
        success: false,
        message,
      });
    }

    if (
      message.startsWith("TRENDYOL_") ||
      message.startsWith("PRODUCT_") ||
      message.startsWith("DUPLICATE_")
    ) {
      return res.status(409).json({
        success: false,
        message,
      });
    }

    console.error("Trendyol product publishing error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to publish Trendyol product",
    });
  }
}

export async function updateTrendyolListingStatusController(
  req: Request,
  res: Response,
) {
  try {
    const organizationId = req.user?.organizationId;

    if (!organizationId) {
      return res.status(401).json({
        success: false,
        message: "Authenticated organization not found",
      });
    }

    const { storeId, listingId } = req.params;
    const { status } = req.body ?? {};

    if (
      typeof storeId !== "string" ||
      !storeId.trim() ||
      typeof listingId !== "string" ||
      !listingId.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid store and listing IDs are required",
      });
    }

    if (status !== "ACTIVE" && status !== "INACTIVE") {
      return res.status(400).json({
        success: false,
        message: "Status must be ACTIVE or INACTIVE",
      });
    }

    const result = await updateTrendyolListingStatus({
      organizationId,
      storeId,
      listingId,
      status,
    });

    return res.status(202).json({
      success: true,
      message: "Trendyol listing status update submitted",
      data: result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown listing status error";

    if (message === "MARKETPLACE_LISTING_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message,
      });
    }

    if (message.startsWith("TRENDYOL_") || message.startsWith("DUPLICATE_")) {
      return res.status(409).json({
        success: false,
        message,
      });
    }

    console.error("Trendyol listing status update error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update Trendyol listing status",
    });
  }
}

export async function checkTrendyolListingStatusBatchController(
  req: Request,
  res: Response,
) {
  try {
    const organizationId = req.user?.organizationId;

    if (!organizationId) {
      return res.status(401).json({
        success: false,
        message: "Authenticated organization not found",
      });
    }

    const { storeId, listingId } = req.params;

    if (
      typeof storeId !== "string" ||
      !storeId.trim() ||
      typeof listingId !== "string" ||
      !listingId.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid store and listing IDs are required",
      });
    }

    const result = await checkTrendyolListingStatusBatch({
      organizationId,
      storeId,
      listingId,
    });

    return res.status(200).json({
      success: true,
      message: "Trendyol listing status batch retrieved",
      data: result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown batch status error";

    if (message === "MARKETPLACE_LISTING_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message,
      });
    }

    if (message.startsWith("TRENDYOL_") || message.startsWith("DUPLICATE_")) {
      return res.status(409).json({
        success: false,
        message,
      });
    }

    console.error("Trendyol listing status batch check error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve Trendyol listing status batch",
    });
  }
}

export async function checkTrendyolProductBatchController(
  req: Request,
  res: Response,
) {
  try {
    const organizationId = req.user!.organizationId;
    const storeIdParam = req.params.storeId;
    const listingIdParam = req.params.listingId;
    const storeId = Array.isArray(storeIdParam)
      ? storeIdParam[0]
      : storeIdParam;
    const listingId = Array.isArray(listingIdParam)
      ? listingIdParam[0]
      : listingIdParam;

    if (!storeId || !listingId) {
      return res.status(400).json({
        success: false,
        message: "Invalid store or listing ID",
      });
    }

    const result = await checkTrendyolProductBatch({
      organizationId,
      storeId,
      listingId,
    });

    return res.status(200).json({
      success: true,
      message: "Trendyol product publishing batch checked",
      data: result,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to check Trendyol product publishing batch";

    return res.status(400).json({
      success: false,
      message,
    });
  }
}
