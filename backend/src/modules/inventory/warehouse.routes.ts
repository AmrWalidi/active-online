import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";
import { createWarehouse, getWarehouses } from "./warehouse.controller";

const router = Router();

router.use(authenticate);

router.get("/", requirePermission("inventory.read"), getWarehouses);

router.post("/", requirePermission("inventory.update"), createWarehouse);

export default router;
