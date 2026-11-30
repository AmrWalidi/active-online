import type { Product } from "./product";

export interface Warehouse {
  id: string;
  organizationId: string;
  name: string;
  location: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    inventory: number;
  };
}

export interface InventoryItem {
  id: string;
  variantId: string;
  warehouseId: string;
  availableQuantity: number;
  reservedQuantity: number;
  lowStockThreshold: number;
  createdAt: string;
  updatedAt: string;
  variant: Product["variants"][number] & {
    product: Product;
  };
  warehouse: Warehouse;
}

export interface StockOperationInput {
  variantId: string;
  warehouseId: string;
  quantity: number;
  reference?: string;
}
