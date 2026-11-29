import { useEffect, useState } from "react";
import {
  RefreshCw,
  Store,
  ShoppingBag,
  CheckCircle2,
  AlertCircle,
  Clock,
} from "lucide-react";

import MainLayout from "../../components/layout/MainLayout";
import { getIntegrationStores } from "../../services/integrationServices";
import { getOrders } from "../../services/orderServices";

import type { AuthUser } from "../../types/auth";
import type { PageKey } from "../../components/layout/Sidebar";
import type { IntegrationStore } from "../../types/integration";
import type { Order } from "../../types/order";

interface IntegrationsPageProps {
  user: AuthUser;
  onLogout: () => void;
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
}

export default function IntegrationsPage({
  user,
  onLogout,
  activePage,
  onNavigate,
}: IntegrationsPageProps) {
  const [stores, setStores] = useState<IntegrationStore[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  async function loadData(isRefresh = false) {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const [storesResponse, ordersResponse] = await Promise.all([
        getIntegrationStores(),
        getOrders({ page: 1, limit: 100 }),
      ]);

      setStores(storesResponse.data);

      // Only marketplace-imported orders have an externalOrderId.
      setOrders(
        ordersResponse.data.filter((order) => Boolean(order.externalOrderId)),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load integration data",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  const activeStores = stores.filter(
    (store) => store.status === "ACTIVE",
  ).length;

  const errorStores = stores.filter((store) => store.status === "ERROR").length;

  function formatDate(date: string | null) {
    if (!date) return "Never synced";

    return new Date(date).toLocaleString();
  }

  function statusClass(status: string) {
    switch (status) {
      case "ACTIVE":
        return "integration-status-active";
      case "ERROR":
        return "integration-status-error";
      default:
        return "integration-status-pending";
    }
  }

  if (loading) {
    return (
      <MainLayout
        user={user}
        onLogout={onLogout}
        activePage={activePage}
        onNavigate={onNavigate}
      >
        <div className="integration-loading">Loading integrations...</div>
      </MainLayout>
    );
  }

  return (
    <MainLayout
      user={user}
      onLogout={onLogout}
      activePage={activePage}
      onNavigate={onNavigate}
    >
      <div className="integrations-page">
        <div className="integrations-header">
          <div>
            <h1>Marketplace Integrations</h1>
            <p>Monitor connected marketplace accounts and imported orders.</p>
          </div>

          <button
            className="integration-refresh-button"
            onClick={() => void loadData(true)}
            disabled={refreshing}
          >
            <RefreshCw size={16} />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {error && (
          <div className="integration-error">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        <div className="integration-stats">
          <div className="integration-stat-card">
            <Store size={22} />
            <div>
              <span>Total accounts</span>
              <strong>{stores.length}</strong>
            </div>
          </div>

          <div className="integration-stat-card">
            <CheckCircle2 size={22} />
            <div>
              <span>Active accounts</span>
              <strong>{activeStores}</strong>
            </div>
          </div>

          <div className="integration-stat-card">
            <AlertCircle size={22} />
            <div>
              <span>Accounts with errors</span>
              <strong>{errorStores}</strong>
            </div>
          </div>

          <div className="integration-stat-card">
            <ShoppingBag size={22} />
            <div>
              <span>Imported orders</span>
              <strong>{orders.length}</strong>
            </div>
          </div>
        </div>

        <section className="integration-section">
          <div className="integration-section-heading">
            <h2>Connected accounts</h2>
            <span>{stores.length} accounts</span>
          </div>

          {stores.length === 0 ? (
            <div className="integration-empty">
              No marketplace accounts configured yet.
            </div>
          ) : (
            <div className="integration-store-grid">
              {stores.map((store) => (
                <div className="integration-store-card" key={store.id}>
                  <div className="integration-store-top">
                    <div className="integration-platform-icon">
                      <Store size={22} />
                    </div>

                    <span className={statusClass(store.status)}>
                      {store.status}
                    </span>
                  </div>

                  <h3>{store.name}</h3>

                  <p className="integration-platform">{store.platform}</p>

                  <div className="integration-store-info">
                    <span>External account ID</span>
                    <strong>{store.externalStoreId || "Not configured"}</strong>
                  </div>

                  <div className="integration-store-info">
                    <span>Last synchronized</span>
                    <strong>{formatDate(store.lastSyncedAt)}</strong>
                  </div>

                  {store.platform === "TRENDYOL" && (
                    <div className="integration-simulation-note">
                      Simulated webhook integration
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="integration-section">
          <div className="integration-section-heading">
            <h2>Imported marketplace orders</h2>
            <span>{orders.length} orders</span>
          </div>

          {orders.length === 0 ? (
            <div className="integration-empty">
              No marketplace orders imported yet.
            </div>
          ) : (
            <div className="integration-table-wrapper">
              <table className="integration-table">
                <thead>
                  <tr>
                    <th>Order number</th>
                    <th>External order ID</th>
                    <th>Marketplace</th>
                    <th>Customer</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th>Imported at</th>
                  </tr>
                </thead>

                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td>{order.orderNumber}</td>
                      <td>{order.externalOrderId}</td>
                      <td>{order.store.platform}</td>
                      <td>{order.customerName || "—"}</td>
                      <td>
                        {order.currency} {Number(order.totalAmount).toFixed(2)}
                      </td>
                      <td>
                        <span className="integration-order-status">
                          {order.status}
                        </span>
                      </td>
                      <td>
                        <Clock size={14} />
                        {formatDate(order.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </MainLayout>
  );
}
