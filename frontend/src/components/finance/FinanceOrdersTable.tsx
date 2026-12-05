import type { Order } from "../../types/order";

interface FinanceOrdersTableProps {
  orders: Order[];
  onManageCosts: (order: Order) => void;
  canManageCosts: boolean;
}

export default function FinanceOrdersTable({
  orders,
  onManageCosts,
  canManageCosts,
}: FinanceOrdersTableProps) {
  const formatCurrency = (value: number, currency: string) =>
    new Intl.NumberFormat("tr-TR", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);

  const getOrderFinance = (order: Order) => {
    const revenue = Number(order.totalAmount) || 0;

    const costs = (order.costs ?? []).reduce(
      (sum, cost) => sum + (Number(cost.amount) || 0),
      0,
    );

    const profit = revenue - costs;
    const margin = revenue > 0 ? (profit / revenue) * 100 : 0;

    return { revenue, costs, profit, margin };
  };

  return (
    <section className="finance-orders-panel">
      <div className="panel-heading">
        <div>
          <h2>Order Financial Details</h2>
          <span>Revenue, costs, and profitability by order</span>
        </div>
      </div>

      {orders.length === 0 ? (
        <p className="empty-message">No orders found.</p>
      ) : (
        <div className="finance-table-wrapper">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Store</th>
                <th>Revenue</th>
                <th>Total Costs</th>
                <th>Net Profit</th>
                <th>Profit Margin</th>
                {canManageCosts && <th>Action</th>}
              </tr>
            </thead>

            <tbody>
              {orders.map((order) => {
                const finance = getOrderFinance(order);
                const currency = order.currency || "TRY";

                return (
                  <tr key={order.id}>
                    <td>
                      <strong>{order.orderNumber}</strong>
                      <span className="finance-order-date">
                        {new Date(order.createdAt).toLocaleDateString("tr-TR")}
                      </span>
                    </td>

                    <td>
                      <strong>{order.store.name}</strong>
                      <span className="finance-order-platform">
                        {order.store.platform}
                      </span>
                    </td>

                    <td>{formatCurrency(finance.revenue, currency)}</td>

                    <td>{formatCurrency(finance.costs, currency)}</td>

                    <td
                      className={
                        finance.profit >= 0
                          ? "finance-positive"
                          : "finance-negative"
                      }
                    >
                      {formatCurrency(finance.profit, currency)}
                    </td>

                    <td
                      className={
                        finance.margin >= 0
                          ? "finance-positive"
                          : "finance-negative"
                      }
                    >
                      {finance.margin.toFixed(2)}%
                    </td>

                    <td>
                      {canManageCosts && (
                        <td>
                          <button
                            type="button"
                            className="finance-manage-button"
                            onClick={() => onManageCosts(order)}
                          >
                            Manage Costs
                          </button>
                        </td>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
