import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";
import { getStores, createStore, updateStore } from "./stores.controller";

const router = Router();

router.get("/", authenticate, requirePermission("stores.read"), getStores);

router.post("/", authenticate, requirePermission("stores.manage"), createStore);

router.patch(
  "/:id",
  authenticate,
  requirePermission("stores.manage"),
  updateStore,
);

export default router;
