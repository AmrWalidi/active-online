import { apiRequest } from "./api";
import type { Product, CreateProductInput } from "../types/product";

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
