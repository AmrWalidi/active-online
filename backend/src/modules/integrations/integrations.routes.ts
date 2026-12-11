import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";
import {
  receiveTrendyolOrder,
  syncTrendyolOrdersController,
  retryFailedTrendyolOrdersController,
  syncTrendyolProductsController,
  syncTrendyolStockController,
  checkTrendyolStockBatchController,
  syncTrendyolPricesController,
  publishTrendyolProductController,
  updateTrendyolListingStatusController,
  checkTrendyolListingStatusBatchController,
} from "../integrations/controllers/trendyol-integration.controller";
import { getIntegrationHealth } from "./controllers/integrations-health.controller";
import {
  compareMarketplaceStockController,
  compareMarketplacePricesController,
} from "./controllers/integrations.controller";

const router = Router();

// Webhook authentication uses the shared secret.
router.post("/trendyol/webhook", receiveTrendyolOrder);

// Health endpoint requires an authenticated user with stores.read permission.
router.get(
  "/health",
  authenticate,
  requirePermission("stores.read"),
  getIntegrationHealth,
);

// Manually synchronize orders from a connected Trendyol seller account.
router.post(
  "/trendyol/sync/orders",
  authenticate,
  requirePermission("stores.manage"),
  syncTrendyolOrdersController,
);

router.post(
  "/trendyol/sync-jobs/:jobId/retry",
  authenticate,
  requirePermission("stores.manage"),
  retryFailedTrendyolOrdersController,
);

router.post(
  "/trendyol/sync/products",
  authenticate,
  requirePermission("stores.manage"),
  syncTrendyolProductsController,
);

router.post(
  "/trendyol/products/publish",
  authenticate,
  requirePermission("stores.manage"),
  publishTrendyolProductController,
);

router.patch(
  "/trendyol/stores/:storeId/listings/:listingId/status",
  authenticate,
  requirePermission("stores.manage"),
  updateTrendyolListingStatusController,
);

router.get(
  "/trendyol/stores/:storeId/listings/:listingId/status-batch",
  authenticate,
  requirePermission("stores.manage"),
  checkTrendyolListingStatusBatchController,
);

router.get(
  "/stores/:storeId/stock-comparison",
  authenticate,
  requirePermission("stores.manage"),
  compareMarketplaceStockController,
);

router.get(
  "/stores/:storeId/price-comparison",
  authenticate,
  requirePermission("stores.manage"),
  compareMarketplacePricesController,
);

router.post(
  "/trendyol/stores/:storeId/stock-sync",
  authenticate,
  requirePermission("stores.manage"),
  syncTrendyolStockController,
);

router.post(
  "/trendyol/stores/:storeId/price-sync",
  authenticate,
  requirePermission("stores.manage"),
  syncTrendyolPricesController,
);

router.get(
  "/trendyol/sync-jobs/:jobId/stock-batch-status",
  authenticate,
  requirePermission("stores.manage"),
  checkTrendyolStockBatchController,
);

export default router;
