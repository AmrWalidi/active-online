import type { DashboardSummary } from "../../types/dashboard";

interface OrdersTableProps {
  orders: DashboardSummary["recentOrders"];
}

export default function OrdersTable({ orders }: OrdersTableProps) {
  return (
    <article className="dashboard-panel">
      <div className="panel-heading">
        <h2>Recent Orders</h2>
        <span>Latest 5 orders</span>
      </div>

      {orders.length === 0 ? (
        <p className="empty-message">No orders available.</p>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Store</th>
                <th>Status</th>
                <th>Amount</th>
              </tr>
            </thead>

            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <td>
                    <strong>{order.orderNumber}</strong>
                  </td>
                  <td>{order.store.name}</td>
                  <td>
                    <span
                      className={`status-badge ${order.status.toLowerCase()}`}
                    >
                      {order.status.replaceAll("_", " ")}
                    </span>
                  </td>
                  <td>
                    {new Intl.NumberFormat("tr-TR", {
                      style: "currency",
                      currency: order.currency,
                    }).format(Number(order.totalAmount))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}
