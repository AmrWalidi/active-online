import { z } from "zod";

export const createProductSchema = z.object({
  storeId: z.string().uuid(),

  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(1000).optional().nullable(),
  category: z.string().trim().max(100).optional().nullable(),

  variants: z
    .array(
      z.object({
        sku: z.string().trim().min(1).max(100),
        barcode: z.string().trim().max(100).optional().nullable(),
        color: z.string().trim().max(50).optional().nullable(),
        size: z.string().trim().max(50).optional().nullable(),
        basePrice: z.number().nonnegative().optional().nullable(),
      }),
    )
    .min(1)
    .max(100),
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),

  description: z.string().trim().max(1000).optional().nullable(),

  category: z.string().trim().max(100).optional().nullable(),

  variants: z
    .array(
      z.object({
        id: z.string().uuid().optional(),

        sku: z.string().trim().min(1).max(100),

        barcode: z.string().trim().max(100).optional().nullable(),

        color: z.string().trim().max(50).optional().nullable(),

        size: z.string().trim().max(50).optional().nullable(),
        basePrice: z.number().nonnegative().optional().nullable(),
      }),
    )
    .max(100)
    .optional(),
});

export const bulkBlockProductsSchema = z.object({
  productIds: z.array(z.string().uuid()).min(1).max(100),
  reason: z.string().trim().max(500).optional().nullable(),
});

export type BulkBlockProductsInput = z.infer<typeof bulkBlockProductsSchema>;

export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export type CreateProductInput = z.infer<typeof createProductSchema>;
