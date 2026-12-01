import { useEffect, useState } from "react";
import { Users, UserCheck, UserX, RefreshCw } from "lucide-react";

import type { AuthUser } from "../../types/auth";
import type {
  Employee,
  EmployeeRole,
  EmployeeDepartment,
} from "../../types/employee";
import type { PageKey } from "../../components/layout/Sidebar";

import {
  getEmployees,
  getEmployeeOptions,
  createEmployee,
  updateEmployee,
  updateEmployeeStatus,
} from "../../services/employeeServices";

import MainLayout from "../../components/layout/MainLayout";
import StatCard from "../../components/dashboard/StatCard";

import "./EmployeesPage.css";

interface EmployeesPageProps {
  user: AuthUser;
  onLogout: () => void;
  activePage: PageKey;
  onNavigate: (
    page:
      | "dashboard"
      | "orders"
      | "integrations"
      | "employees"
      | "stores"
      | "inventory"
      | "production"
      | "notifications",
  ) => void;
}

export default function EmployeesPage({
  user,
  onLogout,
  activePage,
  onNavigate,
}: EmployeesPageProps) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [roles, setRoles] = useState<EmployeeRole[]>([]);
  const [departments, setDepartments] = useState<EmployeeDepartment[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [updating, setUpdating] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    roleId: "",
    departmentId: "",
  });

  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadEmployees() {
    try {
      setLoading(true);
      setError("");

      const response = await getEmployees();
      setEmployees(response.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load employees");
    } finally {
      setLoading(false);
    }
  }

  async function loadEmployeeOptions() {
    try {
      const response = await getEmployeeOptions();

      setRoles(response.data.roles);
      setDepartments(response.data.departments);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load employee options",
      );
    }
  }

  useEffect(() => {
    loadEmployees();
    loadEmployeeOptions();
  }, []);

  async function handleStatusChange(employee: Employee) {
    const action = employee.isActive ? "deactivate" : "activate";

    if (!window.confirm(`Are you sure you want to ${action} this employee?`)) {
      return;
    }

    try {
      await updateEmployeeStatus(employee.id, !employee.isActive);
      await loadEmployees();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update employee");
    }
  }

  async function handleCreateEmployee(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setFormError("");
    setFormSuccess("");

    if (!formData.roleId) {
      setFormError("Please select an employee role.");
      return;
    }

    try {
      setCreating(true);

      await createEmployee({
        name: formData.name.trim(),
        email: formData.email.trim(),
        password: formData.password,
        roleId: formData.roleId,
        departmentId: formData.departmentId || null,
      });

      setFormSuccess("Employee created successfully.");

      setFormData({
        name: "",
        email: "",
        password: "",
        roleId: "",
        departmentId: "",
      });

      setShowCreateForm(false);

      await loadEmployees();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to create employee",
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdateEmployee(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editingEmployee) return;

    setFormError("");
    setFormSuccess("");

    try {
      setUpdating(true);

      await updateEmployee(editingEmployee.id, {
        name: editingEmployee.name.trim(),
        email: editingEmployee.email.trim(),
        roleId: editingEmployee.role.id,
        departmentId: editingEmployee.department?.id ?? null,
      });

      setFormSuccess("Employee updated successfully.");
      setEditingEmployee(null);

      await loadEmployees();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to update employee",
      );
    } finally {
      setUpdating(false);
    }
  }

  const activeCount = employees.filter((employee) => employee.isActive).length;
  const inactiveCount = employees.length - activeCount;
  const canManageEmployees = user.permissions.includes("employees.manage");

  return (
    <MainLayout
      user={user}
      onLogout={onLogout}
      activePage={activePage}
      onNavigate={onNavigate}
    >
      <div className="employees-page">
        <div className="page-header">
          <div>
            <h1>Employee Management</h1>
            <p>Manage employees, roles, and departments.</p>
          </div>

          <div className="employees-header-actions">
            {canManageEmployees && (
              <button
                className="add-employee-button"
                onClick={() => {
                  setEditingEmployee(null);
                  setFormError("");
                  setFormSuccess("");
                  setShowCreateForm(true);
                }}
              >
                Add Employee
              </button>
            )}

            <button
              className="refresh-button"
              onClick={loadEmployees}
              disabled={loading}
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>
        </div>

        {formSuccess && <p className="employees-success">{formSuccess}</p>}

        <div className="employee-stats">
          <StatCard
            title="Total Employees"
            value={String(employees.length)}
            description="All registered employees"
            icon={Users}
          />

          <StatCard
            title="Active Employees"
            value={String(activeCount)}
            description="Currently active accounts"
            icon={UserCheck}
          />

          <StatCard
            title="Inactive Employees"
            value={String(inactiveCount)}
            description="Deactivated accounts"
            icon={UserX}
          />
        </div>

        {showCreateForm && (
          <div className="employees-card">
            <div className="section-header">
              <h2>Add New Employee</h2>
            </div>

            <form onSubmit={handleCreateEmployee} className="employee-form">
              <div className="employee-form-grid">
                <label>
                  Full Name
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                    minLength={2}
                    maxLength={150}
                    required
                  />
                </label>

                <label>
                  Email
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) =>
                      setFormData({ ...formData, email: e.target.value })
                    }
                    maxLength={150}
                    required
                  />
                </label>

                <label>
                  Initial Password
                  <input
                    type="password"
                    value={formData.password}
                    onChange={(e) =>
                      setFormData({ ...formData, password: e.target.value })
                    }
                    minLength={8}
                    maxLength={100}
                    required
                  />
                </label>

                <label>
                  Role
                  <select
                    value={formData.roleId}
                    onChange={(e) =>
                      setFormData({ ...formData, roleId: e.target.value })
                    }
                    required
                  >
                    <option value="">Select a role</option>
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Department
                  <select
                    value={formData.departmentId}
                    onChange={(e) =>
                      setFormData({ ...formData, departmentId: e.target.value })
                    }
                  >
                    <option value="">Unassigned</option>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {formError && <p className="employees-error">{formError}</p>}

              <div className="employee-form-actions">
                <button
                  type="button"
                  className="refresh-button"
                  onClick={() => setShowCreateForm(false)}
                >
                  Cancel
                </button>
                {canManageEmployees && showCreateForm && (
                  <button
                    type="submit"
                    className="add-employee-button"
                    disabled={creating}
                  >
                    {creating ? "Creating..." : "Create Employee"}
                  </button>
                )}
              </div>
            </form>
          </div>
        )}

        {editingEmployee && (
          <div className="employees-card">
            <div className="section-header">
              <h2>Edit Employee</h2>
            </div>

            <form onSubmit={handleUpdateEmployee} className="employee-form">
              <div className="employee-form-grid">
                <label>
                  Full Name
                  <input
                    type="text"
                    value={editingEmployee.name}
                    onChange={(e) =>
                      setEditingEmployee({
                        ...editingEmployee,
                        name: e.target.value,
                      })
                    }
                    minLength={2}
                    maxLength={150}
                    required
                  />
                </label>

                <label>
                  Email
                  <input
                    type="email"
                    value={editingEmployee.email}
                    onChange={(e) =>
                      setEditingEmployee({
                        ...editingEmployee,
                        email: e.target.value,
                      })
                    }
                    maxLength={150}
                    required
                  />
                </label>

                <label>
                  Role
                  <select
                    value={editingEmployee.role.id}
                    onChange={(e) => {
                      const selectedRole = roles.find(
                        (role) => role.id === e.target.value,
                      );

                      if (selectedRole) {
                        setEditingEmployee({
                          ...editingEmployee,
                          role: selectedRole,
                        });
                      }
                    }}
                    required
                  >
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Department
                  <select
                    value={editingEmployee.department?.id ?? ""}
                    onChange={(e) => {
                      const selectedDepartment = departments.find(
                        (department) => department.id === e.target.value,
                      );

                      setEditingEmployee({
                        ...editingEmployee,
                        department: selectedDepartment ?? null,
                      });
                    }}
                  >
                    <option value="">Unassigned</option>

                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {formError && <p className="employees-error">{formError}</p>}

              <div className="employee-form-actions">
                <button
                  type="button"
                  className="refresh-button"
                  onClick={() => {
                    setEditingEmployee(null);
                    setFormError("");
                  }}
                >
                  Cancel
                </button>

                {canManageEmployees && editingEmployee && (
                  <button
                    type="submit"
                    className="add-employee-button"
                    disabled={updating}
                  >
                    {updating ? "Saving..." : "Save Changes"}
                  </button>
                )}
              </div>
            </form>
          </div>
        )}

        <div className="employees-card">
          <div className="section-header">
            <h2>Employees</h2>
            <span>{employees.length} employees</span>
          </div>

          {loading ? (
            <p className="employees-message">Loading employees...</p>
          ) : error ? (
            <p className="employees-error">{error}</p>
          ) : employees.length === 0 ? (
            <p className="employees-message">No employees found.</p>
          ) : (
            <div className="employees-table-wrapper">
              <table className="employees-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Department</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {employees.map((employee) => (
                    <tr key={employee.id}>
                      <td>
                        <div className="employee-identity">
                          <strong>{employee.name}</strong>
                          <span>{employee.email}</span>
                        </div>
                      </td>

                      <td>{employee.department?.name ?? "Unassigned"}</td>

                      <td>{employee.role.name}</td>

                      <td>
                        <span
                          className={`employee-status ${
                            employee.isActive ? "active" : "inactive"
                          }`}
                        >
                          {employee.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td>
                        {canManageEmployees && (
                          <div className="employee-row-actions">
                            <button
                              className="employee-edit-button"
                              onClick={() => {
                                setShowCreateForm(false);
                                setFormError("");
                                setFormSuccess("");
                                setEditingEmployee(employee);
                              }}
                              disabled={employee.id === user.id}
                            >
                              Edit
                            </button>

                            <button
                              className={`employee-action ${
                                employee.isActive ? "deactivate" : "activate"
                              }`}
                              onClick={() => handleStatusChange(employee)}
                              disabled={employee.id === user.id}
                            >
                              {employee.isActive ? "Deactivate" : "Activate"}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
}
