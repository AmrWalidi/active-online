export type NotificationType =
  | "ORDER_DELAY"
  | "LOW_STOCK"
  | "NEGATIVE_PROFIT"
  | "TASK_DELAY"
  | "SYNC_FAILURE"
  | "TARGET_FAILURE"
  | "OPERATIONAL_ERROR";

export type NotificationStatus = "NEW" | "IN_PROGRESS" | "RESOLVED";

export interface NotificationAssignee {
  id: string;
  name: string;
  email: string;
}

export interface Notification {
  id: string;
  type: NotificationType;
  status: NotificationStatus;
  title: string;
  message: string;
  createdAt: string;
  resolvedAt: string | null;
  assignedTo: NotificationAssignee | null;
}

export interface NotificationsResponse {
  success: boolean;
  count: number;
  data: Notification[];
}
