import { apiRequest } from "./api";
import type {
  Employee,
  EmployeesResponse,
  EmployeeOptionsResponse,
} from "../types/employee";

export interface CreateEmployeeInput {
  name: string;
  email: string;
  password: string;
  roleId: string;
  departmentId: string | null;
}

export interface UpdateEmployeeInput {
  name?: string;
  email?: string;
  roleId?: string;
  departmentId?: string | null;
}

export async function getEmployees(): Promise<EmployeesResponse> {
  return apiRequest<EmployeesResponse>("/users");
}

export async function getEmployeeOptions(): Promise<EmployeeOptionsResponse> {
  return apiRequest<EmployeeOptionsResponse>("/users/options");
}

export async function createEmployee(
  data: CreateEmployeeInput,
): Promise<{ success: boolean; data: Employee }> {
  return apiRequest("/users", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateEmployee(
  id: string,
  data: UpdateEmployeeInput,
): Promise<{ success: boolean; data: Employee }> {
  return apiRequest(`/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function updateEmployeeStatus(
  id: string,
  isActive: boolean,
): Promise<{ success: boolean; data: Employee }> {
  return apiRequest(`/users/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}
