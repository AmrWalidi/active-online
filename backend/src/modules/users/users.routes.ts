import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { requirePermission } from "../../middleware/authorize";
import {
  getUsers,
  createUser,
  updateUserStatus,
  updateUser,
  getUserOptions,
} from "./users.controller";

const router = Router();

// List employees.
router.get("/", authenticate, requirePermission("employees.read"), getUsers);

// Create an employee.
router.post(
  "/",
  authenticate,
  requirePermission("employees.manage"),
  createUser,
);

router.patch(
  "/:id/status",
  authenticate,
  requirePermission("employees.manage"),
  updateUserStatus,
);

router.patch(
  "/:id",
  authenticate,
  requirePermission("employees.manage"),
  updateUser,
);

router.get(
  "/options",
  authenticate,
  requirePermission("employees.read"),
  getUserOptions,
);

export default router;
