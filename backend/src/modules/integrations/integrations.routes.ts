import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";
import {
  receiveTrendyolOrder,
  syncTrendyolOrdersController,
  retryFailedTrendyolOrdersController,
  syncTrendyolProductsController,
} from "../integrations/controllers/trendyol-integration.controller";
import { getIntegrationHealth } from "./integrations-health.controller";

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
  "/sync-jobs/:jobId/retry",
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

export default router;
