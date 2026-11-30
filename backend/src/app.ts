import express from "express";
import cors from "cors";
import helmet from "helmet";

import authRoutes from "./modules/auth/auth.routes";
import { authenticate } from "./middleware/authenticate";
import { requirePermission } from "./middleware/authorize";
import productRoutes from "./modules/products/products.routes";
import warehouseRoutes from "./modules/inventory/warehouse.routes";
import inventoryRoutes from "./modules/inventory/inventory.routes";
import orderRoutes from "./modules/orders/orders.routes";
import dashboardRoutes from "./modules/dashboard/dashboard.routes";
import storesRoutes from "./modules/stores/stores.routes";
import integrationsRoutes from "./modules/integrations/integrations.routes";
import usersRoutes from "./modules/users/users.routes";
import notificationRoutes from "./modules/notifications/notifications.routes";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
  }),
);

app.use(express.json({ limit: "1mb" }));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    success: true,
    message: "Active Online API is running",
  });
});

// Authentication
app.use("/api/auth", authRoutes);

// Products
app.use("/api/products", productRoutes);

// Warehouses
app.use("/api/warehouses", warehouseRoutes);

// Inventory
app.use("/api/inventory", inventoryRoutes);

// Orders
app.use("/api/orders", orderRoutes);

//dashboard
app.use("/api/dashboard", dashboardRoutes);

// Stores
app.use("/api/stores", storesRoutes);

// Integrations
app.use("/api/integrations", integrationsRoutes);

// Users
app.use("/api/users", usersRoutes);

// Notifications
app.use("/api/notifications", notificationRoutes);

// Temporary RBAC verification endpoints
app.get(
  "/api/access/finance",
  authenticate,
  requirePermission("finance.read"),
  (_req, res) => {
    res.json({
      success: true,
      message: "Finance access granted",
    });
  },
);

app.get(
  "/api/access/inventory",
  authenticate,
  requirePermission("inventory.update"),
  (_req, res) => {
    res.json({
      success: true,
      message: "Inventory management access granted",
    });
  },
);

// Central error handler
app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error("API Error:", error);

    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  },
);

export default app;
