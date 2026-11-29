import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";
import { getStores } from "./stores.controller";

const router = Router();

router.get("/", authenticate, requirePermission("stores.read"), getStores);

export default router;
