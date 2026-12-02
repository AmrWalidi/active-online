import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";
import { getAuditLogs } from "./audit.controller";

const router = Router();

router.get("/", authenticate, requirePermission("audit.read"), getAuditLogs);

export default router;
