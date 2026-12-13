import { useEffect, useState } from "react";
import {
  RefreshCw,
  Package,
  Warehouse as WarehouseIcon,
  AlertCircle,
  Plus,
  Store,
} from "lucide-react";

import MainLayout from "../../components/layout/MainLayout";
import type { AuthUser } from "../../types/auth";
import type { PageKey } from "../../components/layout/Sidebar";
import type { Product } from "../../types/product";
import type { InventoryItem, Warehouse } from "../../types/inventory";
import { getStores } from "../../services/storeServices";
import type { IntegrationStore } from "../../types/integration";
import {
  getInventory,
  getWarehouses,
  createWarehouse,
  receiveStock,
} from "../../services/inventoryServices";

import { getProducts } from "../../services/productServices";
import {
  syncTrendyolStock,
  importTrendyolStock,
  checkTrendyolStockBatchStatus,
} from "../../services/trendyolServices";

import type { TrendyolStockBatchStatus } from "../../services/trendyolServices";

import "./InventoryPage.css";

interface InventoryPageProps {
  user: AuthUser;
  onLogout: () => void;
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
}

export default function InventoryPage({
  user,
  onLogout,
  activePage,
  onNavigate,
}: InventoryPageProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [stores, setStores] = useState<IntegrationStore[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [syncingStock, setSyncingStock] = useState(false);
  const [importingStock, setImportingStock] = useState(false);
  const [stockImportMessage, setStockImportMessage] = useState("");
  const [stockSyncMessage, setStockSyncMessage] = useState("");
  const [stockSyncJobId, setStockSyncJobId] = useState<string | null>(null);

  const [stockSyncProgress, setStockSyncProgress] =
    useState<TrendyolStockBatchStatus | null>(null);

  const [showWarehouseForm, setShowWarehouseForm] = useState(false);
  const [savingWarehouse, setSavingWarehouse] = useState(false);

  const [warehouseForm, setWarehouseForm] = useState({
    name: "",
    location: "",
  });

  const [showStockForm, setShowStockForm] = useState(false);
  const [savingStock, setSavingStock] = useState(false);

  const [stockForm, setStockForm] = useState({
    variantId: "",
    warehouseId: "",
    quantity: "10",
    reference: "",
  });

  async function loadData(isRefresh = false) {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const [
        productsResponse,
        inventoryResponse,
        warehousesResponse,
        storesResponse,
      ] = await Promise.all([
        getProducts(),
        getInventory(),
        getWarehouses(),
        getStores(),
      ]);

      setProducts(productsResponse.data);
      setInventory(inventoryResponse.data);
      setWarehouses(warehousesResponse.data);
      setStores(storesResponse.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load inventory data.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function handleCreateWarehouse(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!user.permissions.includes("inventory.update")) return;

    try {
      setSavingWarehouse(true);
      setError("");

      await createWarehouse({
        name: warehouseForm.name.trim(),
        location: warehouseForm.location.trim() || null,
      });

      setWarehouseForm({
        name: "",
        location: "",
      });

      setShowWarehouseForm(false);

      await loadData(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create warehouse.",
      );
    } finally {
      setSavingWarehouse(false);
    }
  }

  async function handleTrendyolStockSync() {
    if (!user.permissions.includes("stores.manage")) return;

    const trendyolStore = stores.find(
      (store) => store.platform === "TRENDYOL" && store.status === "ACTIVE",
    );

    if (!trendyolStore) {
      setError(
        "No active Trendyol store is available for stock synchronization.",
      );
      return;
    }

    try {
      setSyncingStock(true);
      setError("");
      setStockSyncMessage("");

      const response = await syncTrendyolStock(trendyolStore.id);
      const result = response.data;

      setStockSyncProgress(null);
      setStockSyncMessage(result.message);

      if (result.status === "RUNNING") {
        setStockSyncJobId(result.jobId);
      } else {
        setStockSyncJobId(null);
        await loadData(true);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Trendyol stock synchronization failed.",
      );
    } finally {
      setSyncingStock(false);
    }
  }

  async function handleTrendyolStockImport() {
    if (!user.permissions.includes("stores.manage")) return;

    const trendyolStore = stores.find(
      (store) => store.platform === "TRENDYOL" && store.status === "ACTIVE",
    );

    if (!trendyolStore) {
      setError("No active Trendyol store is available for stock import.");
      return;
    }

    try {
      setImportingStock(true);
      setError("");
      setStockImportMessage("");

      const response = await importTrendyolStock(trendyolStore.id);
      const result = response.data;

      setStockImportMessage(
        `Import ${result.status.toLowerCase()}: ${result.totalProcessed} imported, ${result.totalFailed} failed.`,
      );

      await loadData(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Trendyol stock import failed.",
      );
    } finally {
      setImportingStock(false);
    }
  }

  useEffect(() => {
    if (!stockSyncJobId) return;

    let cancelled = false;
    let checking = false;

    async function checkBatchStatus() {
      if (checking || cancelled) return;

      checking = true;

      try {
        const response = await checkTrendyolStockBatchStatus(stockSyncJobId!);
        const result = response.data;

        if (cancelled) return;

        setStockSyncProgress(result);

        if (result.status === "SUCCESS") {
          setStockSyncMessage(
            "Trendyol stock synchronization completed successfully.",
          );
          setStockSyncJobId(null);
          await loadData(true);
        } else if (result.status === "FAILED") {
          setStockSyncMessage(
            "Trendyol stock synchronization completed with failures.",
          );
          setStockSyncJobId(null);
          await loadData(true);
        }
      } catch (err) {
        if (!cancelled) {
          setStockSyncMessage(
            err instanceof Error
              ? err.message
              : "Unable to check batch status. Retrying automatically...",
          );
        }
      } finally {
        checking = false;
      }
    }

    void checkBatchStatus();

    const intervalId = window.setInterval(() => {
      void checkBatchStatus();
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [stockSyncJobId]);

  async function handleReceiveStock(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!user.permissions.includes("inventory.update")) return;
    try {
      setSavingStock(true);
      setError("");

      await receiveStock({
        variantId: stockForm.variantId,
        warehouseId: stockForm.warehouseId,
        quantity: Number(stockForm.quantity),
        reference: stockForm.reference.trim() || undefined,
      });

      setStockForm({
        variantId: "",
        warehouseId: "",
        quantity: "10",
        reference: "",
      });

      setShowStockForm(false);

      await loadData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to receive stock.");
    } finally {
      setSavingStock(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  const canUpdateInventory = user.permissions.includes("inventory.update");
  const canManageMarketplace = user.permissions.includes("stores.manage");

  const activeTrendyolStores = stores.filter(
    (store) => store.platform === "TRENDYOL" && store.status === "ACTIVE",
  );

  const lowStockItems = inventory.filter(
    (item) => item.availableQuantity <= item.lowStockThreshold,
  );

  if (loading) {
    return (
      <MainLayout
        user={user}
        onLogout={onLogout}
        activePage={activePage}
        onNavigate={onNavigate}
      >
        <div className="integration-loading">Loading inventory...</div>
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
            <h1>Inventory Management</h1>
            <p>Manage warehouses, inventory quantities, and stock levels.</p>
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
            <Package size={22} />
            <div>
              <span>Total Products</span>
              <strong>{products.length}</strong>
            </div>
          </div>

          <div className="integration-stat-card">
            <WarehouseIcon size={22} />
            <div>
              <span>Warehouses</span>
              <strong>{warehouses.length}</strong>
            </div>
          </div>

          <div className="integration-stat-card">
            <Package size={22} />
            <div>
              <span>Inventory Records</span>
              <strong>{inventory.length}</strong>
            </div>
          </div>

          <div className="integration-stat-card">
            <AlertCircle size={22} />
            <div>
              <span>Low Stock Items</span>
              <strong>{lowStockItems.length}</strong>
            </div>
          </div>
        </div>

        <section className="integration-section">
          <div className="integration-section-heading">
            <h2>Warehouses</h2>
            <span>{warehouses.length} warehouses</span>
          </div>

          {canUpdateInventory && (
            <button
              className={`add-action-toggle ${showWarehouseForm ? "cancel" : ""}`}
              onClick={() => setShowWarehouseForm((current) => !current)}
            >
              <Plus size={16} />
              {showWarehouseForm ? "Close Form" : "Add Warehouse"}
            </button>
          )}

          {showWarehouseForm && canUpdateInventory && (
            <form onSubmit={handleCreateWarehouse} className="warehouse-form">
              <h3>Create Warehouse</h3>

              <input
                required
                minLength={2}
                maxLength={150}
                placeholder="Warehouse name"
                value={warehouseForm.name}
                onChange={(e) =>
                  setWarehouseForm((current) => ({
                    ...current,
                    name: e.target.value,
                  }))
                }
              />

              <input
                maxLength={200}
                placeholder="Location (optional)"
                value={warehouseForm.location}
                onChange={(e) =>
                  setWarehouseForm((current) => ({
                    ...current,
                    location: e.target.value,
                  }))
                }
              />

              <button type="submit" disabled={savingWarehouse}>
                {savingWarehouse ? "Creating..." : "Create Warehouse"}
              </button>
            </form>
          )}

          {warehouses.length === 0 ? (
            <div className="integration-empty">
              No warehouses registered yet.
            </div>
          ) : (
            <div className="integration-store-grid">
              {warehouses.map((warehouse) => (
                <div className="integration-store-card" key={warehouse.id}>
                  <div className="integration-store-top">
                    <WarehouseIcon size={22} />
                  </div>

                  <h3>{warehouse.name}</h3>

                  <div className="integration-store-info">
                    <span>Location</span>
                    <strong>{warehouse.location || "Not specified"}</strong>
                  </div>

                  <div className="integration-store-info">
                    <span>Inventory records</span>
                    <strong>{warehouse._count?.inventory ?? 0}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="integration-section">
          <div className="integration-section-heading">
            <h2>Stock Overview</h2>
            <span>{inventory.length} records</span>
          </div>

          {canManageMarketplace && (
            <section className="products-sync-section">
              <div className="products-sync-info">
                <div className="products-sync-icon">
                  <Store size={21} />
                </div>

                <div>
                  <h2>Trendyol stock synchronization</h2>
                  <p>
                    Synchronize your central inventory quantities with your
                    connected Trendyol store.
                  </p>
                  <span>
                    {activeTrendyolStores.length} active Trendyol store(s)
                  </span>
                </div>
              </div>

              <div className="products-sync-actions">
                <button
                  type="button"
                  className="products-button products-button-primary"
                  onClick={() => void handleTrendyolStockSync()}
                  disabled={syncingStock || activeTrendyolStores.length === 0}
                >
                  <RefreshCw
                    size={16}
                    className={syncingStock ? "products-spinning" : ""}
                  />
                  {syncingStock ? "Synchronizing..." : "Sync Stock to Trendyol"}
                </button>

                <button
                  type="button"
                  className="products-button products-button-secondary"
                  onClick={() => void handleTrendyolStockImport()}
                  disabled={importingStock || activeTrendyolStores.length === 0}
                >
                  <RefreshCw
                    size={16}
                    className={importingStock ? "products-spinning" : ""}
                  />
                  {importingStock
                    ? "Importing..."
                    : "Import Stock from Trendyol"}
                </button>
              </div>

              {stockImportMessage && (
                <p className="products-sync-message">{stockImportMessage}</p>
              )}
            </section>
          )}

          {stockSyncMessage && (
            <div className="integration-status-active">{stockSyncMessage}</div>
          )}

          {stockSyncProgress && (
            <section className="products-sync-section">
              <div className="products-sync-info">
                <div>
                  <h2>Stock synchronization progress</h2>

                  <p>Status: {stockSyncProgress.status}</p>

                  <p>
                    Processed: {stockSyncProgress.totalProcessed} /{" "}
                    {stockSyncProgress.totalFetched}
                  </p>

                  <p>Failed: {stockSyncProgress.totalFailed}</p>

                  <p>Pending: {stockSyncProgress.pendingItems}</p>
                </div>
              </div>
            </section>
          )}

          {stockSyncProgress?.failureDetails.length ? (
            <section className="products-list-section">
              <h3>Stock synchronization failures</h3>

              {stockSyncProgress.failureDetails.map((failure, index) => (
                <div key={`${failure.barcode}-${index}`}>
                  <strong>Barcode:</strong> {failure.barcode ?? "Unknown"}
                  <p>
                    <strong>Status:</strong> {failure.status}
                  </p>
                  {failure.failureReasons.map((reason, reasonIndex) => (
                    <p key={reasonIndex}>{reason}</p>
                  ))}
                </div>
              ))}
            </section>
          ) : null}

          {canUpdateInventory && (
            <button
              className={`add-action-toggle ${showStockForm ? "cancel" : ""}`}
              onClick={() => setShowStockForm((current) => !current)}
            >
              <Plus size={16} />
              {showStockForm ? "Close Form" : "Receive Stock"}
            </button>
          )}

          {showStockForm && canUpdateInventory && (
            <form onSubmit={handleReceiveStock} className="receive-stock-form">
              <div className="receive-stock-header">
                <h3>Receive Stock</h3>
                <p>
                  Add incoming stock to a product variant in a selected
                  warehouse.
                </p>
              </div>

              <div className="receive-stock-fields">
                <div className="receive-stock-group">
                  <label htmlFor="stock-variant">Product Variant</label>
                  <select
                    id="stock-variant"
                    required
                    value={stockForm.variantId}
                    onChange={(e) =>
                      setStockForm((current) => ({
                        ...current,
                        variantId: e.target.value,
                      }))
                    }
                  >
                    <option value="">Select variant</option>
                    {products.flatMap((product) =>
                      product.variants.map((variant) => (
                        <option key={variant.id} value={variant.id}>
                          {product.name} — {variant.sku}
                        </option>
                      )),
                    )}
                  </select>
                </div>

                <div className="receive-stock-group">
                  <label htmlFor="stock-warehouse">Warehouse</label>
                  <select
                    id="stock-warehouse"
                    required
                    value={stockForm.warehouseId}
                    onChange={(e) =>
                      setStockForm((current) => ({
                        ...current,
                        warehouseId: e.target.value,
                      }))
                    }
                  >
                    <option value="">Select warehouse</option>
                    {warehouses.map((warehouse) => (
                      <option key={warehouse.id} value={warehouse.id}>
                        {warehouse.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="receive-stock-group receive-stock-quantity">
                  <label htmlFor="stock-quantity">Quantity</label>
                  <input
                    id="stock-quantity"
                    required
                    type="number"
                    min="1"
                    max="1000000"
                    step="1"
                    value={stockForm.quantity}
                    onChange={(e) =>
                      setStockForm((current) => ({
                        ...current,
                        quantity: e.target.value,
                      }))
                    }
                  />
                </div>

                <div className="receive-stock-group">
                  <label htmlFor="stock-reference">Reference (optional)</label>
                  <input
                    id="stock-reference"
                    maxLength={150}
                    placeholder="e.g. Initial stock"
                    value={stockForm.reference}
                    onChange={(e) =>
                      setStockForm((current) => ({
                        ...current,
                        reference: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>

              <div className="receive-stock-actions">
                <button
                  type="submit"
                  className="receive-stock-submit"
                  disabled={
                    savingStock ||
                    products.every(
                      (product) => product.variants.length === 0,
                    ) ||
                    warehouses.length === 0
                  }
                >
                  {savingStock ? "Receiving..." : "Confirm Stock Receipt"}
                </button>
              </div>
            </form>
          )}

          {inventory.length === 0 ? (
            <div className="integration-empty">No inventory records found.</div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU</th>
                    <th>Warehouse</th>
                    <th>Available</th>
                    <th>Reserved</th>
                    <th>Threshold</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {inventory.map((item) => {
                    const isLowStock =
                      item.availableQuantity <= item.lowStockThreshold;

                    return (
                      <tr key={item.id}>
                        <td>{item.variant.product.name}</td>
                        <td>{item.variant.sku}</td>
                        <td>{item.warehouse.name}</td>
                        <td>{item.availableQuantity}</td>
                        <td>{item.reservedQuantity}</td>
                        <td>{item.lowStockThreshold}</td>
                        <td>
                          <span
                            className={
                              isLowStock
                                ? "integration-status-error"
                                : "integration-status-active"
                            }
                          >
                            {isLowStock ? "Low Stock" : "In Stock"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </MainLayout>
  );
}
