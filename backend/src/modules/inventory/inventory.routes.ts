import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";
import {
  receiveStock,
  reserveStock,
  releaseStock,
  shipStock,
  getInventory,
} from "./inventory.controller";

const router = Router();

router.use(authenticate);

router.get("/", requirePermission("inventory.read"), getInventory);

router.post("/inbound", requirePermission("inventory.update"), receiveStock);

router.post("/reserve", requirePermission("inventory.update"), reserveStock);

router.post("/release", requirePermission("inventory.update"), releaseStock);

router.post("/ship", requirePermission("inventory.update"), shipStock);

export default router;
