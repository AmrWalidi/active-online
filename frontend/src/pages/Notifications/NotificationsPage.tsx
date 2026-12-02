import { useEffect, useState } from "react";
import { Bell, RefreshCw } from "lucide-react";

import type { AuthUser } from "../../types/auth";
import type { PageKey } from "../../components/layout/Sidebar";
import type {
  Notification,
  NotificationStatus,
} from "../../types/notification";

import {
  getNotifications,
  updateNotificationStatus,
} from "../../services/notificationServices";

import MainLayout from "../../components/layout/MainLayout";

import "./NotificationsPage.css";

interface NotificationsPageProps {
  user: AuthUser;
  onLogout: () => void;
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
}

export default function NotificationsPage({
  user,
  onLogout,
  activePage,
  onNavigate,
}: NotificationsPageProps) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  async function loadNotifications() {
    try {
      setLoading(true);
      setError("");

      const response = await getNotifications();
      setNotifications(response.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load notifications",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications();
  }, []);

  async function handleStatusChange(
    notification: Notification,
    status: NotificationStatus,
  ) {
    try {
      setUpdatingId(notification.id);
      setError("");

      const response = await updateNotificationStatus(notification.id, status);

      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id ? response.data : item,
        ),
      );
      window.dispatchEvent(new Event("notifications-updated"));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update notification",
      );
    } finally {
      setUpdatingId(null);
    }
  }

  const newCount = notifications.filter((item) => item.status === "NEW").length;

  const inProgressCount = notifications.filter(
    (item) => item.status === "IN_PROGRESS",
  ).length;

  const resolvedCount = notifications.filter(
    (item) => item.status === "RESOLVED",
  ).length;

  return (
    <MainLayout
      user={user}
      onLogout={onLogout}
      activePage={activePage}
      onNavigate={onNavigate}
    >
      <div className="notifications-page">
        <div className="notifications-header">
          <div>
            <h1>Notifications</h1>
            <p>Monitor and manage operational alerts.</p>
          </div>

          <button
            className="notification-refresh-button"
            onClick={loadNotifications}
            disabled={loading}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {error && <div className="notification-error">{error}</div>}

        <div className="notification-stats">
          <div className="notification-stat">
            <Bell size={20} />
            <div>
              <span>New</span>
              <strong>{newCount}</strong>
            </div>
          </div>

          <div className="notification-stat">
            <Bell size={20} />
            <div>
              <span>In Progress</span>
              <strong>{inProgressCount}</strong>
            </div>
          </div>

          <div className="notification-stat">
            <Bell size={20} />
            <div>
              <span>Resolved</span>
              <strong>{resolvedCount}</strong>
            </div>
          </div>
        </div>

        <div className="notifications-list">
          {loading ? (
            <p>Loading notifications...</p>
          ) : notifications.length === 0 ? (
            <p>No notifications found.</p>
          ) : (
            notifications.map((notification) => (
              <div className="notification-card" key={notification.id}>
                <div className="notification-card-header">
                  <div>
                    <h3>{notification.title}</h3>
                    <span className="notification-type">
                      {notification.type.replaceAll("_", " ")}
                    </span>
                  </div>

                  <span
                    className={`notification-status ${notification.status.toLowerCase()}`}
                  >
                    {notification.status.replaceAll("_", " ")}
                  </span>
                </div>

                <p>{notification.message}</p>

                <div className="notification-card-footer">
                  <span>
                    {new Date(notification.createdAt).toLocaleString()}
                  </span>

                  {notification.assignedTo && (
                    <span>Assigned to: {notification.assignedTo.name}</span>
                  )}

                  {notification.status === "NEW" && (
                    <button
                      disabled={updatingId === notification.id}
                      onClick={() =>
                        handleStatusChange(notification, "IN_PROGRESS")
                      }
                    >
                      Start Working
                    </button>
                  )}

                  {notification.status === "IN_PROGRESS" && (
                    <button
                      disabled={updatingId === notification.id}
                      onClick={() =>
                        handleStatusChange(notification, "RESOLVED")
                      }
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </MainLayout>
  );
}
