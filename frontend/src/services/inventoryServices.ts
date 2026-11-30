import { apiRequest } from "./api";
import type {
  InventoryItem,
  StockOperationInput,
  Warehouse,
} from "../types/inventory";

interface InventoryResponse {
  success: boolean;
  count: number;
  data: InventoryItem[];
}

interface WarehousesResponse {
  success: boolean;
  count: number;
  data: Warehouse[];
}

interface WarehouseResponse {
  success: boolean;
  message: string;
  data: Warehouse;
}

interface StockOperationResponse {
  success: boolean;
  message: string;
  data: InventoryItem;
}

export async function getInventory() {
  return apiRequest<InventoryResponse>("/inventory");
}

export async function getWarehouses() {
  return apiRequest<WarehousesResponse>("/warehouses");
}

export async function createWarehouse(data: {
  name: string;
  location?: string | null;
}) {
  return apiRequest<WarehouseResponse>("/warehouses", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function receiveStock(data: StockOperationInput) {
  return apiRequest<StockOperationResponse>("/inventory/inbound", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
