import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Package,
  Plus,
  RefreshCw,
  Store,
  X,
  Send,
  ImagePlus,
} from "lucide-react";

import MainLayout from "../../components/layout/MainLayout";
import type { AuthUser } from "../../types/auth";
import type { PageKey } from "../../components/layout/Sidebar";
import type {
  Product,
  CreateProductInput,
  UpdateProductInput,
} from "../../types/product";
import type { IntegrationStore } from "../../types/integration";

import {
  getProducts,
  createProduct,
  updateProduct,
  blockProduct,
  unblockProduct,
  bulkBlockProducts,
  bulkUnblockProducts,
  deleteProduct,
} from "../../services/productServices";

import { getIntegrationStores } from "../../services/integrationServices";
import {
  syncTrendyolProducts,
  syncTrendyolPrices,
  publishTrendyolProduct,
  checkTrendyolProductBatch,
} from "../../services/trendyolServices";

import type {
  TrendyolProductPublishInput,
  TrendyolProductBatchResult,
  TrendyolProductPublishResult,
} from "../../services/trendyolServices";

import "./ProductsPage.css";

interface ProductsPageProps {
  user: AuthUser;
  onLogout: () => void;
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
}

interface VariantDraft {
  id?: string;
  sku: string;
  barcode: string;
  color: string;
  size: string;
  basePrice: string;
}

interface PublishVariantDraft {
  variantId: string;
  sku: string;
  barcode: string;
  listPrice: string;
  attributes: {
    attributeId: string;
    attributeValueId: string;
    customAttributeValue: string;
  }[];
}

interface PublishFormState {
  storeId: string;
  productMainId: string;
  brandId: string;
  categoryId: string;
  vatRate: string;
  images: string[];
  variants: PublishVariantDraft[];
}

const emptyVariant = (): VariantDraft => ({
  sku: "",
  barcode: "",
  color: "",
  size: "",
  basePrice: "",
});

const emptyProductForm = () => ({
  storeId: "",
  name: "",
  category: "",
  description: "",
  variants: [emptyVariant()],
});

const emptyPublishForm = (): PublishFormState => ({
  storeId: "",
  productMainId: "",
  brandId: "",
  categoryId: "",
  vatRate: "20",
  images: [""],
  variants: [],
});

function ProductsPage({
  user,
  onLogout,
  activePage,
  onNavigate,
}: ProductsPageProps) {
  const canReadProducts = user.permissions.includes("inventory.read");
  const canUpdateProducts = user.permissions.includes("inventory.update");
  const canManageMarketplace = user.permissions.includes("stores.manage");

  const [products, setProducts] = useState<Product[]>([]);
  const [stores, setStores] = useState<IntegrationStore[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState(emptyProductForm());

  const [storeFilter, setStoreFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const [variantSkuFilter, setVariantSkuFilter] = useState("");
  const [barcodeFilter, setBarcodeFilter] = useState("");
  const [colorFilter, setColorFilter] = useState("ALL");
  const [sizeFilter, setSizeFilter] = useState("ALL");
  const [minPriceFilter, setMinPriceFilter] = useState("");
  const [maxPriceFilter, setMaxPriceFilter] = useState("");

  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);

  const [showPublishForm, setShowPublishForm] = useState(false);
  const [publishingProduct, setPublishingProduct] = useState<Product | null>(
    null,
  );

  const [publishForm, setPublishForm] =
    useState<PublishFormState>(emptyPublishForm());

  const [publishing, setPublishing] = useState(false);
  const [checkingBatch, setCheckingBatch] = useState(false);

  const [publishResult, setPublishResult] =
    useState<TrendyolProductPublishResult | null>(null);

  const [batchResult, setBatchResult] =
    useState<TrendyolProductBatchResult | null>(null);

  const loadData = useCallback(async () => {
    try {
      setError("");

      const [productsResponse, storesResponse] = await Promise.all([
        getProducts(),
        getIntegrationStores(),
      ]);

      setProducts(productsResponse.data);
      setStores(storesResponse.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load products.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeTrendyolStores = stores.filter(
    (store) => store.platform === "TRENDYOL" && store.status === "ACTIVE",
  );

  const categories = useMemo(
    () =>
      Array.from(
        new Set(
          products
            .map((product) => product.category?.trim())
            .filter((category): category is string => Boolean(category)),
        ),
      ).sort(),
    [products],
  );

  const availableColors = useMemo(
    () =>
      Array.from(
        new Set(
          products
            .flatMap((product) => product.variants)
            .map((variant) => variant.color?.trim())
            .filter((color): color is string => Boolean(color)),
        ),
      ).sort(),
    [products],
  );

  const availableSizes = useMemo(
    () =>
      Array.from(
        new Set(
          products
            .flatMap((product) => product.variants)
            .map((variant) => variant.size?.trim())
            .filter((size): size is string => Boolean(size)),
        ),
      ).sort(),
    [products],
  );

  const filteredVariantMap = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const normalizedSku = variantSkuFilter.trim().toLowerCase();
    const normalizedBarcode = barcodeFilter.trim().toLowerCase();

    const minPrice =
      minPriceFilter.trim() === "" ? null : Number(minPriceFilter);

    const maxPrice =
      maxPriceFilter.trim() === "" ? null : Number(maxPriceFilter);

    const result = new Map<string, Product["variants"]>();

    products.forEach((product) => {
      const matchingVariants = product.variants.filter((variant) => {
        const matchesSku =
          !normalizedSku || variant.sku.toLowerCase().includes(normalizedSku);

        const matchesBarcode =
          !normalizedBarcode ||
          (variant.barcode ?? "").toLowerCase().includes(normalizedBarcode);

        const matchesColor =
          colorFilter === "ALL" ||
          variant.color?.toLowerCase() === colorFilter.toLowerCase();

        const matchesSize =
          sizeFilter === "ALL" ||
          variant.size?.toLowerCase() === sizeFilter.toLowerCase();

        const price = variant.basePrice;

        const matchesMinPrice =
          minPrice === null || (price !== null && price >= minPrice);

        const matchesMaxPrice =
          maxPrice === null || (price !== null && price <= maxPrice);

        return (
          matchesSku &&
          matchesBarcode &&
          matchesColor &&
          matchesSize &&
          matchesMinPrice &&
          matchesMaxPrice
        );
      });

      const matchesStore =
        storeFilter === "ALL" || product.storeId === storeFilter;

      const matchesCategory =
        categoryFilter === "ALL" || product.category === categoryFilter;

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && product.isActive && !product.isBlocked) ||
        (statusFilter === "BLOCKED" && product.isBlocked) ||
        (statusFilter === "INACTIVE" && !product.isActive);

      const matchesSearch =
        !normalizedSearch ||
        product.name.toLowerCase().includes(normalizedSearch) ||
        matchingVariants.some(
          (variant) =>
            variant.sku.toLowerCase().includes(normalizedSearch) ||
            (variant.barcode ?? "").toLowerCase().includes(normalizedSearch),
        );

      if (
        matchesStore &&
        matchesCategory &&
        matchesStatus &&
        matchesSearch &&
        matchingVariants.length > 0
      ) {
        result.set(product.id, matchingVariants);
      }
    });

    return result;
  }, [
    products,
    search,
    variantSkuFilter,
    barcodeFilter,
    colorFilter,
    sizeFilter,
    minPriceFilter,
    maxPriceFilter,
    storeFilter,
    categoryFilter,
    statusFilter,
  ]);

  const filteredProducts = useMemo(
    () => products.filter((product) => filteredVariantMap.has(product.id)),
    [products, filteredVariantMap],
  );

  const activeCount = products.filter(
    (product) => product.isActive && !product.isBlocked,
  ).length;

  const blockedCount = products.filter((product) => product.isBlocked).length;

  const totalVariants = products.reduce(
    (total, product) => total + product.variants.length,
    0,
  );

  function resetForm() {
    setForm(emptyProductForm());
    setEditingProduct(null);
    setShowForm(false);
  }

  function openCreateForm() {
    setError("");
    setMessage("");
    setEditingProduct(null);
    setForm({
      ...emptyProductForm(),
      storeId: storeFilter !== "ALL" ? storeFilter : "",
    });
    setShowForm(true);
  }

  function openEditForm(product: Product) {
    setError("");
    setMessage("");
    setEditingProduct(product);

    setForm({
      storeId: product.storeId,
      name: product.name,
      category: product.category ?? "",
      description: product.description ?? "",
      variants:
        product.variants.length > 0
          ? product.variants.map((variant) => ({
              id: variant.id,
              sku: variant.sku,
              barcode: variant.barcode ?? "",
              color: variant.color ?? "",
              size: variant.size ?? "",
              basePrice:
                variant.basePrice === null ? "" : String(variant.basePrice),
            }))
          : [emptyVariant()],
    });

    setShowForm(true);
  }

  function updateVariant(
    index: number,
    field: keyof VariantDraft,
    value: string,
  ) {
    setForm((current) => ({
      ...current,
      variants: current.variants.map((variant, variantIndex) =>
        variantIndex === index ? { ...variant, [field]: value } : variant,
      ),
    }));
  }

  function addVariant() {
    setForm((current) => ({
      ...current,
      variants: [...current.variants, emptyVariant()],
    }));
  }

  function removeVariant(index: number) {
    setForm((current) => ({
      ...current,
      variants:
        current.variants.length > 1
          ? current.variants.filter((_, variantIndex) => variantIndex !== index)
          : current.variants,
    }));
  }

  function buildVariantPayload() {
    return form.variants.map((variant) => {
      const parsedPrice =
        variant.basePrice.trim() === "" ? null : Number(variant.basePrice);

      return {
        ...(variant.id ? { id: variant.id } : {}),
        sku: variant.sku.trim(),
        barcode: variant.barcode.trim() || null,
        color: variant.color.trim() || null,
        size: variant.size.trim() || null,
        basePrice: parsedPrice,
      };
    });
  }

  async function handleSaveProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canUpdateProducts) {
      setError("You do not have permission to manage products.");
      return;
    }

    if (!form.name.trim()) {
      setError("Product name is required.");
      return;
    }

    if (!editingProduct && !form.storeId) {
      setError("Please select a store for this product.");
      return;
    }

    if (form.variants.some((variant) => !variant.sku.trim())) {
      setError("Every variant must have a SKU.");
      return;
    }

    const invalidPrice = form.variants.some((variant) => {
      if (!variant.basePrice.trim()) return true;

      const price = Number(variant.basePrice);

      return !Number.isFinite(price) || price <= 0;
    });

    if (invalidPrice) {
      setError("Every variant must have a valid positive base price.");
      return;
    }

    const variants = buildVariantPayload();

    try {
      setSaving(true);
      setError("");
      setMessage("");

      if (editingProduct) {
        const payload: UpdateProductInput = {
          name: form.name.trim(),
          category: form.category.trim() || null,
          description: form.description.trim() || null,
          variants,
        };

        await updateProduct(editingProduct.id, payload);
        setMessage("Product updated successfully.");
      } else {
        const payload: CreateProductInput = {
          storeId: form.storeId,
          name: form.name.trim(),
          category: form.category.trim() || null,
          description: form.description.trim() || null,
          variants,
        };

        await createProduct(payload);
        setMessage("Product created successfully.");
      }

      resetForm();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save product.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleBlock(product: Product) {
    if (!canUpdateProducts) return;

    try {
      setError("");
      setMessage("");

      if (product.isBlocked) {
        await unblockProduct(product.id);
        setMessage(`${product.name} was unblocked.`);
      } else {
        const reason = window.prompt(
          `Enter a reason for blocking "${product.name}" (optional):`,
        );

        if (reason === null) return;

        await blockProduct(product.id, reason.trim() || undefined);
        setMessage(`${product.name} was blocked.`);
      }

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update product.",
      );
    }
  }

  async function handleBulkAction(action: "BLOCK" | "UNBLOCK") {
    if (!canUpdateProducts || selectedProductIds.length === 0) return;

    let reason: string | undefined;

    if (action === "BLOCK") {
      const enteredReason = window.prompt(
        "Enter a reason for blocking the selected products (optional):",
      );

      if (enteredReason === null) return;

      reason = enteredReason.trim() || undefined;
    }

    try {
      setError("");
      setMessage("");

      if (action === "BLOCK") {
        await bulkBlockProducts(selectedProductIds, reason);
        setMessage(`${selectedProductIds.length} products blocked.`);
      } else {
        await bulkUnblockProducts(selectedProductIds);
        setMessage(`${selectedProductIds.length} products unblocked.`);
      }

      setSelectedProductIds([]);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Bulk product action failed.",
      );
    }
  }

  async function handleDeactivate(product: Product) {
    if (!canUpdateProducts) return;

    const confirmed = window.confirm(
      `Are you sure you want to deactivate "${product.name}"?`,
    );

    if (!confirmed) return;

    try {
      setError("");
      setMessage("");

      await deleteProduct(product.id);
      setMessage(`${product.name} was deactivated.`);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to deactivate product.",
      );
    }
  }

  function toggleProductSelection(productId: string) {
    setSelectedProductIds((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId],
    );
  }

  function toggleSelectAll() {
    const visibleIds = filteredProducts.map((product) => product.id);
    const allVisibleSelected =
      visibleIds.length > 0 &&
      visibleIds.every((id) => selectedProductIds.includes(id));

    setSelectedProductIds((current) =>
      allVisibleSelected
        ? current.filter((id) => !visibleIds.includes(id))
        : Array.from(new Set([...current, ...visibleIds])),
    );
  }

  async function handleRefresh() {
    setRefreshing(true);
    await loadData();
  }

  async function handleTrendyolProductSync() {
    if (!canManageMarketplace) return;

    const trendyolStore = stores.find(
      (store) => store.platform === "TRENDYOL" && store.status === "ACTIVE",
    );

    if (!trendyolStore) {
      setError("No active Trendyol store is available for synchronization.");
      return;
    }

    try {
      setSyncing(true);
      setError("");
      setMessage("");

      await syncTrendyolProducts(trendyolStore.id);

      try {
        await syncTrendyolPrices(trendyolStore.id);
      } catch (err) {
        setError(
          `Product synchronization succeeded, but price synchronization failed: ${
            err instanceof Error ? err.message : "Unknown error"
          }`,
        );
        await loadData();
        return;
      }

      setMessage("Trendyol products and prices synchronized successfully.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Trendyol product synchronization failed.",
      );
    } finally {
      setSyncing(false);
    }
  }

  const openPublishForm = (product: Product) => {
    const activeVariants = product.variants.filter(
      (variant) => variant.isActive,
    );

    setPublishingProduct(product);
    setPublishForm({
      ...emptyPublishForm(),
      storeId: product.storeId,
      variants: activeVariants.map((variant) => ({
        variantId: variant.id,
        sku: variant.sku,
        barcode: variant.barcode ?? "",
        listPrice: String(variant.basePrice ?? ""),
        attributes: [],
      })),
    });

    setPublishResult(null);
    setBatchResult(null);
    setShowPublishForm(true);
  };

  const closePublishForm = () => {
    if (publishing || checkingBatch) return;

    setShowPublishForm(false);
    setPublishingProduct(null);
    setPublishForm(emptyPublishForm());
    setPublishResult(null);
    setBatchResult(null);
  };

  const updatePublishVariantPrice = (variantId: string, listPrice: string) => {
    setPublishForm((current) => ({
      ...current,
      variants: current.variants.map((variant) =>
        variant.variantId === variantId ? { ...variant, listPrice } : variant,
      ),
    }));
  };

  const updatePublishImage = (index: number, url: string) => {
    setPublishForm((current) => ({
      ...current,
      images: current.images.map((image, imageIndex) =>
        imageIndex === index ? url : image,
      ),
    }));
  };

  const addPublishImage = () => {
    setPublishForm((current) => {
      if (current.images.length >= 8) return current;

      return {
        ...current,
        images: [...current.images, ""],
      };
    });
  };

  const removePublishImage = (index: number) => {
    setPublishForm((current) => ({
      ...current,
      images: current.images.filter((_, imageIndex) => imageIndex !== index),
    }));
  };

  const addPublishAttribute = (variantId: string) => {
    setPublishForm((current) => ({
      ...current,
      variants: current.variants.map((variant) =>
        variant.variantId === variantId
          ? {
              ...variant,
              attributes: [
                ...variant.attributes,
                {
                  attributeId: "",
                  attributeValueId: "",
                  customAttributeValue: "",
                },
              ],
            }
          : variant,
      ),
    }));
  };

  const updatePublishAttribute = (
    variantId: string,
    attributeIndex: number,
    field: "attributeId" | "attributeValueId" | "customAttributeValue",
    value: string,
  ) => {
    setPublishForm((current) => ({
      ...current,
      variants: current.variants.map((variant) =>
        variant.variantId === variantId
          ? {
              ...variant,
              attributes: variant.attributes.map((attribute, index) =>
                index === attributeIndex
                  ? { ...attribute, [field]: value }
                  : attribute,
              ),
            }
          : variant,
      ),
    }));
  };

  const removePublishAttribute = (
    variantId: string,
    attributeIndex: number,
  ) => {
    setPublishForm((current) => ({
      ...current,
      variants: current.variants.map((variant) =>
        variant.variantId === variantId
          ? {
              ...variant,
              attributes: variant.attributes.filter(
                (_, index) => index !== attributeIndex,
              ),
            }
          : variant,
      ),
    }));
  };

  const handleCheckPublishBatch = async () => {
    if (!publishResult) return;

    try {
      setCheckingBatch(true);

      const response = await checkTrendyolProductBatch(
        publishResult.storeId,
        publishResult.listingId,
      );

      setBatchResult(response.data);
    } catch (error) {
      console.error("Failed to check Trendyol product batch:", error);
      setError(
        error instanceof Error
          ? error.message
          : "Failed to check publishing status.",
      );
    } finally {
      setCheckingBatch(false);
    }
  };

  const validatePublishForm = (): string | null => {
    if (!publishingProduct) {
      return "No product selected.";
    }

    if (!publishingProduct.isActive || publishingProduct.isBlocked) {
      return "Only active, unblocked products can be published.";
    }

    const selectedStore = stores.find(
      (store) =>
        store.id === publishForm.storeId &&
        store.id === publishingProduct.storeId &&
        store.platform === "TRENDYOL" &&
        store.status === "ACTIVE",
    );

    if (!selectedStore) {
      return "An active Trendyol store assigned to this product is required.";
    }

    const productMainId = publishForm.productMainId.trim();

    if (!productMainId || productMainId.length > 100) {
      return "Product Main ID must contain between 1 and 100 characters.";
    }

    const brandId = Number(publishForm.brandId);
    const categoryId = Number(publishForm.categoryId);
    const vatRate = Number(publishForm.vatRate);

    if (!Number.isInteger(brandId) || brandId <= 0) {
      return "Brand ID must be a positive integer.";
    }

    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return "Category ID must be a positive integer.";
    }

    if (!Number.isInteger(vatRate) || vatRate < 0 || vatRate > 100) {
      return "VAT rate must be an integer between 0 and 100.";
    }

    const images = publishForm.images.map((url) => url.trim()).filter(Boolean);

    if (images.length < 1 || images.length > 8) {
      return "Add between 1 and 8 product images.";
    }

    if (
      images.some((url) => {
        try {
          return new URL(url).protocol !== "https:";
        } catch {
          return true;
        }
      })
    ) {
      return "Every product image must use a valid HTTPS URL.";
    }

    const activeVariants = publishingProduct.variants.filter(
      (variant) => variant.isActive,
    );

    if (activeVariants.length === 0) {
      return "The product must have at least one active variant.";
    }

    if (publishForm.variants.length !== activeVariants.length) {
      return "All active product variants must be included.";
    }

    for (const variant of publishForm.variants) {
      const sourceVariant = activeVariants.find(
        (item) => item.id === variant.variantId,
      );

      if (!sourceVariant) {
        return "An invalid product variant was selected.";
      }

      if (!variant.barcode.trim()) {
        return `Barcode is required for SKU ${variant.sku}.`;
      }

      const listPrice = Number(variant.listPrice);

      if (!Number.isFinite(listPrice) || listPrice <= 0) {
        return `Enter a valid positive list price for SKU ${variant.sku}.`;
      }

      for (const attribute of variant.attributes) {
        const attributeId = Number(attribute.attributeId);
        const valueId = Number(attribute.attributeValueId);
        const customValue = attribute.customAttributeValue.trim();

        if (!Number.isInteger(attributeId) || attributeId <= 0) {
          return `Enter a valid attribute ID for SKU ${variant.sku}.`;
        }

        const hasValueId =
          attribute.attributeValueId.trim() !== "" &&
          Number.isInteger(valueId) &&
          valueId > 0;

        const hasCustomValue = customValue.length > 0;

        if (hasValueId === hasCustomValue) {
          return `For each attribute of SKU ${variant.sku}, provide either a valid value ID or a custom value, not both.`;
        }
      }
    }

    return null;
  };

  const handlePublishProduct = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    const validationError = validatePublishForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    if (!publishingProduct) return;

    try {
      setPublishing(true);
      setError("");

      const input: TrendyolProductPublishInput = {
        storeId: publishForm.storeId,
        productId: publishingProduct.id,
        productMainId: publishForm.productMainId.trim(),
        brandId: Number(publishForm.brandId),
        categoryId: Number(publishForm.categoryId),
        vatRate: Number(publishForm.vatRate),
        images: publishForm.images
          .map((url) => url.trim())
          .filter(Boolean)
          .map((url) => ({ url })),
        variants: publishForm.variants.map((variant) => ({
          variantId: variant.variantId,
          listPrice: Number(variant.listPrice),
          attributes: variant.attributes.map((attribute) => {
            const attributeId = Number(attribute.attributeId);
            const valueId = Number(attribute.attributeValueId);

            return {
              attributeId,
              ...(attribute.attributeValueId.trim() !== ""
                ? { attributeValueId: valueId }
                : {
                    customAttributeValue: attribute.customAttributeValue.trim(),
                  }),
            };
          }),
        })),
      };

      const response = await publishTrendyolProduct(input);

      setPublishResult(response.data);
      setBatchResult(null);
    } catch (error) {
      console.error("Failed to publish Trendyol product:", error);

      setError(
        error instanceof Error
          ? error.message
          : "Failed to submit product publishing request.",
      );
    } finally {
      setPublishing(false);
    }
  };

  if (!canReadProducts) {
    return (
      <MainLayout
        user={user}
        onLogout={onLogout}
        activePage={activePage}
        onNavigate={onNavigate}
      >
        <div className="products-page">
          <div className="products-alert products-alert-error">
            <AlertCircle size={18} />
            You do not have permission to view products.
          </div>
        </div>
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
      <div className="products-page">
        <div className="products-header">
          <div>
            <h1>Products</h1>
            <p>
              Manage your central catalog, product variants, and marketplace
              operations.
            </p>
          </div>

          <div className="products-header-actions">
            <button
              type="button"
              className="products-button products-button-secondary"
              onClick={handleRefresh}
              disabled={refreshing || loading}
            >
              <RefreshCw size={16} />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>

            {canUpdateProducts && (
              <button
                type="button"
                className="products-button products-button-primary"
                onClick={openCreateForm}
              >
                <Plus size={17} />
                Add product
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="products-alert products-alert-error">
            <AlertCircle size={18} />
            <span>{error}</span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setError("")}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {message && (
          <div className="products-alert products-alert-success">
            <CheckCircle2 size={18} />
            <span>{message}</span>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setMessage("")}
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="products-stats">
          <div className="products-stat-card">
            <Package size={21} />
            <div>
              <span>Total products</span>
              <strong>{products.length}</strong>
            </div>
          </div>

          <div className="products-stat-card">
            <CheckCircle2 size={21} />
            <div>
              <span>Active products</span>
              <strong>{activeCount}</strong>
            </div>
          </div>

          <div className="products-stat-card">
            <AlertCircle size={21} />
            <div>
              <span>Blocked products</span>
              <strong>{blockedCount}</strong>
            </div>
          </div>

          <div className="products-stat-card">
            <Package size={21} />
            <div>
              <span>Total variants</span>
              <strong>{totalVariants}</strong>
            </div>
          </div>
        </div>

        {canManageMarketplace && (
          <section className="products-sync-section">
            <div className="products-sync-info">
              <div className="products-sync-icon">
                <Store size={21} />
              </div>
              <div>
                <h2>Trendyol product synchronization</h2>
                <p>
                  Import product information from your connected Trendyol
                  integration.
                </p>
                <span>
                  {activeTrendyolStores.length} active Trendyol store(s)
                </span>
              </div>
            </div>

            <button
              type="button"
              className="products-button products-button-primary"
              onClick={handleTrendyolProductSync}
              disabled={syncing || activeTrendyolStores.length === 0}
            >
              <RefreshCw size={16} />
              {syncing ? "Synchronizing..." : "Sync products & prices"}
            </button>
          </section>
        )}

        <section className="products-list-section">
          <div className="products-section-heading">
            <div>
              <h2>Product catalog</h2>
              <p>{filteredProducts.length} matching product(s)</p>
            </div>
          </div>

          <div className="products-filters">
            <input
              type="search"
              placeholder="Search product name..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <select
              value={storeFilter}
              onChange={(event) => setStoreFilter(event.target.value)}
            >
              <option value="ALL">All stores</option>
              {stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="ALL">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="BLOCKED">Blocked</option>
              <option value="INACTIVE">Inactive</option>
            </select>

            <input
              type="search"
              placeholder="Filter by SKU..."
              value={variantSkuFilter}
              onChange={(event) => setVariantSkuFilter(event.target.value)}
            />

            <input
              type="search"
              placeholder="Filter by barcode..."
              value={barcodeFilter}
              onChange={(event) => setBarcodeFilter(event.target.value)}
            />

            <select
              value={colorFilter}
              onChange={(event) => setColorFilter(event.target.value)}
            >
              <option value="ALL">All colors</option>
              {availableColors.map((color) => (
                <option key={color} value={color}>
                  {color}
                </option>
              ))}
            </select>

            <select
              value={sizeFilter}
              onChange={(event) => setSizeFilter(event.target.value)}
            >
              <option value="ALL">All sizes</option>
              {availableSizes.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>

            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="Minimum price"
              value={minPriceFilter}
              onChange={(event) => setMinPriceFilter(event.target.value)}
            />

            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="Maximum price"
              value={maxPriceFilter}
              onChange={(event) => setMaxPriceFilter(event.target.value)}
            />

            <button
              type="button"
              className="products-button products-button-secondary"
              onClick={() => {
                setSearch("");
                setStoreFilter("ALL");
                setCategoryFilter("ALL");
                setStatusFilter("ALL");
                setVariantSkuFilter("");
                setBarcodeFilter("");
                setColorFilter("ALL");
                setSizeFilter("ALL");
                setMinPriceFilter("");
                setMaxPriceFilter("");
              }}
            >
              Clear filters
            </button>
          </div>

          {canUpdateProducts && selectedProductIds.length > 0 && (
            <div className="products-bulk-actions">
              <span>{selectedProductIds.length} selected</span>
              <button
                type="button"
                className="products-button products-button-danger"
                onClick={() => handleBulkAction("BLOCK")}
              >
                Block selected
              </button>
              <button
                type="button"
                className="products-button products-button-secondary"
                onClick={() => handleBulkAction("UNBLOCK")}
              >
                Unblock selected
              </button>
            </div>
          )}

          {loading ? (
            <div className="products-empty">Loading products...</div>
          ) : filteredProducts.length === 0 ? (
            <div className="products-empty">
              No products match the selected filters.
            </div>
          ) : (
            <div className="products-table-wrapper">
              <table className="products-table">
                <thead>
                  <tr>
                    {canUpdateProducts && (
                      <th>
                        <input
                          type="checkbox"
                          aria-label="Select all visible products"
                          checked={
                            filteredProducts.length > 0 &&
                            filteredProducts.every((product) =>
                              selectedProductIds.includes(product.id),
                            )
                          }
                          onChange={toggleSelectAll}
                        />
                      </th>
                    )}
                    <th>Product</th>
                    <th>Category</th>
                    <th>Variants</th>
                    <th>Store</th>
                    <th>Status</th>
                    {canUpdateProducts && <th>Actions</th>}
                  </tr>
                </thead>

                <tbody>
                  {filteredProducts.map((product) => {
                    const store = stores.find(
                      (item) => item.id === product.storeId,
                    );

                    return (
                      <tr key={product.id}>
                        {canUpdateProducts && (
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Select ${product.name}`}
                              checked={selectedProductIds.includes(product.id)}
                              onChange={() =>
                                toggleProductSelection(product.id)
                              }
                            />
                          </td>
                        )}

                        <td>
                          <strong>{product.name}</strong>
                          <small>
                            {product.description || "No description"}
                          </small>
                        </td>

                        <td>{product.category || "Uncategorized"}</td>

                        <td>
                          {filteredVariantMap.get(product.id)?.length ?? 0}
                          {filteredVariantMap.get(product.id)?.length !==
                            product.variants.length &&
                            ` / ${product.variants.length}`}
                        </td>

                        <td>{store?.name || "Unknown store"}</td>

                        <td>
                          <span
                            className={`products-status ${
                              product.isBlocked
                                ? "blocked"
                                : product.isActive
                                  ? "active"
                                  : "inactive"
                            }`}
                          >
                            {product.isBlocked
                              ? "Blocked"
                              : product.isActive
                                ? "Active"
                                : "Inactive"}
                          </span>
                        </td>

                        {canUpdateProducts && (
                          <td>
                            <div className="products-row-actions">
                              <button
                                type="button"
                                className="products-action-button"
                                onClick={() => openEditForm(product)}
                              >
                                Edit
                              </button>

                              <button
                                type="button"
                                className="products-action-button"
                                onClick={() => handleToggleBlock(product)}
                              >
                                {product.isBlocked ? "Unblock" : "Block"}
                              </button>

                              {product.isActive && (
                                <button
                                  type="button"
                                  className="products-action-button products-action-danger"
                                  onClick={() => handleDeactivate(product)}
                                >
                                  Deactivate
                                </button>
                              )}
                              {canManageMarketplace && (
                                <button
                                  type="button"
                                  className="products-button products-button-primary"
                                  disabled={
                                    !product.isActive ||
                                    product.isBlocked ||
                                    !stores.some(
                                      (store) =>
                                        store.id === product.storeId &&
                                        store.platform === "TRENDYOL" &&
                                        store.status === "ACTIVE",
                                    ) ||
                                    !product.variants.some(
                                      (variant) => variant.isActive,
                                    )
                                  }
                                  onClick={() => openPublishForm(product)}
                                  title="Publish this product to Trendyol"
                                >
                                  <Send size={16} />
                                  Publish
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {showForm && (
          <div className="products-modal-backdrop">
            <section
              className="products-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="products-form-title"
            >
              <div className="products-modal-header">
                <div>
                  <h2 id="products-form-title">
                    {editingProduct ? "Edit product" : "Create product"}
                  </h2>
                  <p>Enter product information and configure its variants.</p>
                </div>

                <button
                  type="button"
                  className="products-modal-close"
                  onClick={resetForm}
                  disabled={saving}
                  aria-label="Close product form"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSaveProduct}>
                <div className="products-form-grid">
                  {!editingProduct && (
                    <label>
                      Store
                      <select
                        required
                        value={form.storeId}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            storeId: event.target.value,
                          }))
                        }
                      >
                        <option value="">Select store</option>
                        {stores.map((store) => (
                          <option key={store.id} value={store.id}>
                            {store.name} ({store.platform})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label>
                    Product name
                    <input
                      required
                      value={form.name}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          name: event.target.value,
                        }))
                      }
                      placeholder="Product name"
                    />
                  </label>

                  <label>
                    Category
                    <input
                      value={form.category}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          category: event.target.value,
                        }))
                      }
                      placeholder="Category"
                    />
                  </label>

                  <label className="products-form-full">
                    Description
                    <textarea
                      rows={3}
                      value={form.description}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          description: event.target.value,
                        }))
                      }
                      placeholder="Product description"
                    />
                  </label>
                </div>

                <div className="products-variants-heading">
                  <div>
                    <h3>Product variants</h3>
                    <p>Each variant must have a unique SKU.</p>
                  </div>

                  <button
                    type="button"
                    className="products-button products-button-secondary"
                    onClick={addVariant}
                  >
                    <Plus size={15} />
                    Add variant
                  </button>
                </div>

                <div className="products-variant-list">
                  {form.variants.map((variant, index) => (
                    <div
                      className="products-variant-card"
                      key={variant.id ?? index}
                    >
                      <div className="products-variant-title">
                        <strong>Variant {index + 1}</strong>
                        <button
                          type="button"
                          onClick={() => removeVariant(index)}
                          disabled={form.variants.length === 1}
                          aria-label={`Remove variant ${index + 1}`}
                        >
                          <X size={16} />
                        </button>
                      </div>

                      <div className="products-form-grid">
                        <label>
                          SKU *
                          <input
                            required
                            value={variant.sku}
                            onChange={(event) =>
                              updateVariant(index, "sku", event.target.value)
                            }
                            placeholder="SKU"
                          />
                        </label>

                        <label>
                          Barcode
                          <input
                            value={variant.barcode}
                            onChange={(event) =>
                              updateVariant(
                                index,
                                "barcode",
                                event.target.value,
                              )
                            }
                            placeholder="Barcode"
                          />
                        </label>

                        <label>
                          Color
                          <input
                            value={variant.color}
                            onChange={(event) =>
                              updateVariant(index, "color", event.target.value)
                            }
                            placeholder="Color"
                          />
                        </label>

                        <label>
                          Size
                          <input
                            value={variant.size}
                            onChange={(event) =>
                              updateVariant(index, "size", event.target.value)
                            }
                            placeholder="Size"
                          />
                        </label>

                        <label>
                          Base price *
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            required
                            value={variant.basePrice}
                            onChange={(event) =>
                              updateVariant(
                                index,
                                "basePrice",
                                event.target.value,
                              )
                            }
                            placeholder="0.00"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="products-modal-actions">
                  <button
                    type="button"
                    className="products-button products-button-secondary"
                    onClick={resetForm}
                    disabled={saving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="products-button products-button-primary"
                    disabled={saving}
                  >
                    {saving
                      ? "Saving..."
                      : editingProduct
                        ? "Save changes"
                        : "Create product"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
      </div>
      {showPublishForm && publishingProduct && (
        <div className="products-modal-backdrop">
          <div className="products-modal products-publish-modal">
            <div className="products-modal-header">
              <div>
                <h2>Publish to Trendyol</h2>
                <p>{publishingProduct.name}</p>
              </div>

              <button
                type="button"
                className="products-icon-button"
                onClick={closePublishForm}
                disabled={publishing || checkingBatch}
              >
                <X size={20} />
              </button>
            </div>

            {publishResult ? (
              <div className="products-publish-result">
                <div className="products-alert products-alert-success">
                  <CheckCircle2 size={18} />
                  <span>{publishResult.message}</span>
                </div>

                <p>**Listing ID:** {publishResult.listingId}</p>
                <p>**Batch Request ID:** {publishResult.batchRequestId}</p>
                <p>**Submission status:** {publishResult.status}</p>

                <button
                  type="button"
                  className="products-button products-button-primary"
                  onClick={handleCheckPublishBatch}
                  disabled={checkingBatch}
                >
                  <RefreshCw
                    size={16}
                    className={checkingBatch ? "products-spinning" : ""}
                  />
                  {checkingBatch ? "Checking..." : "Check publishing status"}
                </button>

                {batchResult && (
                  <div className="products-batch-result">
                    <h3>Publishing batch status: {batchResult.status}</h3>

                    <div className="products-batch-stats">
                      <div>
                        <strong>{batchResult.totalFetched}</strong>
                        <span>Fetched</span>
                      </div>
                      <div>
                        <strong>{batchResult.totalProcessed}</strong>
                        <span>Processed</span>
                      </div>
                      <div>
                        <strong>{batchResult.totalFailed}</strong>
                        <span>Failed</span>
                      </div>
                      <div>
                        <strong>{batchResult.pendingItems}</strong>
                        <span>Pending</span>
                      </div>
                    </div>

                    {batchResult.failureDetails.length > 0 && (
                      <div className="products-publish-failures">
                        <h4>Failure details</h4>

                        {batchResult.failureDetails.map((failure, index) => (
                          <div key={`${failure.barcode ?? "unknown"}-${index}`}>
                            <strong>Barcode:</strong>{" "}
                            {failure.barcode ?? "Unknown"}
                            <p>
                              <strong>Status:</strong> {failure.status}
                            </p>
                            {failure.failureReasons.map(
                              (reason, reasonIndex) => (
                                <p key={reasonIndex}>
                                  {typeof reason === "string"
                                    ? reason
                                    : JSON.stringify(reason)}
                                </p>
                              ),
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handlePublishProduct}>
                <div className="products-form-grid">
                  <label>
                    Product Main ID
                    <input
                      value={publishForm.productMainId}
                      onChange={(event) =>
                        setPublishForm((current) => ({
                          ...current,
                          productMainId: event.target.value,
                        }))
                      }
                      maxLength={100}
                      required
                    />
                  </label>

                  <label>
                    Brand ID
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={publishForm.brandId}
                      onChange={(event) =>
                        setPublishForm((current) => ({
                          ...current,
                          brandId: event.target.value,
                        }))
                      }
                      required
                    />
                  </label>

                  <label>
                    Category ID
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={publishForm.categoryId}
                      onChange={(event) =>
                        setPublishForm((current) => ({
                          ...current,
                          categoryId: event.target.value,
                        }))
                      }
                      required
                    />
                  </label>

                  <label>
                    VAT Rate
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      value={publishForm.vatRate}
                      onChange={(event) =>
                        setPublishForm((current) => ({
                          ...current,
                          vatRate: event.target.value,
                        }))
                      }
                      required
                    />
                  </label>
                </div>

                <section className="products-publish-section">
                  <div className="products-publish-section-header">
                    <h3>Product images</h3>
                    <button
                      type="button"
                      className="products-button products-button-secondary"
                      onClick={addPublishImage}
                      disabled={publishForm.images.length >= 8}
                    >
                      <ImagePlus size={16} />
                      Add image
                    </button>
                  </div>

                  {publishForm.images.map((image, index) => (
                    <div className="products-publish-image-row" key={index}>
                      <input
                        type="url"
                        placeholder="https://example.com/image.jpg"
                        value={image}
                        onChange={(event) =>
                          updatePublishImage(index, event.target.value)
                        }
                        required
                      />

                      <button
                        type="button"
                        className="products-icon-button"
                        onClick={() => removePublishImage(index)}
                        disabled={publishForm.images.length <= 1}
                        aria-label="Remove image"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                </section>

                <section className="products-publish-section">
                  <h3>Product variants</h3>

                  {publishForm.variants.map((variant) => (
                    <div
                      className="products-variant-card"
                      key={variant.variantId}
                    >
                      <div className="products-publish-variant-heading">
                        <strong>{variant.sku}</strong>
                        <span>{variant.barcode}</span>
                      </div>

                      <label>
                        List price
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={variant.listPrice}
                          onChange={(event) =>
                            updatePublishVariantPrice(
                              variant.variantId,
                              event.target.value,
                            )
                          }
                          required
                        />
                      </label>

                      <div className="products-publish-section-header">
                        <h4>Attributes</h4>
                        <button
                          type="button"
                          className="products-button products-button-secondary"
                          onClick={() => addPublishAttribute(variant.variantId)}
                        >
                          <Plus size={15} />
                          Add attribute
                        </button>
                      </div>

                      {variant.attributes.map((attribute, index) => (
                        <div className="products-publish-attribute" key={index}>
                          <label>
                            Attribute ID
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={attribute.attributeId}
                              onChange={(event) =>
                                updatePublishAttribute(
                                  variant.variantId,
                                  index,
                                  "attributeId",
                                  event.target.value,
                                )
                              }
                            />
                          </label>

                          <label>
                            Attribute Value ID
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={attribute.attributeValueId}
                              disabled={!!attribute.customAttributeValue}
                              onChange={(event) =>
                                updatePublishAttribute(
                                  variant.variantId,
                                  index,
                                  "attributeValueId",
                                  event.target.value,
                                )
                              }
                            />
                          </label>

                          <label>
                            Custom Attribute Value
                            <input
                              value={attribute.customAttributeValue}
                              disabled={!!attribute.attributeValueId}
                              onChange={(event) =>
                                updatePublishAttribute(
                                  variant.variantId,
                                  index,
                                  "customAttributeValue",
                                  event.target.value,
                                )
                              }
                            />
                          </label>

                          <button
                            type="button"
                            className="products-button products-button-danger"
                            onClick={() =>
                              removePublishAttribute(variant.variantId, index)
                            }
                          >
                            Remove attribute
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}
                </section>

                <div className="products-modal-actions">
                  <button
                    type="button"
                    className="products-button products-button-secondary"
                    onClick={closePublishForm}
                    disabled={publishing}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="products-button products-button-primary"
                    disabled={publishing}
                  >
                    <Send size={16} />
                    {publishing ? "Submitting..." : "Submit to Trendyol"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </MainLayout>
  );
}

export default ProductsPage;
