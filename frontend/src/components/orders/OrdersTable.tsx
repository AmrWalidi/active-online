import { Eye } from "lucide-react";
import type { Order, OrderStatus } from "../../types/order";
import "./OrdersTable.css";

interface OrdersTableProps {
  orders: Order[];
  onViewDetails: (order: Order) => void;
}

const statusLabels: Record<OrderStatus, string> = {
  NEW: "New",
  PROCESSING: "Processing",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  DELAYED: "Delayed",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
};

export default function OrdersTable({
  orders,
  onViewDetails,
}: OrdersTableProps) {
  if (orders.length === 0) {
    return (
      <div className="orders-empty">
        <p>No orders found.</p>
      </div>
    );
  }

  return (
    <div className="orders-table-wrapper">
      <table className="orders-table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Store</th>
            <th>Customer</th>
            <th>Date</th>
            <th>Total</th>
            <th>Status</th>
            <th>Source</th>
            <th>Action</th>
          </tr>
        </thead>

        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td className="order-number">{order.orderNumber}</td>
              <td>{order.store.name}</td>
              <td>{order.customerName || "—"}</td>
              <td>{new Date(order.createdAt).toLocaleDateString()}</td>
              <td>
                {Number(order.totalAmount).toFixed(2)} {order.currency}
              </td>
              <td>
                <span
                  className={`order-status status-${order.status.toLowerCase()}`}
                >
                  {statusLabels[order.status]}
                </span>
              </td>
              <td>
                <span
                  className={
                    order.source === "MARKETPLACE"
                      ? "order-source-marketplace"
                      : "order-source-manual"
                  }
                >
                  {order.source === "MARKETPLACE" ? "Marketplace" : "Manual"}
                </span>
              </td>
              <td>
                <button
                  className="order-view-button"
                  onClick={() => onViewDetails(order)}
                  aria-label={`View order ${order.orderNumber}`}
                >
                  <Eye size={16} />
                  View
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
