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
import { getIntegrationHealth } from "../../services/integrationServices";
import type { IntegrationHealth } from "../../types/integrationHealth";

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
  const [healthData, setHealthData] = useState<IntegrationHealth[]>([]);

  async function loadData(isRefresh = false) {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const [storesResponse, ordersResponse, healthResponse] =
        await Promise.all([
          getIntegrationStores(),
          getOrders({ page: 1, limit: 100 }),
          getIntegrationHealth(),
        ]);

      setStores(storesResponse.data);
      setHealthData(healthResponse.data);

      setOrders(
        ordersResponse.data.filter((order) => order.source === "MARKETPLACE"),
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
            <h2>Synchronization health</h2>
            <span>{healthData.length} monitored accounts</span>
          </div>

          {healthData.length === 0 ? (
            <div className="integration-empty">
              No integration health data available.
            </div>
          ) : (
            <div className="integration-store-grid">
              {healthData.map((item) => (
                <div className="integration-store-card" key={item.id}>
                  <div className="integration-store-top">
                    <div className="integration-platform-icon">
                      <RefreshCw size={22} />
                    </div>

                    <span
                      className={
                        item.failureCount > 0
                          ? "integration-status-error"
                          : "integration-status-active"
                      }
                    >
                      {item.failureCount > 0
                        ? "Failures recorded"
                        : "No failures"}
                    </span>
                  </div>

                  <h3>{item.name}</h3>
                  <p className="integration-platform">{item.platform}</p>

                  <div className="integration-store-info">
                    <span>Successful syncs</span>
                    <strong>{item.successCount}</strong>
                  </div>

                  <div className="integration-store-info">
                    <span>Failed syncs</span>
                    <strong>{item.failureCount}</strong>
                  </div>

                  <div className="integration-store-info">
                    <span>Last successful sync</span>
                    <strong>
                      {formatDate(item.lastSuccessfulSync?.createdAt ?? null)}
                    </strong>
                  </div>

                  <div className="integration-store-info">
                    <span>Last failed sync</span>
                    <strong>
                      {formatDate(item.lastFailedSync?.createdAt ?? null)}
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="integration-section">
          <div className="integration-section-heading">
            <h2>Recent synchronization activity</h2>
            <span>
              {healthData.reduce(
                (total, item) => total + item.recentLogs.length,
                0,
              )}{" "}
              events
            </span>
          </div>

          {healthData.every((item) => item.recentLogs.length === 0) ? (
            <div className="integration-empty">
              No synchronization activity recorded yet.
            </div>
          ) : (
            <div className="integration-table-wrapper">
              <table className="integration-table">
                <thead>
                  <tr>
                    <th>Marketplace</th>
                    <th>Event</th>
                    <th>External order ID</th>
                    <th>Result</th>
                    <th>Message</th>
                    <th>Date</th>
                  </tr>
                </thead>

                <tbody>
                  {healthData
                    .flatMap((item) =>
                      item.recentLogs.map((log) => ({
                        ...log,
                        storeName: item.name,
                        platform: item.platform,
                      })),
                    )
                    .sort(
                      (a, b) =>
                        new Date(b.createdAt).getTime() -
                        new Date(a.createdAt).getTime(),
                    )
                    .map((log) => (
                      <tr key={log.id}>
                        <td>
                          <strong>{log.storeName}</strong>
                          <br />
                          <span className="integration-platform">
                            {log.platform}
                          </span>
                        </td>

                        <td>{log.eventType}</td>

                        <td>{log.externalOrderId || "—"}</td>

                        <td>
                          <span
                            className={
                              log.status === "SUCCESS"
                                ? "integration-status-active"
                                : "integration-status-error"
                            }
                          >
                            {log.status}
                          </span>
                        </td>

                        <td>{log.message || "—"}</td>

                        <td>
                          <Clock size={14} />
                          {formatDate(log.createdAt)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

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
