import { useEffect, useState } from "react";
import { X, RefreshCw } from "lucide-react";

import {
  getOrderById,
  updateOrderStatus,
  cancelOrder,
} from "../../services/orderServices";

import type { Order, OrderStatus } from "../../types/order";

interface OrderDetailsProps {
  orderId: string;
  onClose: () => void;
}

interface OrderStage {
  id: string;
  stage: string;
  status: string;
  assignedTo?: {
    name: string;
  } | null;
}

interface OrderCost {
  id: string;
  type: string;
  amount: string;
  note?: string | null;
}

const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
  NEW: ["PROCESSING", "DELAYED"],
  PROCESSING: ["SHIPPED", "DELAYED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: ["RETURNED"],
  DELAYED: ["PROCESSING"],
  CANCELLED: [],
  RETURNED: [],
};

export default function OrderDetails({ orderId, onClose }: OrderDetailsProps) {
  const [order, setOrder] = useState<Order | null>(null);
  const [stages, setStages] = useState<OrderStage[]>([]);
  const [costs, setCosts] = useState<OrderCost[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");

  async function loadOrder() {
    const response = await getOrderById(orderId);

    setOrder(response.data);

    const detail = response.data as Order & {
      stages?: OrderStage[];
      costs?: OrderCost[];
    };

    setStages(detail.stages ?? []);
    setCosts(detail.costs ?? []);
  }

  useEffect(() => {
    let cancelled = false;

    getOrderById(orderId)
      .then((response) => {
        if (!cancelled) {
          setOrder(response.data);

          const detail = response.data as Order & {
            stages?: OrderStage[];
            costs?: OrderCost[];
          };

          setStages(detail.stages ?? []);
          setCosts(detail.costs ?? []);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load order details.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [orderId]);

  async function handleStatusChange(status: OrderStatus) {
    setActionLoading(true);
    setActionError("");

    try {
      await updateOrderStatus(orderId, status);
      await loadOrder();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Unable to update order status.",
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCancelOrder() {
    const confirmed = window.confirm(
      "Are you sure you want to cancel this order? Reserved inventory will be released.",
    );

    if (!confirmed) return;

    setActionLoading(true);
    setActionError("");

    try {
      await cancelOrder(orderId);
      await loadOrder();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Unable to cancel order.",
      );
    } finally {
      setActionLoading(false);
    }
  }

  const formatCurrency = (value: string) =>
    new Intl.NumberFormat("tr-TR", {
      style: "currency",
      currency: order?.currency ?? "TRY",
    }).format(Number(value));

  const availableTransitions = order ? allowedTransitions[order.status] : [];

  const canCancel =
    order !== null && ["NEW", "PROCESSING", "DELAYED"].includes(order.status);

  return (
    <div className="order-details-overlay">
      <section className="order-details-panel">
        <div className="order-details-header">
          <h2>Order Details</h2>

          <button onClick={onClose} aria-label="Close order details">
            <X size={20} />
          </button>
        </div>

        {loading && <p>Loading order details...</p>}

        {error && <div className="error-message">{error}</div>}

        {actionError && <div className="error-message">{actionError}</div>}

        {order && !loading && (
          <>
            <div className="order-detail-summary">
              <h3>{order.orderNumber}</h3>
              <p>{order.customerName || "Unknown customer"}</p>
              <p>
                {order.store.name} · {order.store.platform}
              </p>
              <p>{new Date(order.createdAt).toLocaleString()}</p>

              <span
                className={`order-status status-${order.status.toLowerCase()}`}
              >
                {order.status.replaceAll("_", " ")}
              </span>
            </div>

            <div className="order-detail-section">
              <h3>Order Actions</h3>

              <div className="order-actions">
                {availableTransitions.map((status) => (
                  <button
                    key={status}
                    disabled={actionLoading}
                    onClick={() => handleStatusChange(status)}
                  >
                    {status === "PROCESSING" && "Start Processing"}
                    {status === "SHIPPED" && "Mark as Shipped"}
                    {status === "DELIVERED" && "Mark as Delivered"}
                    {status === "DELAYED" && "Mark as Delayed"}
                    {status === "RETURNED" && "Mark as Returned"}
                  </button>
                ))}

                {canCancel && (
                  <button
                    className="cancel-order-button"
                    disabled={actionLoading}
                    onClick={handleCancelOrder}
                  >
                    Cancel Order
                  </button>
                )}

                {actionLoading && (
                  <span className="action-loading">
                    <RefreshCw size={15} />
                    Updating...
                  </span>
                )}

                {availableTransitions.length === 0 && !canCancel && (
                  <p>No further order actions available.</p>
                )}
              </div>
            </div>

            <div className="order-detail-section">
              <h3>Products</h3>

              {order.items?.map((item) => (
                <div className="order-detail-row" key={item.id}>
                  <div>
                    <strong>{item.variant.product.name}</strong>
                    <p>SKU: {item.variant.sku}</p>
                    <p>Quantity: {item.quantity}</p>
                  </div>

                  <strong>{formatCurrency(item.lineTotal)}</strong>
                </div>
              ))}
            </div>

            <div className="order-detail-section">
              <h3>Production Stages</h3>

              {stages.length === 0 ? (
                <p>No production stages available.</p>
              ) : (
                stages.map((stage) => (
                  <div className="order-detail-row" key={stage.id}>
                    <span>{stage.stage.replaceAll("_", " ")}</span>
                    <span>{stage.status.replaceAll("_", " ")}</span>
                  </div>
                ))
              )}
            </div>

            <div className="order-detail-section">
              <h3>Recorded Costs</h3>

              {costs.length === 0 ? (
                <p>No costs recorded.</p>
              ) : (
                costs.map((cost) => (
                  <div className="order-detail-row" key={cost.id}>
                    <span>{cost.type.replaceAll("_", " ")}</span>
                    <strong>{formatCurrency(cost.amount)}</strong>
                  </div>
                ))
              )}
            </div>

            <div className="order-detail-total">
              <span>Order Total</span>
              <strong>{formatCurrency(order.totalAmount)}</strong>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
