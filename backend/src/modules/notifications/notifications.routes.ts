import { Router } from "express";

import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";

import {
  getNotifications,
  updateNotificationStatus,
} from "./notifications.controller";

const router = Router();

router.get(
  "/",
  authenticate,
  requirePermission("notifications.read"),
  getNotifications,
);

router.patch(
  "/:id/status",
  authenticate,
  requirePermission("notifications.update"),
  updateNotificationStatus,
);

export default router;
