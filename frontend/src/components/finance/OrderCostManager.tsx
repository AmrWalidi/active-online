import { useEffect, useState } from "react";
import { X, Plus, Pencil, Trash2 } from "lucide-react";

import {
  getOrderFinance,
  addOrderCost,
  updateOrderCost,
  deleteOrderCost,
} from "../../services/financeServices";

import type {
  OrderCost,
  OrderCostType,
  OrderFinance,
  OrderCostInput,
} from "../../services/financeServices";

import "./OrderCostManager.css";

interface OrderCostManagerProps {
  orderId: string;
  onClose: () => void;
  onUpdated: () => void;
}

const costTypes: { value: OrderCostType; label: string }[] = [
  { value: "PRODUCT", label: "Product" },
  { value: "PRINTING", label: "Printing" },
  { value: "PACKAGING", label: "Packaging" },
  { value: "PLATFORM_COMMISSION", label: "Platform Commission" },
  { value: "SHIPPING", label: "Shipping" },
  { value: "TAX", label: "Tax" },
  { value: "ADVERTISING", label: "Advertising" },
  { value: "RETURN", label: "Return" },
  { value: "OTHER", label: "Other" },
];

const initialForm: OrderCostInput = {
  type: "PRODUCT",
  amount: "",
  note: "",
};

export default function OrderCostManager({
  orderId,
  onClose,
  onUpdated,
}: OrderCostManagerProps) {
  const [finance, setFinance] = useState<OrderFinance | null>(null);
  const [form, setForm] = useState<OrderCostInput>(initialForm);
  const [editingCostId, setEditingCostId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function loadFinance() {
    setLoading(true);
    setError("");

    try {
      const response = await getOrderFinance(orderId);
      setFinance(response.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load order finance.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFinance();
  }, [orderId]);

  function handleEdit(cost: OrderCost) {
    setEditingCostId(cost.id);
    setForm({
      type: cost.type,
      amount: cost.amount,
      note: cost.note ?? "",
    });
    setError("");
  }

  function resetForm() {
    setEditingCostId(null);
    setForm(initialForm);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      if (editingCostId) {
        await updateOrderCost(orderId, editingCostId, form);
      } else {
        await addOrderCost(orderId, form);
      }

      resetForm();
      await loadFinance();
      onUpdated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save order cost.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(costId: string) {
    if (!window.confirm("Are you sure you want to delete this cost?")) {
      return;
    }

    setError("");

    try {
      await deleteOrderCost(orderId, costId);
      await loadFinance();
      onUpdated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete order cost.",
      );
    }
  }

  const formatCurrency = (value: string) =>
    new Intl.NumberFormat("tr-TR", {
      style: "currency",
      currency: finance?.currency || "TRY",
      maximumFractionDigits: 2,
    }).format(Number(value));

  return (
    <div className="cost-manager-overlay">
      <section className="cost-manager">
        <div className="cost-manager-header">
          <div>
            <h2>Manage Order Costs</h2>
            <p>{finance?.orderNumber ?? "Order financial details"}</p>
          </div>

          <button
            type="button"
            className="cost-manager-close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {loading ? (
          <p className="loading-message">Loading order costs...</p>
        ) : (
          <>
            {error && <div className="error-message">{error}</div>}

            {finance && (
              <div className="cost-manager-summary">
                <div>
                  <span>Revenue</span>
                  <strong>{formatCurrency(finance.revenue)}</strong>
                </div>

                <div>
                  <span>Total Costs</span>
                  <strong>{formatCurrency(finance.totalCosts)}</strong>
                </div>

                <div>
                  <span>Net Profit</span>
                  <strong
                    className={
                      Number(finance.profit) >= 0
                        ? "finance-positive"
                        : "finance-negative"
                    }
                  >
                    {formatCurrency(finance.profit)}
                  </strong>
                </div>

                <div>
                  <span>Profit Margin</span>
                  <strong>{Number(finance.profitMargin).toFixed(2)}%</strong>
                </div>
              </div>
            )}

            <form className="cost-form" onSubmit={handleSubmit}>
              <h3>{editingCostId ? "Update Cost" : "Add New Cost"}</h3>

              <div className="cost-form-fields">
                <label>
                  Cost Type
                  <select
                    value={form.type}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        type: event.target.value as OrderCostType,
                      })
                    }
                  >
                    {costTypes.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Amount
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.amount}
                    onChange={(event) =>
                      setForm({ ...form, amount: event.target.value })
                    }
                    placeholder="0.00"
                    required
                  />
                </label>

                <label>
                  Note
                  <input
                    type="text"
                    maxLength={500}
                    value={form.note ?? ""}
                    onChange={(event) =>
                      setForm({ ...form, note: event.target.value })
                    }
                    placeholder="Optional note"
                  />
                </label>
              </div>

              <div className="cost-form-actions">
                <button type="submit" disabled={saving}>
                  {editingCostId ? <Pencil size={15} /> : <Plus size={15} />}
                  {saving
                    ? "Saving..."
                    : editingCostId
                      ? "Update Cost"
                      : "Add Cost"}
                </button>

                {editingCostId && (
                  <button
                    type="button"
                    className="cost-cancel-button"
                    onClick={resetForm}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="cost-list">
              <h3>Recorded Costs</h3>

              {finance?.costs.length === 0 ? (
                <p className="empty-message">No costs recorded yet.</p>
              ) : (
                finance?.costs.map((cost) => (
                  <div className="cost-list-item" key={cost.id}>
                    <div className="cost-list-details">
                      <strong>
                        {costTypes.find((type) => type.value === cost.type)
                          ?.label ?? cost.type}
                      </strong>

                      <span>{cost.note || "No note"}</span>
                      <small>{formatCurrency(cost.amount)}</small>
                    </div>

                    <div className="cost-list-actions">
                      <button
                        type="button"
                        onClick={() => handleEdit(cost)}
                        aria-label="Edit cost"
                      >
                        <Pencil size={16} />
                      </button>

                      <button
                        type="button"
                        className="cost-delete-button"
                        onClick={() => handleDelete(cost.id)}
                        aria-label="Delete cost"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
