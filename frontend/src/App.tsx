import { useState } from "react";

import LoginPage from "./pages/LoginPage/LoginPage";
import DashboardPage from "./pages/Dashboard/DashboardPage";
import OrdersPage from "./pages/Orders/OrdersPage";
import ProductsPage from "./pages/Products/ProductsPage";
import IntegrationsPage from "./pages/integrations/IntegrationPage";
import EmployeesPage from "./pages/Employees/EmployeesPage";
import NotificationsPage from "./pages/Notifications/NotificationsPage";
import StoresPage from "./pages/Stores/StoresPage";
import InventoryPage from "./pages/Inventory/InventoryPage";
import ProductionPage from "./pages/production/ProductionPage";
import FinancePage from "./pages/Finance/FinancePage";

import type { AuthUser, LoginResponse } from "./types/auth";
import type { PageKey } from "./components/layout/Sidebar";

import "./App.css";

function App() {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const savedUser = localStorage.getItem("user");
    const token = localStorage.getItem("token");

    if (!savedUser || !token) return null;

    try {
      return JSON.parse(savedUser) as AuthUser;
    } catch {
      localStorage.removeItem("user");
      localStorage.removeItem("token");
      return null;
    }
  });

  const [activePage, setActivePage] = useState<PageKey>("dashboard");

  function handleLogin(data: LoginResponse) {
    setUser(data.user);
    setActivePage("dashboard");
  }

  function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    setActivePage("dashboard");
  }

  if (!user) {
    return <LoginPage onLogin={handleLogin} />;
  }

  if (activePage === "orders") {
    return (
      <OrdersPage
        user={user}
        onLogout={handleLogout}
        activePage={activePage}
        onNavigate={setActivePage}
      />
    );
  }

  if (activePage === "products") {
    return (
      <ProductsPage
        user={user}
        onLogout={handleLogout}
        activePage={activePage}
        onNavigate={setActivePage}
      />
    );
  }

  if (activePage === "integrations") {
    return (
      <IntegrationsPage
        user={user}
        onLogout={handleLogout}
        activePage={activePage}
        onNavigate={setActivePage}
      />
    );
  }

  if (activePage === "inventory") {
    return (
      <InventoryPage
        user={user}
        onLogout={handleLogout}
        activePage={activePage}
        onNavigate={setActivePage}
      />
    );
  }

  if (activePage === "stores") {
    return (
      <StoresPage
        user={user}
        onLogout={handleLogout}
        activePage={activePage}
        onNavigate={setActivePage}
      />
    );
  }

  if (activePage === "production") {
    return (
      <ProductionPage
        user={user}
        onLogout={handleLogout}
        activePage={activePage}
        onNavigate={setActivePage}
      />
    );
  }

  if (activePage === "employees") {
    return (
      <EmployeesPage
        user={user}
        onLogout={handleLogout}
        activePage={activePage}
        onNavigate={setActivePage}
      />
    );
  }
  if (activePage === "finance") {
    return (
      <FinancePage
        user={user}
        onLogout={handleLogout}
        activePage={activePage}
        onNavigate={setActivePage}
      />
    );
  }

  if (activePage === "notifications") {
    return (
      <NotificationsPage
        user={user}
        onLogout={handleLogout}
        activePage={activePage}
        onNavigate={setActivePage}
      />
    );
  }

  return (
    <DashboardPage
      user={user}
      onLogout={handleLogout}
      activePage={activePage}
      onNavigate={setActivePage}
    />
  );
}

export default App;
