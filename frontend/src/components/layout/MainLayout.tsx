import type { ReactNode } from "react";
import type { AuthUser } from "../../types/auth";
import Sidebar, { type PageKey } from "./Sidebar";
import Header from "./Header";

interface MainLayoutProps {
  user: AuthUser;
  onLogout: () => void;
  children: ReactNode;
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
}

export default function MainLayout({
  user,
  onLogout,
  children,
  activePage,
  onNavigate,
}: MainLayoutProps) {
  return (
    <div className="app-layout">
      <Sidebar
        activePage={activePage}
        onNavigate={onNavigate}
        permissions={user.permissions}
      />

      <div className="main-section">
        <Header user={user} onLogout={onLogout} />

        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}
