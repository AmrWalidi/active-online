import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Factory } from "lucide-react";

import MainLayout from "../../components/layout/MainLayout";
import type { AuthUser } from "../../types/auth";
import type { PageKey } from "../../components/layout/Sidebar";
import type { Order } from "../../types/order";
import type { Employee } from "../../types/employee";
import type { ProductionStage, StageStatus } from "../../types/production";

import { getOrders } from "../../services/orderServices";
import { getMyProductionOrders } from "../../services/productionServices";
import { getEmployees } from "../../services/employeeServices";
import {
  getOrderStages,
  assignProductionStage,
  updateProductionStage,
} from "../../services/productionServices";

import "./ProductionPage.css";
interface ProductionPageProps {
  user: AuthUser;
  onLogout: () => void;
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
}

const stageLabels: Record<string, string> = {
  RECEIVED: "Order Received",
  INVENTORY_VERIFICATION: "Inventory Verification",
  PRODUCTION: "Production",
  PRINTING_PREPARATION: "Printing / Preparation",
  QUALITY_CONTROL: "Quality Control",
  PACKAGING: "Packaging",
  SHIPPING: "Shipping",
  DELIVERED: "Delivered",
};

const stageOrder = [
  "RECEIVED",
  "INVENTORY_VERIFICATION",
  "PRODUCTION",
  "PRINTING_PREPARATION",
  "QUALITY_CONTROL",
  "PACKAGING",
  "SHIPPING",
  "DELIVERED",
];

const statusLabels: Record<StageStatus, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  BLOCKED: "Blocked",
};

export default function ProductionPage({
  user,
  onLogout,
  activePage,
  onNavigate,
}: ProductionPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [stages, setStages] = useState<ProductionStage[]>([]);
  const [deadlineDrafts, setDeadlineDrafts] = useState<Record<string, string>>(
    {},
  );

  const [loading, setLoading] = useState(true);
  const [stagesLoading, setStagesLoading] = useState(false);
  const [error, setError] = useState("");

  const loadProductionData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const hasFullProductionAccess =
        user.permissions.includes("production.read") &&
        user.permissions.includes("employees.read");

      let allOrders: Order[];

      if (hasFullProductionAccess) {
        const response = await getOrders({
          page: 1,
          limit: 100,
        });

        allOrders = response.data;

        const employeesResponse = await getEmployees();

        setEmployees(
          employeesResponse.data.filter((employee) => employee.isActive),
        );
      } else {
        const response = await getMyProductionOrders();

        allOrders = response.data;
        setEmployees([]);
      }

      // Include shipped orders because their shipping/delivery stages
      // may still need to be completed.
      const activeOrders = allOrders.filter((order) =>
        ["NEW", "PROCESSING", "SHIPPED", "DELAYED"].includes(order.status),
      );

      setOrders(activeOrders);

      setSelectedOrderId((current) => {
        if (current && activeOrders.some((order) => order.id === current)) {
          return current;
        }

        return activeOrders[0]?.id ?? "";
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load production data.",
      );
    } finally {
      setLoading(false);
    }
  }, [user.permissions]);

  const loadStages = useCallback(async (orderId: string) => {
    if (!orderId) {
      setStages([]);
      return;
    }

    try {
      setStagesLoading(true);
      setError("");

      const response = await getOrderStages(orderId);

      const sortedStages = [...response.data].sort(
        (a, b) => stageOrder.indexOf(a.stage) - stageOrder.indexOf(b.stage),
      );

      setStages(sortedStages);
    } catch (err) {
      setStages([]);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load production stages.",
      );
    } finally {
      setStagesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProductionData();
  }, [loadProductionData]);

  useEffect(() => {
    loadStages(selectedOrderId);
  }, [selectedOrderId, loadStages]);

  const completedStages = stages.filter(
    (stage) => stage.status === "COMPLETED",
  ).length;

  const inProgressStages = stages.filter(
    (stage) => stage.status === "IN_PROGRESS",
  ).length;

  const blockedStages = stages.filter(
    (stage) => stage.status === "BLOCKED",
  ).length;

  async function handleAssignEmployee(stageId: string, assignedToId: string) {
    try {
      await assignProductionStage(selectedOrderId, stageId, {
        assignedToId: assignedToId || null,
      });

      await loadStages(selectedOrderId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to assign employee.",
      );
    }
  }

  async function handleStageStatusChange(stageId: string, status: StageStatus) {
    try {
      setError("");

      await updateProductionStage(selectedOrderId, stageId, {
        status,
      });

      await loadStages(selectedOrderId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to update production stage.",
      );
    }
  }

  function handleDeadlineDraftChange(stageId: string, value: string) {
    setDeadlineDrafts((current) => ({
      ...current,
      [stageId]: value,
    }));
  }

  async function handleSaveDeadline(stageId: string) {
    const stage = stages.find((item) => item.id === stageId);

    if (!stage) return;

    const value = deadlineDrafts[stageId] ?? "";

    try {
      setError("");

      await updateProductionStage(selectedOrderId, stageId, {
        status: stage.status,
        dueAt: value ? new Date(value).toISOString() : null,
      });

      await loadStages(selectedOrderId);

      setDeadlineDrafts((current) => {
        const updated = { ...current };
        delete updated[stageId];
        return updated;
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to update production deadline.",
      );
    }
  }

  function canUpdateStage(stage: ProductionStage): boolean {
    const hasManagementAccess =
      user.permissions.includes("production.update") &&
      user.permissions.includes("employees.read");

    const isAssignedEmployee = stage.assignedToId === user.id;

    return hasManagementAccess || isAssignedEmployee;
  }

  function canStartStage(stage: ProductionStage): boolean {
    const currentIndex = stages.findIndex((item) => item.id === stage.id);

    if (currentIndex <= 0) return true;

    return stages[currentIndex - 1].status === "COMPLETED";
  }

  const canManageProduction =
    user.permissions.includes("production.update") &&
    user.permissions.includes("employees.read");

  return (
    <MainLayout
      user={user}
      onLogout={onLogout}
      activePage={activePage}
      onNavigate={onNavigate}
    >
      <div className="production-page">
        <div className="page-heading">
          <div>
            <h1>Production Management</h1>
            <p>
              Track production stages, assign employees, and monitor order
              progress.
            </p>
          </div>

          <button
            className="refresh-button"
            onClick={loadProductionData}
            disabled={loading}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {error && <div className="error-message">{error}</div>}

        {loading ? (
          <p>Loading production data...</p>
        ) : (
          <>
            <div className="production-stats">
              <div className="production-stat-card">
                <Factory size={22} />
                <div>
                  <span>Active Orders</span>
                  <strong>{orders.length}</strong>
                </div>
              </div>

              <div className="production-stat-card">
                <div>
                  <span>Completed Stages</span>
                  <strong>{completedStages}</strong>
                </div>
              </div>

              <div className="production-stat-card">
                <div>
                  <span>In Progress</span>
                  <strong>{inProgressStages}</strong>
                </div>
              </div>

              <div className="production-stat-card">
                <div>
                  <span>Blocked Stages</span>
                  <strong>{blockedStages}</strong>
                </div>
              </div>
            </div>

            <section className="production-card">
              <div className="section-header">
                <h2>Select Order</h2>
                <span>{orders.length} active orders</span>
              </div>

              {orders.length === 0 ? (
                <p>No active orders available for production.</p>
              ) : (
                <select
                  value={selectedOrderId}
                  onChange={(event) => setSelectedOrderId(event.target.value)}
                >
                  {orders.map((order) => (
                    <option key={order.id} value={order.id}>
                      {order.orderNumber} — {order.customerName ?? "Customer"} (
                      {order.status})
                    </option>
                  ))}
                </select>
              )}
            </section>

            <section className="production-card">
              <div className="section-header">
                <h2>Production Stages</h2>
                <span>{stages.length} stages</span>
              </div>

              {stagesLoading ? (
                <p>Loading stages...</p>
              ) : stages.length === 0 ? (
                <p>Select an order to view its production stages.</p>
              ) : (
                <div className="production-stage-list">
                  {stages.map((stage) => (
                    <div className="production-stage-row" key={stage.id}>
                      <div className="production-stage-info">
                        <strong>
                          {stageLabels[stage.stage] ?? stage.stage}
                        </strong>

                        <span>{statusLabels[stage.status]}</span>

                        {stage.startedAt && (
                          <small>
                            Started:{" "}
                            {new Date(stage.startedAt).toLocaleString()}
                          </small>
                        )}

                        {stage.completedAt && (
                          <small>
                            Completed:{" "}
                            {new Date(stage.completedAt).toLocaleString()}
                          </small>
                        )}
                      </div>
                      {canManageProduction && (
                        <>
                          <div className="production-stage-deadline">
                            <div className="production-stage-deadline">
                              <label htmlFor={`deadline-${stage.id}`}>
                                Deadline
                              </label>

                              <input
                                id={`deadline-${stage.id}`}
                                type="datetime-local"
                                value={
                                  deadlineDrafts[stage.id] ??
                                  (stage.dueAt
                                    ? new Date(
                                        new Date(stage.dueAt).getTime() -
                                          new Date(
                                            stage.dueAt,
                                          ).getTimezoneOffset() *
                                            60000,
                                      )
                                        .toISOString()
                                        .slice(0, 16)
                                    : "")
                                }
                                onChange={(event) =>
                                  handleDeadlineDraftChange(
                                    stage.id,
                                    event.target.value,
                                  )
                                }
                                disabled={!canManageProduction}
                              />

                              <button
                                type="button"
                                onClick={() => handleSaveDeadline(stage.id)}
                                disabled={
                                  !canManageProduction ||
                                  deadlineDrafts[stage.id] === undefined
                                }
                              >
                                Save
                              </button>
                            </div>{" "}
                          </div>
                          <div className="production-stage-assignment">
                            <span>
                              {stage.assignedTo?.name ?? "Unassigned"}
                            </span>
                            {user.permissions.includes("employees.read") &&
                              user.permissions.includes(
                                "production.update",
                              ) && (
                                <div className="production-stage-assignment">
                                  <select
                                    value={stage.assignedToId ?? ""}
                                    onChange={(event) =>
                                      handleAssignEmployee(
                                        stage.id,
                                        event.target.value,
                                      )
                                    }
                                    disabled={
                                      !user.permissions.includes(
                                        "production.update",
                                      )
                                    }
                                  >
                                    <option value="">Unassigned</option>

                                    {employees.map((employee) => (
                                      <option
                                        key={employee.id}
                                        value={employee.id}
                                      >
                                        {employee.name}
                                      </option>
                                    ))}
                                  </select>{" "}
                                </div>
                              )}
                          </div>
                        </>
                      )}

                      <div className="production-stage-actions">
                        {stage.status === "PENDING" && (
                          <>
                            <button
                              onClick={() =>
                                handleStageStatusChange(stage.id, "IN_PROGRESS")
                              }
                              disabled={
                                !canUpdateStage(stage) || !canStartStage(stage)
                              }
                            >
                              Start
                            </button>

                            <button
                              onClick={() =>
                                handleStageStatusChange(stage.id, "BLOCKED")
                              }
                              disabled={!canUpdateStage(stage)}
                            >
                              Block
                            </button>
                          </>
                        )}

                        {stage.status === "IN_PROGRESS" && (
                          <>
                            <button
                              onClick={() =>
                                handleStageStatusChange(stage.id, "COMPLETED")
                              }
                              disabled={!canUpdateStage(stage)}
                            >
                              Complete
                            </button>

                            <button
                              onClick={() =>
                                handleStageStatusChange(stage.id, "BLOCKED")
                              }
                              disabled={!canUpdateStage(stage)}
                            >
                              Block
                            </button>
                          </>
                        )}

                        {stage.status === "BLOCKED" && (
                          <button
                            onClick={() =>
                              handleStageStatusChange(stage.id, "IN_PROGRESS")
                            }
                            disabled={!canUpdateStage(stage)}
                          >
                            Resume
                          </button>
                        )}

                        {stage.status === "COMPLETED" && <span>Completed</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </MainLayout>
  );
}
