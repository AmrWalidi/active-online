import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";
import {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct,
  blockProduct,
  unblockProduct,
  bulkBlockProducts,
  bulkUnblockProducts,
} from "./products.controller";

const router = Router();

router.use(authenticate);

router.get("/", requirePermission("inventory.read"), getProducts);

router.patch(
  "/bulk/block",
  requirePermission("inventory.update"),
  bulkBlockProducts,
);

router.patch(
  "/bulk/unblock",
  requirePermission("inventory.update"),
  bulkUnblockProducts,
);

router.patch("/:id", requirePermission("inventory.update"), updateProduct);

router.get("/:id", requirePermission("inventory.read"), getProductById);

router.post("/", requirePermission("inventory.update"), createProduct);

router.delete("/:id", requirePermission("inventory.update"), deleteProduct);

router.patch("/:id/block", requirePermission("inventory.update"), blockProduct);

router.patch(
  "/:id/unblock",
  requirePermission("inventory.update"),
  unblockProduct,
);

export default router;
