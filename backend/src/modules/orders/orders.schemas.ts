import { z } from "zod";

export const createOrderSchema = z.object({
  storeId: z.string().uuid(),
  orderNumber: z.string().trim().min(1).max(100),
  customerName: z.string().trim().max(150).optional().nullable(),
  idempotencyKey: z.string().trim().min(1).max(150).optional(),
  items: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        warehouseId: z.string().uuid(),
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

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    "NEW",
    "PROCESSING",
    "SHIPPED",
    "DELIVERED",
    "DELAYED",
    "RETURNED",
  ]),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
