export interface ProductVariant {
  id: string;
  productId: string;
  organizationId: string;
  sku: string;
  barcode: string | null;
  color: string | null;
  size: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  category: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  variants: ProductVariant[];
}

export type CreateProductInput = {
  name: string;
  description?: string | null;
  category?: string | null;
  variants: {
    sku: string;
    barcode?: string | null;
    color?: string | null;
    size?: string | null;
  }[];
};
