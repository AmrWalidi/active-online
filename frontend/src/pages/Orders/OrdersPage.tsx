import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

import OrdersTable from "../../components/orders/OrdersTable";
import OrderDetails from "../../components/orders/OrderDetails";
import { getOrders } from "../../services/orderServices";
import type { Order, OrderStatus } from "../../types/order";

import MainLayout from "../../components/layout/MainLayout";
import type { AuthUser } from "../../types/auth";
import type { PageKey } from "../../components/layout/Sidebar";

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
