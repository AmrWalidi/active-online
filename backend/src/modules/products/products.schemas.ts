import { z } from "zod";

export const createProductSchema = z.object({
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
      }),
    )
    .min(1)
    .max(100),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
