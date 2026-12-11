import { z } from "zod";

export const marketplaceOrderSchema = z.object({
  externalStoreId: z.string().trim().min(1).max(150),

  externalOrderId: z.string().trim().min(1).max(150),

  orderNumber: z.string().trim().min(1).max(100),

  customerName: z.string().trim().max(150).optional().nullable(),

  items: z
    .array(
      z.object({
        sku: z.string().trim().min(1).max(100),

        quantity: z.number().int().positive().max(100000),

        unitPrice: z
          .string()
          .regex(/^\d+(\.\d{1,2})?$/)
          .refine((value) => Number(value) > 0, {
            message: "Unit price must be greater than zero",
          }),
      }),
    )
    .min(1)
    .max(100),
});

export type MarketplaceOrderInput = z.infer<typeof marketplaceOrderSchema>;
