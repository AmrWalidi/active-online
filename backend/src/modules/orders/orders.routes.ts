import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";
import {
  createOrder,
  getOrders,
  getOrderById,
  updateOrderStatus,
  cancelOrder,
} from "./orders.controller";

import {
  getOrderStages,
  updateProductionStage,
  assignProductionStage,
} from "../production/production.controller";

import {
  addOrderCost,
  getOrderFinance,
  deleteOrderCost,
} from "../finance/finance.controller";

const router = Router();

router.use(authenticate);

router.get("/", requirePermission("orders.read"), getOrders);

router.get("/:id", requirePermission("orders.read"), getOrderById);

router.post("/", requirePermission("orders.create"), createOrder);

router.patch(
  "/:id/status",
  requirePermission("orders.update"),
  updateOrderStatus,
);

router.post("/:id/cancel", requirePermission("orders.update"), cancelOrder);

router.get("/:id/stages", requirePermission("production.read"), getOrderStages);

router.patch(
  "/:id/stages/:stageId",
  requirePermission("production.update"),
  updateProductionStage,
);

router.patch(
  "/:id/stages/:stageId/assign",
  requirePermission("production.update"),
  assignProductionStage,
);

router.post("/:id/costs", requirePermission("finance.update"), addOrderCost);

router.get("/:id/finance", requirePermission("finance.read"), getOrderFinance);

router.delete(
  "/:id/costs/:costId",
  requirePermission("finance.update"),
  deleteOrderCost,
);

export default router;
