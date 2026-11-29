import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";
import {
  createProduct,
  getProducts,
  getProductById,
} from "./products.controller";

const router = Router();

router.use(authenticate);

router.get("/", requirePermission("inventory.read"), getProducts);

router.get("/:id", requirePermission("inventory.read"), getProductById);

router.post("/", requirePermission("inventory.update"), createProduct);

export default router;
