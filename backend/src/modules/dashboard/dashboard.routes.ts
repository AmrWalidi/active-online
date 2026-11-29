import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";
import { getDashboardSummary } from "./dashboard.controller";

const router = Router();

router.use(authenticate);

router.get(
  "/summary",
  requirePermission("dashboard.read"),
  getDashboardSummary,
);

export default router;
