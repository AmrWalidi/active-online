import { Request, Response, NextFunction } from "express";
import { NotificationStatus } from "@prisma/client";

import { prisma } from "../../config/prisma";
import { updateNotificationStatusSchema } from "./notifications.schemas";

export async function getNotifications(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const notifications = await prisma.notification.findMany({
      where: {
        organizationId: req.user!.organizationId,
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
        createdAt: "desc",
      },
    });

    return res.status(200).json({
      success: true,
      count: notifications.length,
      data: notifications,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateNotificationStatus(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const validation = updateNotificationStatusSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification status",
        errors: validation.error.flatten(),
      });
    }

    const notificationId = req.params.id;
    if (typeof notificationId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID",
      });
    }
    const organizationId = req.user!.organizationId;
    const newStatus = validation.data.status as NotificationStatus;

    const notification = await prisma.notification.findFirst({
      where: {
        id: notificationId,
        organizationId,
      },
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    const allowedTransitions: Record<NotificationStatus, NotificationStatus[]> =
      {
        NEW: ["IN_PROGRESS", "RESOLVED"],
        IN_PROGRESS: ["RESOLVED"],
        RESOLVED: [],
      };

    if (!allowedTransitions[notification.status].includes(newStatus)) {
      return res.status(400).json({
        success: false,
        message: `Cannot change notification status from ${notification.status} to ${newStatus}`,
      });
    }

    const updatedNotification = await prisma.notification.update({
      where: {
        id: notification.id,
      },
      data: {
        status: newStatus,
        resolvedAt: newStatus === "RESOLVED" ? new Date() : null,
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

    await prisma.activityLog.create({
      data: {
        organizationId,
        userId: req.user!.id,
        action: "NOTIFICATION_STATUS_UPDATED",
        entityType: "Notification",
        entityId: notification.id,
        metadata: {
          previousStatus: notification.status,
          newStatus,
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: "Notification status updated successfully",
      data: updatedNotification,
    });
  } catch (error) {
    next(error);
  }
}
