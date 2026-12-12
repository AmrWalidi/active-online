import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

import OrdersTable from "../../components/orders/OrdersTable";
import OrderDetails from "../../components/orders/OrderDetails";
import { getOrders } from "../../services/orderServices";
import type { Order, OrderStatus } from "../../types/order";

import MainLayout from "../../components/layout/MainLayout";
import type { AuthUser } from "../../types/auth";
import type { PageKey } from "../../components/layout/Sidebar";

import { getIntegrationStores } from "../../services/integrationServices";
import type { TrendyolOrderSyncResult } from "../../services/trendyolServices";
import { syncTrendyolOrders } from "../../services/trendyolServices";

import type { IntegrationStore } from "../../types/integration";

import "./OrdersPage.css";

const statuses: OrderStatus[] = [
  "NEW",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "DELAYED",
  "CANCELLED",
  "RETURNED",
];

interface OrdersPageProps {
  user: AuthUser;
  onLogout: () => void;
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
}

export default function OrdersPage({
  user,
  onLogout,
  activePage,
  onNavigate,
}: OrdersPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [trendyolStores, setTrendyolStores] = useState<IntegrationStore[]>([]);
  const [selectedTrendyolStoreId, setSelectedTrendyolStoreId] = useState("");
  const [syncingOrders, setSyncingOrders] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [syncResult, setSyncResult] = useState<TrendyolOrderSyncResult | null>(
    null,
  );

  async function loadOrders() {
    setLoading(true);
    setError("");

    try {
      const response = await getOrders({
        page,
        limit: 10,
        status: statusFilter ? (statusFilter as OrderStatus) : undefined,
      });

      setOrders(response.data);
      setTotalPages(response.pagination?.totalPages ?? 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load orders.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    getOrders({
      page,
      limit: 10,
      status: statusFilter ? (statusFilter as OrderStatus) : undefined,
    })
      .then((response) => {
        if (!cancelled) {
          setOrders(response.data);
          setTotalPages(response.pagination?.totalPages ?? 1);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load orders.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page, statusFilter]);

  useEffect(() => {
    let cancelled = false;

    async function loadTrendyolStores() {
      try {
        const response = await getIntegrationStores();

        if (!cancelled) {
          const activeStores = response.data.filter(
            (store) =>
              store.platform === "TRENDYOL" && store.status === "ACTIVE",
          );

          setTrendyolStores(activeStores);

          setSelectedTrendyolStoreId((current) => {
            if (activeStores.some((store) => store.id === current)) {
              return current;
            }

            return activeStores[0]?.id ?? "";
          });
        }
      } catch (err) {
        if (!cancelled) {
          setSyncError(
            err instanceof Error
              ? err.message
              : "Unable to load Trendyol stores.",
          );
        }
      }
    }

    loadTrendyolStores();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleTrendyolOrderSync() {
    if (!selectedTrendyolStoreId || syncingOrders) return;

    setSyncingOrders(true);
    setSyncError("");
    setSyncResult(null);

    try {
      const response = await syncTrendyolOrders({
        storeId: selectedTrendyolStoreId,
      });

      setSyncResult(response.data);

      // Refresh the existing orders list.
      await loadOrders();
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : "Unable to synchronize Trendyol orders.",
      );
    } finally {
      setSyncingOrders(false);
    }
  }

  function handleViewDetails(order: Order) {
    setSelectedOrderId(order.id);
  }

  function handleStatusFilter(value: string) {
    setPage(1);
    setStatusFilter(value);
    setLoading(true);
    setError("");
  }

  return (
    <MainLayout
      user={user}
      onLogout={onLogout}
      activePage={activePage}
      onNavigate={onNavigate}
    >
      <div className="orders-page">
        <div className="page-heading">
          <div>
            <h1>Orders</h1>
            <p>Manage orders from all connected stores.</p>
          </div>

          <button
            className="refresh-button"
            onClick={loadOrders}
            disabled={loading}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>
        <div className="orders-sync-section">
          <div className="orders-sync-info">
            <div className="orders-sync-icon">
              <RefreshCw size={20} />
            </div>

            <div>
              <h3>Trendyol Order Synchronization</h3>
              <p>Import orders from your connected Trendyol store.</p>
            </div>
          </div>

          <div className="orders-sync-controls">
            <select
              value={selectedTrendyolStoreId}
              onChange={(event) => {
                setSelectedTrendyolStoreId(event.target.value);
                setSyncResult(null);
                setSyncError("");
              }}
              disabled={syncingOrders || trendyolStores.length === 0}
            >
              {trendyolStores.length === 0 ? (
                <option value="">No active Trendyol stores</option>
              ) : (
                trendyolStores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name}
                  </option>
                ))
              )}
            </select>

            <button
              className="orders-sync-button"
              onClick={handleTrendyolOrderSync}
              disabled={!selectedTrendyolStoreId || syncingOrders}
            >
              <RefreshCw
                size={16}
                className={syncingOrders ? "orders-spinning" : ""}
              />

              {syncingOrders ? "Synchronizing..." : "Sync Orders"}
            </button>
          </div>
        </div>
        <div className="orders-toolbar">
          <div>
            <label htmlFor="order-status-filter">Order status</label>
            <select
              id="order-status-filter"
              value={statusFilter}
              onChange={(event) => handleStatusFilter(event.target.value)}
            >
              <option value="">All statuses</option>
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {status.replace("_", " ")}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && <div className="error-message">{error}</div>}
        {syncError && <div className="error-message">{syncError}</div>}

        {syncResult && (
          <div
            className={`orders-sync-result ${
              syncResult.status === "SUCCESS"
                ? "orders-sync-success"
                : "orders-sync-failed"
            }`}
          >
            <div className="orders-sync-result-header">
              <h3>
                {syncResult.status === "SUCCESS"
                  ? "Synchronization completed"
                  : "Synchronization completed with failures"}
              </h3>

              <span>{syncResult.status}</span>
            </div>

            <div className="orders-sync-stats">
              <div>
                <span>Fetched</span>
                <strong>{syncResult.totalFetched}</strong>
              </div>

              <div>
                <span>Imported</span>
                <strong>{syncResult.totalProcessed}</strong>
              </div>

              <div>
                <span>Failed</span>
                <strong>{syncResult.totalFailed}</strong>
              </div>
            </div>

            <p className="orders-sync-job-id">Job ID: {syncResult.jobId}</p>

            {syncResult.failedOrders.length > 0 && (
              <div className="orders-sync-failures">
                <h4>Failed orders</h4>

                {syncResult.failedOrders.map((order) => (
                  <div key={order.externalOrderId}>
                    <strong>{order.externalOrderId}</strong>
                    <p>{order.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {loading ? (
          <div className="orders-loading">Loading orders...</div>
        ) : (
          <>
            <OrdersTable orders={orders} onViewDetails={handleViewDetails} />

            <div className="pagination">
              <button
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Previous
              </button>

              <span>
                Page {page} of {totalPages}
              </span>

              <button
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </button>
            </div>
          </>
        )}
      </div>
      {selectedOrderId && (
        <OrderDetails
          orderId={selectedOrderId}
          onClose={() => setSelectedOrderId(null)}
        />
      )}
    </MainLayout>
  );
}
