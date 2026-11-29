import { useEffect, useState } from "react";
import {
  ShoppingCart,
  Wallet,
  TrendingUp,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";

import { apiRequest } from "../../services/api";
import type { ApiResponse } from "../../types/dashboard";
import type { DashboardSummary } from "../../types/dashboard";

import MainLayout from "../../components/layout/MainLayout";
import StatCard from "../../components/dashboard/StatCard";
import OrdersTable from "../../components/dashboard/OrdersTable";
import LowStockTable from "../../components/dashboard/LowStockTable";
import type { PageKey } from "../../components/layout/Sidebar";

import type { AuthUser } from "../../types/auth";

interface DashboardPageProps {
  user: AuthUser;
  onLogout: () => void;
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
}

export default function DashboardPage({
  user,
  onLogout,
  activePage,
  onNavigate,
}: DashboardPageProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadDashboard() {
    setLoading(true);
    setError("");

    try {
      const response =
        await apiRequest<ApiResponse<DashboardSummary>>("/dashboard/summary");

      setSummary(response.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load dashboard data",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    apiRequest<ApiResponse<DashboardSummary>>("/dashboard/summary")
      .then((response) => {
        if (!cancelled) {
          setSummary(response.data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load dashboard data",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const formatCurrency = (value: string) =>
    new Intl.NumberFormat("tr-TR", {
      style: "currency",
      currency: "TRY",
      maximumFractionDigits: 2,
    }).format(Number(value));

  return (
    <MainLayout
      user={user}
      onLogout={onLogout}
      activePage={activePage}
      onNavigate={onNavigate}
    >
      <div className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p>Monitor your business performance and operations.</p>
        </div>

        <button className="refresh-button" onClick={loadDashboard}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {loading && <p className="loading-message">Loading dashboard...</p>}

      {error && (
        <div className="error-message">
          {error}
          <button onClick={loadDashboard}>Try again</button>
        </div>
      )}

      {summary && !loading && (
        <>
          <section className="stats-grid">
            <StatCard
              title="Total Orders"
              value={summary.totalOrders.toLocaleString("tr-TR")}
              description="All registered orders"
              icon={ShoppingCart}
            />

            <StatCard
              title="Total Revenue"
              value={formatCurrency(summary.totalRevenue)}
              description="Non-cancelled and non-returned orders"
              icon={Wallet}
            />

            <StatCard
              title="Net Profit"
              value={formatCurrency(summary.totalProfit)}
              description={`Total costs: ${formatCurrency(summary.totalCosts)}`}
              icon={TrendingUp}
            />

            <StatCard
              title="Low Stock Items"
              value={summary.lowStockCount.toString()}
              description="Inventory at or below threshold"
              icon={AlertTriangle}
            />
          </section>

          <section className="dashboard-grid">
            <OrdersTable orders={summary.recentOrders} />

            <article className="dashboard-panel">
              <div className="panel-heading">
                <h2>Production Overview</h2>
                <span>Current workload</span>
              </div>

              <div className="production-stat">
                <span>Pending stages</span>
                <strong>{summary.production.pending}</strong>
              </div>

              <div className="production-stat">
                <span>In progress</span>
                <strong>{summary.production.inProgress}</strong>
              </div>

              <div className="production-stat">
                <span>Unread notifications</span>
                <strong>{summary.unreadNotifications}</strong>
              </div>
            </article>
          </section>

          <LowStockTable
            items={summary.lowStockItems}
            totalCount={summary.lowStockCount}
          />
        </>
      )}
    </MainLayout>
  );
}
