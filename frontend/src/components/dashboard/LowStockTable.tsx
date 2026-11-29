import type { DashboardSummary } from "../../types/dashboard";

interface LowStockTableProps {
  items: DashboardSummary["lowStockItems"];
  totalCount: number;
}

export default function LowStockTable({
  items,
  totalCount,
}: LowStockTableProps) {
  return (
    <article className="dashboard-panel low-stock-panel">
      <div className="panel-heading">
        <h2>Low Stock Inventory</h2>
        <span>{totalCount} items need attention</span>
      </div>

      {items.length === 0 ? (
        <p className="empty-message">All inventory levels are healthy.</p>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>SKU</th>
                <th>Warehouse</th>
                <th>Available</th>
                <th>Threshold</th>
              </tr>
            </thead>

            <tbody>
              {items.map((item) => (
                <tr key={`${item.sku}-${item.warehouse}`}>
                  <td>{item.productName}</td>
                  <td>{item.sku}</td>
                  <td>{item.warehouse}</td>
                  <td>
                    <strong className="low-stock-value">
                      {item.availableQuantity}
                    </strong>
                  </td>
                  <td>{item.threshold}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}
