import { Request, Response, NextFunction } from "express";
import { Prisma, ProductionStageType, StageStatus } from "@prisma/client";

import { prisma } from "../../config/prisma";
import { updateStageSchema, assignStageSchema } from "./production.schemas";

// The correct production sequence.
const stageSequence: ProductionStageType[] = [
  ProductionStageType.RECEIVED,
  ProductionStageType.INVENTORY_VERIFICATION,
  ProductionStageType.PRODUCTION,
  ProductionStageType.PRINTING_PREPARATION,
  ProductionStageType.QUALITY_CONTROL,
  ProductionStageType.PACKAGING,
  ProductionStageType.SHIPPING,
  ProductionStageType.DELIVERED,
];

const allowedStageTransitions: Record<StageStatus, StageStatus[]> = {
  PENDING: ["IN_PROGRESS", "BLOCKED"],
  IN_PROGRESS: ["COMPLETED", "BLOCKED"],
  BLOCKED: ["IN_PROGRESS"],
  COMPLETED: [],
};

function getRouteParam(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

// GET /api/orders/:id/stages
export async function getOrderStages(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { organizationId } = req.user!;
    const orderId = getRouteParam(req.params.id);

    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
      });
    }

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        organizationId,
      },
      select: {
        id: true,
      },
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    const rolePermissions = await prisma.rolePermission.findMany({
      where: {
        roleId: req.user!.roleId,
        role: {
          organizationId,
        },
        permission: {
          key: {
            in: ["production.read", "employees.read"],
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

    const permissionKeys = rolePermissions.map((item) => item.permission.key);

    const hasFullProductionAccess =
      permissionKeys.includes("production.read") &&
      permissionKeys.includes("employees.read");

    const stages = await prisma.orderStage.findMany({
      where: {
        orderId,
        ...(!hasFullProductionAccess ? { assignedToId: req.user!.id } : {}),
      },
      include: {
        assignedTo: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: "asc",
      },
    });

    return res.status(200).json({
      success: true,
      data: stages,
    });
  } catch (error) {
    next(error);
  }
}

// PATCH /api/orders/:id/stages/:stageId
export async function updateProductionStage(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { organizationId, id: userId } = req.user!;

    const orderId = getRouteParam(req.params.id);
    const stageId = getRouteParam(req.params.stageId);

    if (!orderId || !stageId) {
      return res.status(400).json({
        success: false,
        message: "Invalid order or stage ID",
      });
    }

    const validation = updateStageSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid stage update",
        errors: validation.error.flatten(),
      });
    }

    const { status, dueAt } = validation.data;
    const newStatus = status as StageStatus;

    const updatedStage = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: {
          id: orderId,
          organizationId,
        },
        select: {
          id: true,
        },
      });

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      const stage = await tx.orderStage.findFirst({
        where: {
          id: stageId,
          orderId,
        },
      });

      if (!stage) {
        throw new Error("STAGE_NOT_FOUND");
      }

      // Validate transitions only when the status actually changes.
      // This also allows updating a deadline without changing the status.
      if (
        stage.status !== newStatus &&
        !allowedStageTransitions[stage.status].includes(newStatus)
      ) {
        throw new Error(
          `INVALID_STAGE_TRANSITION:${stage.status}:${newStatus}`,
        );
      }

      // A stage cannot start, resume, or complete before its predecessor.
      if (
        stage.status !== newStatus &&
        (newStatus === StageStatus.IN_PROGRESS ||
          newStatus === StageStatus.COMPLETED)
      ) {
        const currentIndex = stageSequence.indexOf(stage.stage);

        if (currentIndex === -1) {
          throw new Error("INVALID_STAGE_SEQUENCE");
        }

        if (currentIndex > 0) {
          const previousStageType = stageSequence[currentIndex - 1];

          const previousStage = await tx.orderStage.findUnique({
            where: {
              orderId_stage: {
                orderId,
                stage: previousStageType,
              },
            },
          });

          if (
            !previousStage ||
            previousStage.status !== StageStatus.COMPLETED
          ) {
            throw new Error("PREVIOUS_STAGE_NOT_COMPLETED");
          }
        }
      }

      const updateData: Prisma.OrderStageUpdateManyMutationInput = {
        status: newStatus,
      };

      if (
        newStatus === StageStatus.IN_PROGRESS &&
        stage.status !== StageStatus.IN_PROGRESS
      ) {
        updateData.startedAt = new Date();
      }

      if (
        newStatus === StageStatus.COMPLETED &&
        stage.status !== StageStatus.COMPLETED
      ) {
        updateData.completedAt = new Date();
      }
      if (dueAt !== undefined) {
        updateData.dueAt = dueAt ? new Date(dueAt) : null;
      }

      const updateResult = await tx.orderStage.updateMany({
        where: {
          id: stage.id,
          orderId,
          status: stage.status,
        },
        data: updateData,
      });

      if (updateResult.count !== 1) {
        throw new Error("STAGE_UPDATE_CONFLICT");
      }

      await tx.activityLog.create({
        data: {
          action: "PRODUCTION_STAGE_UPDATED",
          entityType: "OrderStage",
          entityId: stage.id,
          metadata: {
            orderId,
            stage: stage.stage,
            previousStatus: stage.status,
            newStatus,
          },
          user: {
            connect: { id: userId },
          },
          organization: {
            connect: { id: organizationId },
          },
        },
      });

      return tx.orderStage.findUnique({
        where: {
          id: stage.id,
        },
        include: {
          assignedTo: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });
    });

    return res.status(200).json({
      success: true,
      message: "Production stage updated successfully",
      data: updatedStage,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ORDER_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      if (error.message === "STAGE_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Production stage not found",
        });
      }

      if (error.message.startsWith("INVALID_STAGE_TRANSITION:")) {
        const [, current, requested] = error.message.split(":");

        return res.status(409).json({
          success: false,
          message: `Cannot change stage from ${current} to ${requested}`,
        });
      }

      if (error.message === "INVALID_STAGE_SEQUENCE") {
        return res.status(500).json({
          success: false,
          message: "Invalid production stage configuration",
        });
      }

      if (error.message === "PREVIOUS_STAGE_NOT_COMPLETED") {
        return res.status(409).json({
          success: false,
          message: "Complete the previous production stage first",
        });
      }

      if (error.message === "STAGE_UPDATE_CONFLICT") {
        return res.status(409).json({
          success: false,
          message: "Stage was modified by another request. Please retry.",
        });
      }
    }

    next(error);
  }
}

// PATCH /api/orders/:id/stages/:stageId/assign
export async function assignProductionStage(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { organizationId, id: userId } = req.user!;

    const orderId = getRouteParam(req.params.id);
    const stageId = getRouteParam(req.params.stageId);

    if (!orderId || !stageId) {
      return res.status(400).json({
        success: false,
        message: "Invalid order or stage ID",
      });
    }

    const validation = assignStageSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee assignment",
        errors: validation.error.flatten(),
      });
    }

    const { assignedToId } = validation.data;

    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: {
          id: orderId,
          organizationId,
        },
        select: {
          id: true,
        },
      });

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      const stage = await tx.orderStage.findFirst({
        where: {
          id: stageId,
          orderId,
        },
      });

      if (!stage) {
        throw new Error("STAGE_NOT_FOUND");
      }

      if (assignedToId !== null) {
        const employee = await tx.user.findFirst({
          where: {
            id: assignedToId,
            organizationId,
            isActive: true,
          },
          select: {
            id: true,
          },
        });

        if (!employee) {
          throw new Error("EMPLOYEE_NOT_FOUND");
        }
      }

      const updated = await tx.orderStage.update({
        where: {
          id: stage.id,
        },
        data: {
          assignedToId,
        },
        include: {
          assignedTo: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      await tx.activityLog.create({
        data: {
          action: "PRODUCTION_STAGE_ASSIGNED",
          entityType: "OrderStage",
          entityId: stage.id,
          metadata: {
            orderId,
            stage: stage.stage,
            assignedToId,
          },
          user: {
            connect: { id: userId },
          },
          organization: {
            connect: { id: organizationId },
          },
        },
      });

      return updated;
    });

    return res.status(200).json({
      success: true,
      message: "Production stage assignment updated successfully",
      data: result,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ORDER_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      if (error.message === "STAGE_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Production stage not found",
        });
      }

      if (error.message === "EMPLOYEE_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Active employee not found in this organization",
        });
      }
    }

    next(error);
  }
}

export async function getMyProductionOrders(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { organizationId, id: userId } = req.user!;

    const orders = await prisma.order.findMany({
      where: {
        organizationId,
        stages: {
          some: {
            assignedToId: userId,
          },
        },
      },
      include: {
        store: {
          select: {
            id: true,
            name: true,
            platform: true,
          },
        },
        items: {
          include: {
            variant: {
              include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
          },
        },
        stages: {
          where: {
            assignedToId: userId,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return res.status(200).json({
      success: true,
      count: orders.length,
      data: orders,
    });
  } catch (error) {
    next(error);
  }
}
