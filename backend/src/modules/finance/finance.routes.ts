import { Router } from "express";
import {
  addOrderCost,
  updateOrderCost,
  getOrderFinance,
  deleteOrderCost,
} from "./finance.controller";

import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";

const router = Router();

router.use(authenticate);

// Add an order cost
router.post(
  "/orders/:id/costs",
  requirePermission("finance.update"),
  addOrderCost,
);

// Update an order cost
router.patch(
  "/orders/:id/costs/:costId",
  requirePermission("finance.update"),
  updateOrderCost,
);

// Get order financial details
router.get(
  "/orders/:id/finance",
  requirePermission("finance.read"),
  getOrderFinance,
);

// Delete an order cost
router.delete(
  "/orders/:id/costs/:costId",
  requirePermission("finance.update"),
  deleteOrderCost,
);

export default router;
