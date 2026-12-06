import { useEffect, useState, type FormEvent } from "react";
import { RefreshCw, Store, AlertCircle, Plus } from "lucide-react";

import MainLayout from "../../components/layout/MainLayout";
import type { AuthUser } from "../../types/auth";
import type { PageKey } from "../../components/layout/Sidebar";
import type { IntegrationStore } from "../../types/integration";
import {
  getStores,
  createStore,
  updateStore,
  type CreateStoreInput,
} from "../../services/storeServices";

import type { StorePlatform } from "../../types/integration";

import "./StoresPage.css";
interface StoresPageProps {
  user: AuthUser;
  onLogout: () => void;
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
}

export default function StoresPage({
  user,
  onLogout,
  activePage,
  onNavigate,
}: StoresPageProps) {
  const [stores, setStores] = useState<IntegrationStore[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState<CreateStoreInput>({
    name: "",
    platform: "TRENDYOL",
    externalStoreId: "",
  });
  const [editingStoreId, setEditingStoreId] = useState<string | null>(null);
  const [updatingStatusStoreId, setUpdatingStatusStoreId] = useState<
    string | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  async function loadStores(isRefresh = false) {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await getStores();
      setStores(response.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load stores.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function handleCreateStore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canManageStores) return;

    try {
      setSaving(true);
      setError("");

      const payload: CreateStoreInput = {
        name: formData.name.trim(),
        platform: formData.platform,
        externalStoreId: formData.externalStoreId?.trim() || null,
      };

      if (editingStoreId) {
        const response = await updateStore(editingStoreId, payload);

        setStores((currentStores) =>
          currentStores.map((store) =>
            store.id === editingStoreId ? response.data : store,
          ),
        );
      } else {
        const response = await createStore(payload);

        setStores((currentStores) => [response.data, ...currentStores]);
      }

      setFormData({
        name: "",
        platform: "TRENDYOL",
        externalStoreId: "",
      });

      setEditingStoreId(null);
      setShowCreateForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save store.");
    } finally {
      setSaving(false);
    }
  }

  function handleEditStore(store: IntegrationStore) {
    setEditingStoreId(store.id);
    setFormData({
      name: store.name,
      platform: store.platform,
      externalStoreId: store.externalStoreId ?? "",
    });
    setShowCreateForm(true);
    setError("");
  }

  async function handleStoreStatusChange(store: IntegrationStore) {
    if (!canManageStores) return;

    const nextStatus = store.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";

    try {
      setUpdatingStatusStoreId(store.id);
      setError("");

      const response = await updateStore(store.id, {
        status: nextStatus,
      });

      setStores((currentStores) =>
        currentStores.map((currentStore) =>
          currentStore.id === store.id ? response.data : currentStore,
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update store status.",
      );
    } finally {
      setUpdatingStatusStoreId(null);
    }
  }

  useEffect(() => {
    void loadStores();
  }, []);

  const canManageStores = user.permissions.includes("stores.manage");

  function statusClass(status: string) {
    switch (status) {
      case "ACTIVE":
        return "integration-status-active";
      case "ERROR":
        return "integration-status-error";
      default:
        return "integration-status-pending";
    }
  }

  function formatDate(date: string | null) {
    if (!date) return "Never synced";
    return new Date(date).toLocaleString();
  }

  if (loading) {
    return (
      <MainLayout
        user={user}
        onLogout={onLogout}
        activePage={activePage}
        onNavigate={onNavigate}
      >
        <div className="integration-loading">Loading stores...</div>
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
            <h1>Store Management</h1>
            <p>Manage your connected marketplace accounts.</p>
          </div>

          <div style={{ display: "flex", gap: "10px" }}>
            {canManageStores && (
              <button
                className={`add-action-toggle ${showCreateForm ? "cancel" : ""}`}
                onClick={() => {
                  setEditingStoreId(null);
                  setFormData({
                    name: "",
                    platform: "TRENDYOL",
                    externalStoreId: "",
                  });
                  setShowCreateForm((current) => !current);
                }}
              >
                <Plus size={16} />
                {showCreateForm ? "Close Form" : "Add Store"}
              </button>
            )}

            <button
              className="integration-refresh-button"
              onClick={() => void loadStores(true)}
              disabled={refreshing}
            >
              <RefreshCw size={16} />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        {showCreateForm && canManageStores && (
          <section className="integration-section">
            <div className="integration-section-heading">
              <h2>{editingStoreId ? "Edit Store" : "Add New Store"}</h2>
            </div>

            <form onSubmit={handleCreateStore} className="store-form">
              <div className="store-form-group">
                <label htmlFor="store-name">Store Name</label>
                <input
                  id="store-name"
                  type="text"
                  required
                  maxLength={150}
                  value={formData.name}
                  onChange={(event) =>
                    setFormData((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="e.g. My Trendyol Store"
                />
              </div>

              <div className="store-form-group">
                <label htmlFor="store-platform">Marketplace Platform</label>
                <select
                  id="store-platform"
                  value={formData.platform}
                  onChange={(event) =>
                    setFormData((current) => ({
                      ...current,
                      platform: event.target.value as StorePlatform,
                    }))
                  }
                >
                  <option value="TRENDYOL">Trendyol</option>
                  <option value="HEPSIBURADA">Hepsiburada</option>
                  <option value="OZON">Ozon</option>
                  <option value="SHOPIFY">Shopify</option>
                  <option value="AMAZON">Amazon</option>
                  <option value="PROPRIETARY">Proprietary</option>
                </select>
              </div>

              <div className="store-form-group">
                <label htmlFor="external-store-id">
                  External Store ID (Optional)
                </label>
                <input
                  id="external-store-id"
                  type="text"
                  maxLength={150}
                  value={formData.externalStoreId ?? ""}
                  onChange={(event) =>
                    setFormData((current) => ({
                      ...current,
                      externalStoreId: event.target.value,
                    }))
                  }
                  placeholder="Marketplace account ID"
                />
              </div>

              <button
                type="submit"
                className="store-form-submit"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editingStoreId
                    ? "Save Changes"
                    : "Create Store"}
              </button>
            </form>
          </section>
        )}

        {error && (
          <div className="integration-error">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        <div className="integration-stats">
          <div className="integration-stat-card">
            <Store size={22} />
            <div>
              <span>Total stores</span>
              <strong>{stores.length}</strong>
            </div>
          </div>

          <div className="integration-stat-card">
            <Store size={22} />
            <div>
              <span>Active stores</span>
              <strong>
                {stores.filter((store) => store.status === "ACTIVE").length}
              </strong>
            </div>
          </div>

          <div className="integration-stat-card">
            <AlertCircle size={22} />
            <div>
              <span>Stores with errors</span>
              <strong>
                {stores.filter((store) => store.status === "ERROR").length}
              </strong>
            </div>
          </div>
        </div>

        <section className="integration-section">
          <div className="integration-section-heading">
            <h2>Registered stores</h2>
            <span>{stores.length} stores</span>
          </div>

          {stores.length === 0 ? (
            <div className="integration-empty">No stores registered yet.</div>
          ) : (
            <div className="integration-store-grid">
              {stores.map((store) => (
                <div className="integration-store-card" key={store.id}>
                  <div className="integration-store-top">
                    <div className="integration-platform-icon">
                      <Store size={22} />
                    </div>

                    <span className={statusClass(store.status)}>
                      {store.status}
                    </span>
                  </div>

                  <h3>{store.name}</h3>

                  <p className="integration-platform">{store.platform}</p>

                  <div className="integration-store-info">
                    <span>External store ID</span>
                    <strong>{store.externalStoreId || "Not configured"}</strong>
                  </div>

                  <div className="integration-store-info">
                    <span>Last synchronized</span>
                    <strong>{formatDate(store.lastSyncedAt)}</strong>
                  </div>
                  {canManageStores && (
                    <div className="store-card-actions">
                      <button
                        type="button"
                        className="store-edit-button"
                        onClick={() => handleEditStore(store)}
                      >
                        Edit Store
                      </button>

                      {store.status !== "ERROR" && (
                        <button
                          type="button"
                          className={`store-status-button ${
                            store.status === "ACTIVE"
                              ? "deactivate"
                              : "activate"
                          }`}
                          onClick={() => handleStoreStatusChange(store)}
                          disabled={updatingStatusStoreId === store.id}
                        >
                          {updatingStatusStoreId === store.id
                            ? "Updating..."
                            : store.status === "ACTIVE"
                              ? "Deactivate"
                              : "Activate"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </MainLayout>
  );
}
