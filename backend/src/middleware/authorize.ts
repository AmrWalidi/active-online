import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";

export function requirePermission(permission: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    try {
      const access = await prisma.rolePermission.findFirst({
        where: {
          roleId: req.user.roleId,
          role: {
            organizationId: req.user.organizationId,
          },
          permission: {
            key: permission,
          },
        },
      });

      if (!access) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to perform this action",
          requiredPermission: permission,
        });
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

async function hasProductionManagementAccess(
  roleId: string,
  organizationId: string,
  permission: "production.read" | "production.update",
) {
  const permissions = await prisma.rolePermission.findMany({
    where: {
      roleId,
      role: {
        organizationId,
      },
      permission: {
        key: {
          in: [permission, "employees.read"],
        },
      },
    },
    select: {
      permission: {
        select: {
          key: true,
        },
      },
    },
  });

  const keys = permissions.map((item) => item.permission.key);

  return keys.includes(permission) && keys.includes("employees.read");
}

export function requireProductionOrderAccess() {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    try {
      const hasManagementAccess = await hasProductionManagementAccess(
        req.user.roleId,
        req.user.organizationId,
        "production.read",
      );

      if (hasManagementAccess) {
        return next();
      }

      const orderId = Array.isArray(req.params.id)
        ? req.params.id[0]
        : req.params.id;

      if (!orderId) {
        return res.status(400).json({
          success: false,
          message: "Invalid production order ID",
        });
      }

      const assignedStage = await prisma.orderStage.findFirst({
        where: {
          orderId,
          assignedToId: req.user.id,
          order: {
            organizationId: req.user.organizationId,
          },
        },
        select: {
          id: true,
        },
      });

      if (!assignedStage) {
        return res.status(403).json({
          success: false,
          message: "You do not have access to this production order",
        });
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireProductionStageAccess() {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    try {
      const hasManagementAccess = await hasProductionManagementAccess(
        req.user.roleId,
        req.user.organizationId,
        "production.update",
      );

      if (hasManagementAccess) {
        return next();
      }

      if (Object.prototype.hasOwnProperty.call(req.body ?? {}, "dueAt")) {
        return res.status(403).json({
          success: false,
          message: "Only production managers can modify stage deadlines",
        });
      }

      const orderId = Array.isArray(req.params.id)
        ? req.params.id[0]
        : req.params.id;
      const stageId = Array.isArray(req.params.stageId)
        ? req.params.stageId[0]
        : req.params.stageId;

      if (!orderId || !stageId) {
        return res.status(400).json({
          success: false,
          message: "Invalid production order or stage ID",
        });
      }

      const assignedStage = await prisma.orderStage.findFirst({
        where: {
          id: stageId,
          orderId,
          assignedToId: req.user.id,
          order: {
            organizationId: req.user.organizationId,
          },
        },
        select: {
          id: true,
        },
      });

      if (!assignedStage) {
        return res.status(403).json({
          success: false,
          message: "You can only update production stages assigned to you",
        });
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireProductionManagement() {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    try {
      const hasAccess = await hasProductionManagementAccess(
        req.user.roleId,
        req.user.organizationId,
        "production.update",
      );

      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          message: "Production management permission required",
        });
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
