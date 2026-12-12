import { useEffect, useState } from "react";
import { getMyProductionOrders } from "../../services/productionServices";
import { getNotifications } from "../../services/notificationServices";

import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Tags,
  Store,
  Factory,
  Users,
  Wallet,
  Bell,
  Settings,
} from "lucide-react";

export type PageKey =
  | "dashboard"
  | "orders"
  | "products"
  | "integrations"
  | "stores"
  | "employees"
  | "notifications"
  | "inventory"
  | "production"
  | "finance";

interface SidebarProps {
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
  permissions: string[];
}

const navigation = [
  {
    label: "Dashboard",
    page: "dashboard" as const,
    icon: LayoutDashboard,
    permission: "dashboard.read",
  },
  {
    label: "Orders",
    page: "orders" as const,
    icon: ShoppingCart,
    permission: "orders.read",
  },
  {
    label: "Products",
    page: "products" as const,
    icon: Tags,
    permission: "inventory.read",
  },
  {
    label: "Integrations",
    page: "integrations" as const,
    icon: Store,
    permission: "stores.read",
  },
  {
    label: "Inventory",
    page: "inventory" as const,
    icon: Package,
    permission: "inventory.read",
  },
  {
    label: "Stores",
    page: "stores" as const,
    icon: Store,
    permission: "stores.read",
  },
  {
    label: "Production",
    page: "production" as const,
    icon: Factory,
    permission: "production.read",
  },
  {
    label: "Employees",
    page: "employees" as const,
    icon: Users,
    permission: "employees.read",
  },
  {
    label: "Finance",
    page: "finance" as const,
    icon: Wallet,
    permission: "finance.read",
  },
  {
    label: "Notifications",
    page: "notifications" as const,
    icon: Bell,
    permission: "notifications.read",
  },
];

export default function Sidebar({
  activePage,
  onNavigate,
  permissions,
}: SidebarProps) {
  const [hasAssignedWork, setHasAssignedWork] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const hasFullProductionAccess =
    permissions.includes("production.read") &&
    permissions.includes("employees.read");

  useEffect(() => {
    if (hasFullProductionAccess) {
      setHasAssignedWork(false);
      return;
    }

    let cancelled = false;

    async function checkAssignedWork() {
      try {
        const response = await getMyProductionOrders();

        console.log("My production work:", response);
        console.log("Assigned orders count:", response.data.length);

        if (!cancelled) {
          setHasAssignedWork(response.data.length > 0);
        }
      } catch (error) {
        console.error("Failed to load assigned production work:", error);

        if (!cancelled) {
          setHasAssignedWork(false);
        }
      }
    }

    checkAssignedWork();

    return () => {
      cancelled = true;
    };
  }, [hasFullProductionAccess]);

  const visibleNavigation = navigation.filter((item) => {
    if (item.page === "production") {
      return hasFullProductionAccess || hasAssignedWork;
    }

    return permissions.includes(item.permission);
  });

  useEffect(() => {
    let cancelled = false;

    async function loadUnreadCount() {
      try {
        const response = await getNotifications();

        if (!cancelled) {
          setUnreadCount(
            response.data.filter(
              (notification) => notification.status === "NEW",
            ).length,
          );
        }
      } catch (error) {
        console.error("Failed to load unread notification count:", error);
      }
    }

    loadUnreadCount();

    window.addEventListener("notifications-updated", loadUnreadCount);

    const intervalId = window.setInterval(loadUnreadCount, 30_000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener("notifications-updated", loadUnreadCount);
    };
  }, []);

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-symbol">AO</div>
        <div>
          <h2>Active Online</h2>
          <span>Management System</span>
        </div>
      </div>

      <div className="sidebar-section-label">WORKSPACE</div>

      <nav className="sidebar-nav">
        {visibleNavigation.map((item) => {
          const Icon = item.icon;
          const isActive = "page" in item && item.page === activePage;

          return (
            <button
              key={item.label}
              type="button"
              className={`nav-item ${isActive ? "active" : ""}`}
              onClick={() => {
                if (item.page) {
                  onNavigate(item.page);
                }
              }}
              disabled={!("page" in item)}
            >
              <Icon size={19} />
              <span>{item.label}</span>

              {item.page === "notifications" && unreadCount > 0 && (
                <span className="notification-badge">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-bottom">
        <Settings size={19} />
        <span>Settings</span>
      </div>
    </aside>
  );
}
