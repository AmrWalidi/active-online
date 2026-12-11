import { apiRequest } from "./api";
import type {
  Product,
  CreateProductInput,
  UpdateProductInput,
} from "../types/product";

interface ProductsResponse {
  success: boolean;
  count: number;
  data: Product[];
}

interface ProductResponse {
  success: boolean;
  message?: string;
  data: Product;
}

export async function getProducts() {
  return apiRequest<ProductsResponse>("/products");
}

export async function createProduct(data: CreateProductInput) {
  return apiRequest<ProductResponse>("/products", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function blockProduct(productId: string, reason?: string) {
  return apiRequest<ProductResponse>(`/products/${productId}/block`, {
    method: "PATCH",
    body: JSON.stringify({ reason }),
  });
}

export async function unblockProduct(productId: string) {
  return apiRequest<ProductResponse>(`/products/${productId}/unblock`, {
    method: "PATCH",
  });
}

export async function bulkBlockProducts(productIds: string[], reason?: string) {
  return apiRequest<{
    success: boolean;
    message: string;
    count: number;
  }>("/products/bulk/block", {
    method: "PATCH",
    body: JSON.stringify({ productIds, reason }),
  });
}

export async function bulkUnblockProducts(productIds: string[]) {
  return apiRequest<{
    success: boolean;
    message: string;
    count: number;
  }>("/products/bulk/unblock", {
    method: "PATCH",
    body: JSON.stringify({ productIds }),
  });
}

export async function updateProduct(
  productId: string,
  data: UpdateProductInput,
) {
  return apiRequest<ProductResponse>(`/products/${productId}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function deleteProduct(productId: string) {
  return apiRequest<{
    success: boolean;
    message: string;
    data: Product;
  }>(`/products/${productId}`, {
    method: "DELETE",
  });
}
