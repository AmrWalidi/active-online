import { prisma } from "../../config/prisma";
import { NotificationType, StageStatus } from "@prisma/client";

export async function detectOverdueProductionStages() {
  const now = new Date();

  const overdueStages = await prisma.orderStage.findMany({
    where: {
      dueAt: {
        lt: now,
      },
      status: {
        not: StageStatus.COMPLETED,
      },
      order: {
        status: {
          notIn: ["CANCELLED", "DELIVERED", "RETURNED"],
        },
      },
    },
    include: {
      assignedTo: {
        select: {
          id: true,
          name: true,
        },
      },
      order: {
        select: {
          id: true,
          organizationId: true,
          orderNumber: true,
        },
      },
    },
  });

  let createdCount = 0;

  for (const stage of overdueStages) {
    const existingNotification = await prisma.notification.findFirst({
      where: {
        organizationId: stage.order.organizationId,
        assignedToId: stage.assignedToId,
        type: NotificationType.TASK_DELAY,
        status: {
          not: "RESOLVED",
        },
        message: {
          contains: stage.id,
        },
      },
      select: {
        id: true,
      },
    });

    if (existingNotification) {
      continue;
    }

    await prisma.notification.create({
      data: {
        organizationId: stage.order.organizationId,
        assignedToId: stage.assignedToId,
        type: NotificationType.TASK_DELAY,
        title: "Production stage overdue",
        message: `Production stage ${stage.stage} for order ${stage.order.orderNumber} is overdue. Stage reference: ${stage.id}`,
      },
    });

    createdCount++;
  }

  return {
    checkedCount: overdueStages.length,
    createdCount,
  };
}
