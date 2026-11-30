import {
  LayoutDashboard,
  ShoppingCart,
  Package,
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
  | "integrations"
  | "stores"
  | "inventory"
  | "employees"
  | "notifications";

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
  const visibleNavigation = navigation.filter((item) =>
    permissions.includes(item.permission),
  );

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
