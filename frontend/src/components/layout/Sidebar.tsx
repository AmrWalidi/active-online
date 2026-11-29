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

export type PageKey = "dashboard" | "orders" | "integrations" | "employees";

interface SidebarProps {
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
}

const navigation = [
  { label: "Dashboard", page: "dashboard" as const, icon: LayoutDashboard },
  { label: "Orders", page: "orders" as const, icon: ShoppingCart },
  {
    label: "Integrations",
    page: "integrations" as const,
    icon: Store,
  },
  { label: "Inventory", icon: Package },
  { label: "Stores", icon: Store },
  { label: "Production", icon: Factory },
  { label: "Employees", page: "employees" as const, icon: Users },

  { label: "Finance", icon: Wallet },
  { label: "Notifications", icon: Bell },
];

export default function Sidebar({ activePage, onNavigate }: SidebarProps) {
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
        {navigation.map((item) => {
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
