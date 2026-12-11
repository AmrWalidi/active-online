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
import type {
  Product,
  CreateProductInput,
  UpdateProductInput,
} from "../../types/product";
import type { InventoryItem, Warehouse } from "../../types/inventory";
import { getStores } from "../../services/storeServices";
import type { IntegrationStore } from "../../types/integration";
import {
  getInventory,
  getWarehouses,
  createWarehouse,
  receiveStock,
} from "../../services/inventoryServices";

import {
  getProducts,
  createProduct,
  blockProduct,
  unblockProduct,
  bulkBlockProducts,
  bulkUnblockProducts,
  updateProduct,
  deleteProduct,
} from "../../services/productServices";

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
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [filterStoreId, setFilterStoreId] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterSize, setFilterSize] = useState("");
  const [filterColor, setFilterColor] = useState("");
  const [filterBlocked, setFilterBlocked] = useState("ALL");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [showProductForm, setShowProductForm] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  const [productName, setProductName] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editProductName, setEditProductName] = useState("");
  const [editProductDescription, setEditProductDescription] = useState("");
  const [editProductCategory, setEditProductCategory] = useState("");
  const [editVariants, setEditVariants] = useState<
    NonNullable<UpdateProductInput["variants"]>
  >([]);

  const [variants, setVariants] = useState<CreateProductInput["variants"]>([
    {
      sku: "",
      barcode: "",
      color: "",
      size: "",
      basePrice: null,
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

  function addVariant() {
    setVariants((current) => [
      ...current,
      {
        sku: "",
        barcode: "",
        color: "",
        size: "",
        basePrice: null,
      },
    ]);
  }

  function removeVariant(index: number) {
    setVariants((current) => current.filter((_, i) => i !== index));
  }

  function updateVariant(
    index: number,
    field: keyof CreateProductInput["variants"][number],
    value: string | number | null,
  ) {
    setVariants((current) =>
      current.map((variant, i) =>
        i === index ? { ...variant, [field]: value } : variant,
      ),
    );
  }

  function updateEditVariant(
    index: number,
    field: keyof CreateProductInput["variants"][number],
    value: string | number | null,
  ) {
    setEditVariants((current) =>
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

      if (!selectedStoreId) {
        alert("Please select a store.");
        return;
      }

      await createProduct({
        storeId: selectedStoreId,
        name: productName.trim(),
        category: productCategory.trim() || null,
        description: productDescription.trim() || null,
        variants: variants.map((variant) => ({
          sku: variant.sku.trim(),
          barcode: variant.barcode?.trim() || null,
          color: variant.color?.trim() || null,
          size: variant.size?.trim() || null,
          basePrice: variant.basePrice ?? null,
        })),
      });

      setProductName("");
      setProductCategory("");
      setProductDescription("");
      setVariants([{ sku: "", barcode: "", color: "", size: "" }]);
      setShowProductForm(false);
      setSelectedStoreId("");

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

  async function handleToggleProductBlock(product: Product) {
    const action = product.isBlocked ? "unblock" : "block";

    const reason =
      action === "block"
        ? window.prompt("Enter a reason for blocking this product:")
        : undefined;

    if (action === "block" && !reason?.trim()) {
      return;
    }

    try {
      setError("");

      if (action === "block") {
        await blockProduct(product.id, reason!.trim());
      } else {
        await unblockProduct(product.id);
      }

      await loadData(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update product status.",
      );
    }
  }

  async function handleBulkProductAction(action: "block" | "unblock") {
    const selectedProducts = products.filter((product) =>
      selectedProductIds.includes(product.id),
    );

    const eligibleProducts = selectedProducts.filter((product) =>
      action === "block" ? !product.isBlocked : product.isBlocked,
    );

    if (eligibleProducts.length === 0) {
      setError(
        action === "block"
          ? "All selected products are already blocked."
          : "None of the selected products are blocked.",
      );
      return;
    }

    const productIds = eligibleProducts.map((product) => product.id);

    const reason =
      action === "block"
        ? window.prompt("Enter a reason for blocking selected products:")
        : undefined;

    if (action === "block" && !reason?.trim()) {
      return;
    }

    try {
      setError("");

      if (action === "block") {
        await bulkBlockProducts(productIds, reason!.trim());
      } else {
        await bulkUnblockProducts(productIds);
      }

      setSelectedProductIds([]);
      await loadData(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Failed to bulk ${action} products.`,
      );
    }
  }

  async function handleUpdateProduct(productId: string) {
    if (!editProductName.trim()) {
      setError("Product name is required.");
      return;
    }

    try {
      setError("");

      await updateProduct(productId, {
        name: editProductName.trim(),
        description: editProductDescription.trim() || null,
        category: editProductCategory.trim() || null,
        variants: editVariants.map((variant) => ({
          id: variant.id,
          sku: variant.sku.trim(),
          barcode: variant.barcode?.trim() || null,
          color: variant.color?.trim() || null,
          size: variant.size?.trim() || null,
          basePrice: variant.basePrice ?? null,
        })),
      });

      cancelEditingProduct();
      await loadData(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update product.",
      );
    }
  }

  async function handleDeleteProduct(product: Product) {
    const confirmed = window.confirm(
      `Are you sure you want to deactivate "${product.name}"? This product will no longer be available for ordering.`,
    );

    if (!confirmed) {
      return;
    }

    try {
      setError("");

      await deleteProduct(product.id);

      if (editingProductId === product.id) {
        cancelEditingProduct();
      }

      setSelectedProductIds((current) =>
        current.filter((id) => id !== product.id),
      );

      await loadData(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to deactivate product.",
      );
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  const canUpdateInventory = user.permissions.includes("inventory.update");

  const lowStockItems = inventory.filter(
    (item) => item.availableQuantity <= item.lowStockThreshold,
  );

  const filteredProducts = products.filter((product) => {
    const matchesStore = !filterStoreId || product.storeId === filterStoreId;

    const matchesCategory =
      !filterCategory ||
      product.category?.toLowerCase().includes(filterCategory.toLowerCase());

    const matchesSize =
      !filterSize ||
      product.variants.some((variant) =>
        variant.size?.toLowerCase().includes(filterSize.toLowerCase()),
      );

    const matchesColor =
      !filterColor ||
      product.variants.some((variant) =>
        variant.color?.toLowerCase().includes(filterColor.toLowerCase()),
      );

    const matchesBlocked =
      filterBlocked === "ALL" ||
      (filterBlocked === "BLOCKED" && product.isBlocked) ||
      (filterBlocked === "UNBLOCKED" && !product.isBlocked);

    return (
      matchesStore &&
      matchesCategory &&
      matchesSize &&
      matchesColor &&
      matchesBlocked
    );
  });

  function toggleProductSelection(productId: string) {
    setSelectedProductIds((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId],
    );
  }

  function toggleSelectAllProducts() {
    const visibleIds = filteredProducts.map((product) => product.id);

    const allSelected = visibleIds.every((id) =>
      selectedProductIds.includes(id),
    );

    setSelectedProductIds((current) =>
      allSelected
        ? current.filter((id) => !visibleIds.includes(id))
        : [...new Set([...current, ...visibleIds])],
    );
  }

  function startEditingProduct(product: Product) {
    setEditingProductId(product.id);
    setEditProductName(product.name);
    setEditProductDescription(product.description ?? "");
    setEditProductCategory(product.category ?? "");

    setEditVariants(
      product.variants.map((variant) => ({
        id: variant.id,
        sku: variant.sku,
        barcode: variant.barcode ?? "",
        color: variant.color ?? "",
        size: variant.size ?? "",
        basePrice: variant.basePrice == null ? null : Number(variant.basePrice),
      })),
    );
  }

  function cancelEditingProduct() {
    setEditingProductId(null);
    setEditProductName("");
    setEditProductDescription("");
    setEditProductCategory("");
  }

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
                className={`add-product-toggle ${showProductForm ? "cancel" : ""}`}
                onClick={() => setShowProductForm((current) => !current)}
              >
                {showProductForm ? "Cancel" : "+ Add Product"}
              </button>
            </div>

            {showProductForm && (
              <form onSubmit={handleCreateProduct} className="product-form">
                <div className="product-form-header">
                  <h3>Add New Product</h3>
                  <p>
                    Create a product, assign it to a store, and configure its
                    variants.
                  </p>
                </div>

                {/* Product information */}
                <div className="product-form-section">
                  <h4 className="product-form-section-title">
                    Product Information
                  </h4>

                  <div className="product-form-grid">
                    <div className="product-form-group">
                      <label htmlFor="product-store">Store *</label>
                      <select
                        id="product-store"
                        value={selectedStoreId}
                        onChange={(e) => setSelectedStoreId(e.target.value)}
                        required
                      >
                        <option value="">Select a store</option>
                        {stores
                          .filter((store) => store.status === "ACTIVE")
                          .map((store) => (
                            <option key={store.id} value={store.id}>
                              {store.name} ({store.platform})
                            </option>
                          ))}
                      </select>
                    </div>

                    <div className="product-form-group">
                      <label htmlFor="product-name">Product Name *</label>
                      <input
                        id="product-name"
                        required
                        minLength={2}
                        maxLength={150}
                        value={productName}
                        onChange={(e) => setProductName(e.target.value)}
                        placeholder="e.g. Classic T-Shirt"
                      />
                    </div>

                    <div className="product-form-group">
                      <label htmlFor="product-category">Category</label>
                      <input
                        id="product-category"
                        maxLength={100}
                        value={productCategory}
                        onChange={(e) => setProductCategory(e.target.value)}
                        placeholder="e.g. Clothing"
                      />
                    </div>
                  </div>

                  <div className="product-form-group">
                    <label htmlFor="product-description">Description</label>
                    <textarea
                      id="product-description"
                      maxLength={1000}
                      value={productDescription}
                      onChange={(e) => setProductDescription(e.target.value)}
                      placeholder="Describe your product..."
                    />
                  </div>
                </div>

                {/* Product variants */}
                <div className="product-form-section">
                  <div className="product-variants-header">
                    <div>
                      <h4 className="product-form-section-title">
                        Product Variants
                      </h4>
                      <p>Configure SKUs, barcodes, colors, and sizes.</p>
                    </div>

                    <span className="product-variant-count">
                      {variants.length} variant(s)
                    </span>
                  </div>

                  {variants.map((variant, index) => (
                    <div className="product-variant-card" key={index}>
                      <div className="product-variant-card-header">
                        <strong>Variant {index + 1}</strong>

                        {variants.length > 1 && (
                          <button
                            type="button"
                            className="product-variant-remove"
                            onClick={() => removeVariant(index)}
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="product-form-grid">
                        <div className="product-form-group">
                          <label>SKU *</label>
                          <input
                            required
                            maxLength={100}
                            value={variant.sku}
                            onChange={(e) =>
                              updateVariant(index, "sku", e.target.value)
                            }
                            placeholder="e.g. TSHIRT-BLK-M"
                          />
                        </div>

                        <div className="product-form-group">
                          <label>Barcode</label>
                          <input
                            maxLength={100}
                            value={variant.barcode ?? ""}
                            onChange={(e) =>
                              updateVariant(index, "barcode", e.target.value)
                            }
                            placeholder="Enter barcode"
                          />
                        </div>

                        <div className="product-form-group">
                          <label>Color</label>
                          <input
                            maxLength={50}
                            value={variant.color ?? ""}
                            onChange={(e) =>
                              updateVariant(index, "color", e.target.value)
                            }
                            placeholder="e.g. Black"
                          />
                        </div>

                        <div className="product-form-group">
                          <label>Size</label>
                          <input
                            maxLength={50}
                            value={variant.size ?? ""}
                            onChange={(e) =>
                              updateVariant(index, "size", e.target.value)
                            }
                            placeholder="e.g. M"
                          />
                        </div>
                        <div className="product-form-group">
                          <label>Base Price</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="Base Price"
                            value={variant.basePrice ?? ""}
                            onChange={(e) =>
                              updateVariant(
                                index,
                                "basePrice",
                                e.target.value === ""
                                  ? null
                                  : Number(e.target.value),
                              )
                            }
                          />
                        </div>
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    className="product-add-variant"
                    onClick={addVariant}
                  >
                    + Add Another Variant
                  </button>
                </div>

                {/* Form actions */}
                <div className="product-form-actions">
                  <button
                    type="submit"
                    className="product-form-submit"
                    disabled={savingProduct}
                  >
                    {savingProduct ? "Adding..." : "Add Product"}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        <section className="integration-section">
          <div className="integration-section-heading">
            <h2>Products</h2>
            <span>
              {filteredProducts.length} of {products.length} products
            </span>
            <label
              style={{ display: "flex", alignItems: "center", gap: "8px" }}
            >
              <input
                type="checkbox"
                checked={
                  filteredProducts.length > 0 &&
                  filteredProducts.every((product) =>
                    selectedProductIds.includes(product.id),
                  )
                }
                onChange={toggleSelectAllProducts}
              />
              Select all visible
            </label>
          </div>
          <div className="product-filters">
            <select
              value={filterStoreId}
              onChange={(e) => setFilterStoreId(e.target.value)}
            >
              <option value="">All Stores</option>
              {stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name} ({store.platform})
                </option>
              ))}
            </select>

            <input
              placeholder="Filter by category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
            />

            <input
              placeholder="Filter by size"
              value={filterSize}
              onChange={(e) => setFilterSize(e.target.value)}
            />

            <input
              placeholder="Filter by color"
              value={filterColor}
              onChange={(e) => setFilterColor(e.target.value)}
            />

            <select
              value={filterBlocked}
              onChange={(e) => setFilterBlocked(e.target.value)}
            >
              <option value="ALL">All Products</option>
              <option value="BLOCKED">Blocked</option>
              <option value="UNBLOCKED">Unblocked</option>
            </select>

            <button
              type="button"
              className="product-filter-clear"
              onClick={() => {
                setFilterStoreId("");
                setFilterCategory("");
                setFilterSize("");
                setFilterColor("");
                setFilterBlocked("ALL");
              }}
            >
              Clear Filters
            </button>
          </div>

          {canUpdateInventory && selectedProductIds.length > 0 && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                flexWrap: "wrap",
                marginBottom: "20px",
              }}
            >
              <span>{selectedProductIds.length} product(s) selected</span>

              <button
                type="button"
                onClick={() => void handleBulkProductAction("block")}
              >
                Block Selected
              </button>

              <button
                type="button"
                onClick={() => void handleBulkProductAction("unblock")}
              >
                Unblock Selected
              </button>
            </div>
          )}

          {filteredProducts.length === 0 ? (
            <div className="integration-empty">
              {products.length === 0
                ? "No products registered yet."
                : "No products match the selected filters."}
            </div>
          ) : (
            <div className="integration-store-grid">
              {filteredProducts.map((product) => (
                <div className="integration-store-card" key={product.id}>
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "12px",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedProductIds.includes(product.id)}
                      onChange={() => toggleProductSelection(product.id)}
                    />
                    Select product
                  </label>
                  <h3>{product.name}</h3>

                  <p>
                    Store:{" "}
                    {stores.find((store) => store.id === product.storeId)
                      ?.name ?? "Unknown store"}
                  </p>

                  <p className="integration-platform">
                    {product.category || "Uncategorized"}
                  </p>

                  {product.description && <p>{product.description}</p>}

                  {editingProductId === product.id && canUpdateInventory && (
                    <div className="product-edit-form">
                      <h4>Edit Product Details</h4>
                      <input
                        value={editProductName}
                        onChange={(e) => setEditProductName(e.target.value)}
                        placeholder="Product name"
                      />

                      <textarea
                        value={editProductDescription}
                        onChange={(e) =>
                          setEditProductDescription(e.target.value)
                        }
                        placeholder="Product description"
                        rows={3}
                      />

                      <input
                        value={editProductCategory}
                        onChange={(e) => setEditProductCategory(e.target.value)}
                        placeholder="Product category"
                      />

                      <div className="product-edit-variants">
                        <h4>Edit Product Variants</h4>

                        {editVariants.map((variant, index) => (
                          <div className="product-variant-card" key={index}>
                            <div className="product-variant-card-header">
                              <strong>Variant {index + 1}</strong>

                              {editVariants.length > 1 && (
                                <button
                                  type="button"
                                  className="product-variant-remove"
                                  onClick={() =>
                                    setEditVariants((current) =>
                                      current.filter((_, i) => i !== index),
                                    )
                                  }
                                >
                                  Remove
                                </button>
                              )}
                            </div>

                            <div className="product-form-grid">
                              <div className="product-form-group">
                                <label>SKU</label>
                                <input
                                  value={variant.sku}
                                  onChange={(e) =>
                                    updateEditVariant(
                                      index,
                                      "sku",
                                      e.target.value,
                                    )
                                  }
                                />
                              </div>

                              <div className="product-form-group">
                                <label>Barcode</label>
                                <input
                                  value={variant.barcode ?? ""}
                                  onChange={(e) =>
                                    updateEditVariant(
                                      index,
                                      "barcode",
                                      e.target.value,
                                    )
                                  }
                                />
                              </div>

                              <div className="product-form-group">
                                <label>Color</label>
                                <input
                                  value={variant.color ?? ""}
                                  onChange={(e) =>
                                    updateEditVariant(
                                      index,
                                      "color",
                                      e.target.value,
                                    )
                                  }
                                />
                              </div>

                              <div className="product-form-group">
                                <label>Size</label>
                                <input
                                  value={variant.size ?? ""}
                                  onChange={(e) =>
                                    updateEditVariant(
                                      index,
                                      "size",
                                      e.target.value,
                                    )
                                  }
                                />
                              </div>

                              <div className="product-form-group">
                                <label>Base Price</label>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={variant.basePrice ?? ""}
                                  onChange={(e) =>
                                    updateEditVariant(
                                      index,
                                      "basePrice",
                                      e.target.value === ""
                                        ? null
                                        : Number(e.target.value),
                                    )
                                  }
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                        <button
                          type="button"
                          className="product-add-variant"
                          onClick={() =>
                            setEditVariants((current) => [
                              ...current,
                              {
                                sku: "",
                                barcode: "",
                                color: "",
                                size: "",
                                basePrice: null,
                              },
                            ])
                          }
                        >
                          + Add Another Variant
                        </button>
                      </div>

                      <div className="product-form-actions">
                        <button
                          type="button"
                          className="product-form-submit"
                          onClick={() => void handleUpdateProduct(product.id)}
                        >
                          Save Changes
                        </button>

                        <button
                          type="button"
                          className="product-form-cancel"
                          onClick={cancelEditingProduct}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="integration-store-info">
                    <span>Variants</span>
                    <strong>{product.variants.length}</strong>
                  </div>

                  <div className="integration-store-info">
                    <span>Status</span>
                    <strong>{product.isActive ? "Active" : "Inactive"}</strong>
                  </div>

                  <div className="integration-store-info">
                    <span>Ordering Status</span>
                    <strong>
                      {product.isBlocked ? "Blocked" : "Available"}
                    </strong>
                  </div>

                  <div className="product-actions">
                    {canUpdateInventory && (
                      <>
                        <button
                          type="button"
                          className="product-action-btn product-action-edit"
                          onClick={() => startEditingProduct(product)}
                        >
                          Edit Product
                        </button>

                        <button
                          type="button"
                          className="product-action-btn product-action-delete"
                          onClick={() => void handleDeleteProduct(product)}
                          disabled={!product.isActive}
                        >
                          Delete Product
                        </button>

                        <button
                          type="button"
                          className={`product-action-btn ${
                            product.isBlocked
                              ? "product-action-unblock"
                              : "product-action-block"
                          }`}
                          onClick={() => void handleToggleProductBlock(product)}
                        >
                          {product.isBlocked
                            ? "Unblock Product"
                            : "Block Product"}
                        </button>
                      </>
                    )}
                  </div>

                  {product.variants.map((variant) => (
                    <div key={variant.id}>
                      <div className="integration-store-info">
                        <span>{variant.sku}</span>
                        <strong>
                          {[variant.color, variant.size]
                            .filter(Boolean)
                            .join(" / ") || "Standard"}
                        </strong>
                      </div>

                      <div className="integration-store-info">
                        <span>Base Price</span>
                        <strong>
                          {variant.basePrice != null &&
                          typeof Number(variant.basePrice) === "number" &&
                          Number.isFinite(Number(variant.basePrice))
                            ? Number(variant.basePrice).toFixed(2)
                            : "Not set"}
                        </strong>
                      </div>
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
