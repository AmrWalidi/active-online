import type { ReactNode } from "react";
import type { AuthUser } from "../../types/auth";
import Sidebar from "./Sidebar";
import Header from "./Header";

interface MainLayoutProps {
  user: AuthUser;
  onLogout: () => void;
  children: ReactNode;
}

export default function MainLayout({
  user,
  onLogout,
  children,
}: MainLayoutProps) {
  return (
    <div className="app-layout">
      <Sidebar />

      <div className="main-section">
        <Header user={user} onLogout={onLogout} />

        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}
