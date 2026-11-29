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

const navigation = [
  { label: "Dashboard", icon: LayoutDashboard, active: true },
  { label: "Orders", icon: ShoppingCart },
  { label: "Inventory", icon: Package },
  { label: "Stores", icon: Store },
  { label: "Production", icon: Factory },
  { label: "Employees", icon: Users },
  { label: "Finance", icon: Wallet },
  { label: "Notifications", icon: Bell },
];

export default function Sidebar() {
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

          return (
            <div
              key={item.label}
              className={`nav-item ${item.active ? "active" : ""}`}
            >
              <Icon size={19} />
              <span>{item.label}</span>
            </div>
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
