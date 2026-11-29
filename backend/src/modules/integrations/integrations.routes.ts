import { Router } from "express";
import { receiveTrendyolOrder } from "./integrations.controller";

const router = Router();

router.post("/trendyol/webhook", receiveTrendyolOrder);

export default router;
