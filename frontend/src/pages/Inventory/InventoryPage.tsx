import { useEffect, useState } from "react";
import {
  RefreshCw,
  Package,
  Warehouse as WarehouseIcon,
  AlertCircle,
  Plus,
} from "lucide-react";

import MainLayout from "../../components/layout/MainLayout";
import type { AuthUser } from "../../types/auth";
import type { PageKey } from "../../components/layout/Sidebar";
import type { Product, CreateProductInput } from "../../types/product";
import type { InventoryItem, Warehouse } from "../../types/inventory";
import { receiveStock } from "../../services/inventoryServices";

import {
  getInventory,
  getWarehouses,
  createWarehouse,
} from "../../services/inventoryServices";
import { getProducts, createProduct } from "../../services/productServices";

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

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [showProductForm, setShowProductForm] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  const [productName, setProductName] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [productDescription, setProductDescription] = useState("");

  const [variants, setVariants] = useState<CreateProductInput["variants"]>([
    {
      sku: "",
      barcode: "",
      color: "",
      size: "",
    },
  ]);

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

      const [productsResponse, inventoryResponse, warehousesResponse] =
        await Promise.all([getProducts(), getInventory(), getWarehouses()]);

      setProducts(productsResponse.data);
      setInventory(inventoryResponse.data);
      setWarehouses(warehousesResponse.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load inventory data.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  function addVariant() {
    setVariants((current) => [
      ...current,
      {
        sku: "",
        barcode: "",
        color: "",
        size: "",
      },
    ]);
  }

  function removeVariant(index: number) {
    setVariants((current) => current.filter((_, i) => i !== index));
  }

  function updateVariant(
    index: number,
    field: keyof CreateProductInput["variants"][number],
    value: string,
  ) {
    setVariants((current) =>
      current.map((variant, i) =>
        i === index ? { ...variant, [field]: value } : variant,
      ),
    );
  }

  async function handleCreateProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    try {
      setSavingProduct(true);
      setError("");

      await createProduct({
        name: productName.trim(),
        category: productCategory.trim() || null,
        description: productDescription.trim() || null,
        variants: variants.map((variant) => ({
          sku: variant.sku.trim(),
          barcode: variant.barcode?.trim() || null,
          color: variant.color?.trim() || null,
          size: variant.size?.trim() || null,
        })),
      });

      setProductName("");
      setProductCategory("");
      setProductDescription("");
      setVariants([{ sku: "", barcode: "", color: "", size: "" }]);
      setShowProductForm(false);

      await loadData(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create product.",
      );
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleCreateWarehouse(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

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

  async function handleReceiveStock(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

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
            <p>Manage products, warehouses, and stock levels.</p>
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

        {canUpdateInventory && (
          <section className="integration-section">
            <div className="integration-section-heading">
              <h2>Product Management</h2>

              <button
                type="button"
                onClick={() => setShowProductForm((current) => !current)}
              >
                {showProductForm ? "Cancel" : "Add Product"}
              </button>
            </div>

            {showProductForm && (
              <form onSubmit={handleCreateProduct}>
                <div
                  style={{ display: "grid", gap: "12px", maxWidth: "600px" }}
                >
                  <label>
                    Product Name *
                    <input
                      required
                      minLength={2}
                      maxLength={150}
                      value={productName}
                      onChange={(e) => setProductName(e.target.value)}
                      placeholder="e.g. Classic T-Shirt"
                    />
                  </label>

                  <label>
                    Category
                    <input
                      maxLength={100}
                      value={productCategory}
                      onChange={(e) => setProductCategory(e.target.value)}
                      placeholder="e.g. Clothing"
                    />
                  </label>

                  <label>
                    Description
                    <textarea
                      maxLength={1000}
                      value={productDescription}
                      onChange={(e) => setProductDescription(e.target.value)}
                      placeholder="Product description"
                    />
                  </label>
                </div>

                <div style={{ marginTop: "20px" }}>
                  <h3>Product Variants</h3>

                  {variants.map((variant, index) => (
                    <div
                      key={index}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                        gap: "10px",
                        padding: "12px",
                        marginBottom: "12px",
                        border: "1px solid #ddd",
                        borderRadius: "8px",
                      }}
                    >
                      <label>
                        SKU *
                        <input
                          required
                          maxLength={100}
                          value={variant.sku}
                          onChange={(e) =>
                            updateVariant(index, "sku", e.target.value)
                          }
                          placeholder="e.g. TSHIRT-BLK-M"
                        />
                      </label>

                      <label>
                        Barcode
                        <input
                          maxLength={100}
                          value={variant.barcode ?? ""}
                          onChange={(e) =>
                            updateVariant(index, "barcode", e.target.value)
                          }
                          placeholder="Barcode"
                        />
                      </label>

                      <label>
                        Color
                        <input
                          maxLength={50}
                          value={variant.color ?? ""}
                          onChange={(e) =>
                            updateVariant(index, "color", e.target.value)
                          }
                          placeholder="e.g. Black"
                        />
                      </label>

                      <label>
                        Size
                        <input
                          maxLength={50}
                          value={variant.size ?? ""}
                          onChange={(e) =>
                            updateVariant(index, "size", e.target.value)
                          }
                          placeholder="e.g. M"
                        />
                      </label>

                      {variants.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeVariant(index)}
                        >
                          Remove Variant
                        </button>
                      )}
                    </div>
                  ))}

                  <button type="button" onClick={addVariant}>
                    Add Another Variant
                  </button>
                </div>

                <div style={{ marginTop: "20px" }}>
                  <button type="submit" disabled={savingProduct}>
                    {savingProduct ? "Creating..." : "Create Product"}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        <section className="integration-section">
          <div className="integration-section-heading">
            <h2>Products</h2>
            <span>{products.length} products</span>
          </div>

          {products.length === 0 ? (
            <div className="integration-empty">No products registered yet.</div>
          ) : (
            <div className="integration-store-grid">
              {products.map((product) => (
                <div className="integration-store-card" key={product.id}>
                  <h3>{product.name}</h3>

                  <p className="integration-platform">
                    {product.category || "Uncategorized"}
                  </p>

                  <div className="integration-store-info">
                    <span>Variants</span>
                    <strong>{product.variants.length}</strong>
                  </div>

                  <div className="integration-store-info">
                    <span>Status</span>
                    <strong>{product.isActive ? "Active" : "Inactive"}</strong>
                  </div>

                  {product.variants.map((variant) => (
                    <div className="integration-store-info" key={variant.id}>
                      <span>{variant.sku}</span>
                      <strong>
                        {[variant.color, variant.size]
                          .filter(Boolean)
                          .join(" / ") || "Standard"}
                      </strong>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="integration-section">
          <div className="integration-section-heading">
            <h2>Warehouses</h2>
            <span>{warehouses.length} warehouses</span>
          </div>

          {canUpdateInventory && (
            <button
              className="integration-refresh-button"
              onClick={() => setShowWarehouseForm((current) => !current)}
            >
              <Plus size={16} />
              {showWarehouseForm ? "Close Form" : "Add Warehouse"}
            </button>
          )}

          {showWarehouseForm && canUpdateInventory && (
            <form
              onSubmit={handleCreateWarehouse}
              className="integration-store-card"
              style={{ marginBottom: "20px" }}
            >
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

          {canUpdateInventory && (
            <button
              className="integration-refresh-button"
              onClick={() => setShowStockForm((current) => !current)}
            >
              <Plus size={16} />
              {showStockForm ? "Close Form" : "Receive Stock"}
            </button>
          )}

          {showStockForm && canUpdateInventory && (
            <form
              onSubmit={handleReceiveStock}
              className="integration-store-card"
              style={{ marginBottom: "20px" }}
            >
              <h3>Receive Stock</h3>

              <label>Product Variant</label>
              <select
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

              <label>Warehouse</label>
              <select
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

              <label>Quantity</label>
              <input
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

              <label>Reference (optional)</label>
              <input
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

              <button
                type="submit"
                disabled={
                  savingStock ||
                  products.every((product) => product.variants.length === 0) ||
                  warehouses.length === 0
                }
              >
                {savingStock ? "Receiving..." : "Confirm Stock Receipt"}
              </button>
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

        {canUpdateInventory && (
          <p>
            You have permission to manage inventory. Creation and stock
            operation controls will be added in the next steps.
          </p>
        )}
      </div>
    </MainLayout>
  );
}
