import { apiRequest } from "./api";

import type {
  Notification,
  NotificationsResponse,
  NotificationStatus,
} from "../types/notification";

export async function getNotifications(): Promise<NotificationsResponse> {
  return apiRequest("/notifications");
}

export async function updateNotificationStatus(
  id: string,
  status: NotificationStatus,
): Promise<{ success: boolean; data: Notification }> {
  return apiRequest(`/notifications/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}
