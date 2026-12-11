export interface ProductVariant {
  id: string;
  productId: string;
  organizationId: string;
  sku: string;
  barcode: string | null;
  color: string | null;
  size: string | null;
  basePrice: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  organizationId: string;
  storeId: string;
  name: string;
  description: string | null;
  category: string | null;
  isActive: boolean;
  isBlocked: boolean;
  createdAt: string;
  updatedAt: string;
  variants: ProductVariant[];
}

export type CreateProductInput = {
  storeId: string;
  name: string;
  description?: string | null;
  category?: string | null;
  variants: {
    sku: string;
    barcode?: string | null;
    color?: string | null;
    size?: string | null;
    basePrice?: number | null;
  }[];
};

export type UpdateProductInput = {
  name?: string;
  description?: string | null;
  category?: string | null;
  variants?: {
    id?: string;
    sku: string;
    barcode?: string | null;
    color?: string | null;
    size?: string | null;
    basePrice?: number | null;
  }[];
};
