import { Bell, LogOut } from "lucide-react";
import type { AuthUser } from "../../types/auth";

interface HeaderProps {
  user: AuthUser;
  onLogout: () => void;
}

export default function Header({ user, onLogout }: HeaderProps) {
  return (
    <header className="dashboard-header">
      <div>
        <h2>Overview</h2>
        <p>Welcome back, {user.name}</p>
      </div>

      <div className="header-actions">
        <button className="icon-button" title="Notifications">
          <Bell size={19} />
        </button>

        <div className="header-user">
          <div className="user-avatar">{user.name.charAt(0).toUpperCase()}</div>

          <div className="user-info">
            <strong>{user.name}</strong>
            <span>{user.role.replaceAll("_", " ")}</span>
          </div>
        </div>

        <button className="icon-button" title="Logout" onClick={onLogout}>
          <LogOut size={19} />
        </button>
      </div>
    </header>
  );
}
