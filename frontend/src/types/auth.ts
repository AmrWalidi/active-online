export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string | null;
  permissions: string[];
}

export interface LoginResponse {
  success: boolean;
  message: string;
  token: string;
  user: AuthUser;
}
