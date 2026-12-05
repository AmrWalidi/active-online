import { useEffect, useState } from "react";
import {
  Wallet,
  TrendingUp,
  Receipt,
  ShoppingCart,
  RefreshCw,
} from "lucide-react";

import MainLayout from "../../components/layout/MainLayout";
import StatCard from "../../components/dashboard/StatCard";

import { getOrders } from "../../services/orderServices";
import type { AuthUser } from "../../types/auth";
import type { PageKey } from "../../components/layout/Sidebar";

import FinanceOrdersTable from "../../components/finance/FinanceOrdersTable";
import OrderCostManager from "../../components/finance/OrderCostManager";
import type { Order } from "../../types/order";

import "./FinancePage.css";

interface FinancePageProps {
  user: AuthUser;
  onLogout: () => void;
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
}

export default function FinancePage({
  user,
  onLogout,
  activePage,
  onNavigate,
}: FinancePageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadFinance() {
    setLoading(true);
    setError("");

    try {
      const firstResponse = await getOrders({ page: 1, limit: 100 });
      let allOrders = firstResponse.data;

      const totalPages = firstResponse.pagination?.totalPages ?? 1;

      if (totalPages > 1) {
        const remainingPages = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, index) =>
            getOrders({ page: index + 2, limit: 100 }),
          ),
        );

        allOrders = [
          ...allOrders,
          ...remainingPages.flatMap((response) => response.data),
        ];
      }

      setOrders(allOrders);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load finance data",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFinance();
  }, []);

  const currencyTotals = orders.reduce<
    Record<string, { revenue: number; costs: number; profit: number }>
  >((totals, order) => {
    const currency = order.currency || "TRY";

    if (!totals[currency]) {
      totals[currency] = { revenue: 0, costs: 0, profit: 0 };
    }

    const revenue = Number(order.totalAmount) || 0;
    const costs = (order.costs ?? []).reduce(
      (sum, cost) => sum + (Number(cost.amount) || 0),
      0,
    );

    totals[currency].revenue += revenue;
    totals[currency].costs += costs;
    totals[currency].profit += revenue - costs;

    return totals;
  }, {});

  const formatCurrency = (value: number, currency: string) =>
    new Intl.NumberFormat("tr-TR", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);

  return (
    <MainLayout
      user={user}
      onLogout={onLogout}
      activePage={activePage}
      onNavigate={onNavigate}
    >
      <div className="page-heading">
        <div>
          <h1>Finance</h1>
          <p>Monitor revenue, costs, profit, and order profitability.</p>
        </div>

        <button className="refresh-button" onClick={loadFinance}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {loading && <p className="loading-message">Loading finance data...</p>}

      {error && (
        <div className="error-message">
          {error}
          <button onClick={loadFinance}>Try again</button>
        </div>
      )}

      {!loading && !error && (
        <>
          <section className="stats-grid">
            <StatCard
              title="Total Orders"
              value={orders.length.toLocaleString("tr-TR")}
              description="All registered orders"
              icon={ShoppingCart}
            />

            {Object.entries(currencyTotals).map(([currency, totals]) => (
              <StatCard
                key={`revenue-${currency}`}
                title={`Revenue (${currency})`}
                value={formatCurrency(totals.revenue, currency)}
                description="Total order revenue"
                icon={Wallet}
              />
            ))}
          </section>

          {Object.entries(currencyTotals).map(([currency, totals]) => (
            <section className="stats-grid" key={currency}>
              <StatCard
                title={`Total Costs (${currency})`}
                value={formatCurrency(totals.costs, currency)}
                description="Recorded order costs"
                icon={Receipt}
              />

              <StatCard
                title={`Net Profit (${currency})`}
                value={formatCurrency(totals.profit, currency)}
                description="Revenue minus costs"
                icon={TrendingUp}
              />

              <StatCard
                title={`Profit Margin (${currency})`}
                value={
                  totals.revenue > 0
                    ? `${((totals.profit / totals.revenue) * 100).toFixed(2)}%`
                    : "0.00%"
                }
                description="Net profit as a percentage of revenue"
                icon={TrendingUp}
              />
            </section>
          ))}
          <FinanceOrdersTable
            orders={orders}
            onManageCosts={setSelectedOrder}
            canManageCosts={user.permissions.includes("finance.update")}
          />
        </>
      )}

      {selectedOrder && user.permissions.includes("finance.update") && (
        <OrderCostManager
          orderId={selectedOrder.id}
          onClose={() => setSelectedOrder(null)}
          onUpdated={loadFinance}
        />
      )}
    </MainLayout>
  );
}
