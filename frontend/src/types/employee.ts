export interface EmployeeRole {
  id: string;
  name: string;
}

export interface EmployeeDepartment {
  id: string;
  name: string;
}

export interface Employee {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
  role: EmployeeRole;
  department: EmployeeDepartment | null;
}

export interface EmployeesResponse {
  success: boolean;
  count: number;
  data: Employee[];
}

export interface EmployeeOptionsResponse {
  success: boolean;
  data: {
    roles: EmployeeRole[];
    departments: EmployeeDepartment[];
  };
}
