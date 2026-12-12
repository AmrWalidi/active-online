import { useEffect, useState } from "react";
import {
  getTrendyolCredentials,
  saveTrendyolCredentials,
  deleteTrendyolCredentials,
  testTrendyolConnection,
} from "../../services/integrationServices";

import type {
  TrendyolCredentialsInput,
  TrendyolCredentialMetadata,
} from "../../services/integrationServices";

import "./TrendyolCredentialsPanel.css";

interface Props {
  storeId: string;
}

export default function TrendyolCredentialsPanel({ storeId }: Props) {
  const [configured, setConfigured] = useState(false);
  const [metadata, setMetadata] = useState<TrendyolCredentialMetadata | null>(
    null,
  );

  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [connectionMode, setConnectionMode] = useState<"MOCK" | "REAL" | null>(
    null,
  );

  const [form, setForm] = useState<TrendyolCredentialsInput>({
    sellerId: "",
    apiKey: "",
    apiSecret: "",
    environment: "STAGE",
    userAgentName: "ActiveOnline",
    storeFrontCode: "",
  });

  async function loadCredentials() {
    try {
      setLoading(true);
      const response = await getTrendyolCredentials(storeId);

      setConfigured(response.data.configured);
      setMetadata(response.data.credentials);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load credential status",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCredentials();
  }, [storeId]);

  function updateField<K extends keyof TrendyolCredentialsInput>(
    field: K,
    value: TrendyolCredentialsInput[K],
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setMessage("");

      await saveTrendyolCredentials(storeId, {
        ...form,
        storeFrontCode: form.storeFrontCode?.trim() || undefined,
      });

      setMessage("Credentials saved successfully.");
      setEditing(false);

      setForm({
        sellerId: "",
        apiKey: "",
        apiSecret: "",
        environment: "STAGE",
        userAgentName: "ActiveOnline",
        storeFrontCode: "",
      });

      await loadCredentials();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save credentials",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleTestConnection() {
    try {
      setTesting(true);
      setError("");
      setMessage("");

      const response = await testTrendyolConnection(storeId);

      setConnectionMode(response.data.mode);
      setMessage(response.message);

      await loadCredentials();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection test failed");
    } finally {
      setTesting(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm("Delete the saved Trendyol credentials?")) {
      return;
    }

    try {
      setDeleting(true);
      setError("");
      setMessage("");

      await deleteTrendyolCredentials(storeId);

      setConfigured(false);
      setMetadata(null);
      setEditing(false);
      setConnectionMode(null);
      setMessage("Credentials deleted successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete credentials",
      );
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="trendyol-credentials-loading">Loading credentials...</div>
    );
  }

  return (
    <div className="trendyol-credentials-panel">
      <div className="trendyol-credentials-heading">
        <h4>Trendyol API connection</h4>

        <span
          className={
            configured
              ? "integration-status-active"
              : "integration-status-pending"
          }
        >
          {configured ? "Credentials configured" : "Not configured"}
        </span>
      </div>

      {error && <div className="integration-error">{error}</div>}

      {message && (
        <div className="trendyol-credentials-message">
          {message}
          {connectionMode && ` (${connectionMode} mode)`}
        </div>
      )}

      {configured && !editing && (
        <>
          <div className="trendyol-credentials-info">
            <span>Last validated</span>
            <strong>
              {metadata?.lastValidatedAt
                ? new Date(metadata.lastValidatedAt).toLocaleString()
                : "Not validated against real Trendyol API"}
            </strong>
          </div>

          <div className="trendyol-credentials-actions">
            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={testing}
            >
              {testing ? "Testing..." : "Test connection"}
            </button>

            <button
              type="button"
              onClick={() => {
                setError("");
                setMessage("");
                setEditing(true);
              }}
            >
              Edit credentials
            </button>

            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={deleting}
            >
              {deleting ? "Disconnecting..." : "Disconnect"}
            </button>
          </div>
        </>
      )}

      {(!configured || editing) && (
        <form onSubmit={handleSave} className="trendyol-credentials-form">
          <p className="trendyol-credentials-hint">
            For security, saved credentials are never displayed. Enter all
            required fields again to replace the existing credentials.
          </p>
          <label>
            Seller ID
            <input
              value={form.sellerId}
              onChange={(event) => updateField("sellerId", event.target.value)}
              required
            />
          </label>

          <label>
            API Key
            <input
              type="password"
              autoComplete="new-password"
              value={form.apiKey}
              onChange={(event) => updateField("apiKey", event.target.value)}
              required
            />
          </label>

          <label>
            API Secret
            <input
              type="password"
              autoComplete="new-password"
              value={form.apiSecret}
              onChange={(event) => updateField("apiSecret", event.target.value)}
              required
            />
          </label>

          <label>
            Environment
            <select
              value={form.environment}
              onChange={(event) =>
                updateField(
                  "environment",
                  event.target.value as "PRODUCTION" | "STAGE",
                )
              }
            >
              <option value="STAGE">Stage</option>
              <option value="PRODUCTION">Production</option>
            </select>
          </label>

          <label>
            User Agent Name
            <input
              value={form.userAgentName}
              onChange={(event) =>
                updateField("userAgentName", event.target.value)
              }
              required
            />
          </label>

          <label>
            Store Front Code (optional)
            <input
              value={form.storeFrontCode ?? ""}
              onChange={(event) =>
                updateField("storeFrontCode", event.target.value)
              }
            />
          </label>

          <div className="trendyol-credentials-actions">
            <button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save credentials"}
            </button>

            {editing && (
              <button
                type="button"
                onClick={() => setEditing(false)}
                disabled={saving}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
