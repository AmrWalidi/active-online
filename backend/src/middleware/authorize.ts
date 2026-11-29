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
