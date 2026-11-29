import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";
import { receiveTrendyolOrder } from "./integrations.controller";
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

export default router;
