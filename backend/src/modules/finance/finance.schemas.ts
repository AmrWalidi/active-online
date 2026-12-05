import { z } from "zod";

export const createOrderCostSchema = z.object({
  type: z.enum([
    "PRODUCT",
    "PRINTING",
    "PACKAGING",
    "PLATFORM_COMMISSION",
    "SHIPPING",
    "TAX",
    "ADVERTISING",
    "RETURN",
    "OTHER",
  ]),

  amount: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, {
      message: "Amount must have up to two decimal places",
    })
    .refine((value) => Number(value) > 0, {
      message: "Amount must be greater than zero",
    }),

  note: z.string().trim().max(500).optional().nullable(),
});

export const updateOrderCostSchema = createOrderCostSchema;

export type UpdateOrderCostInput = z.infer<typeof updateOrderCostSchema>;

export type CreateOrderCostInput = z.infer<typeof createOrderCostSchema>;
