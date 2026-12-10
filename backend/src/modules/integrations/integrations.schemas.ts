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

export const trendyolOrderSyncSchema = z
  .object({
    storeId: z.string().uuid(),

    startDate: z.iso.datetime({ offset: true }).optional(),

    endDate: z.iso.datetime({ offset: true }).optional(),
  })
  .superRefine((data, ctx) => {
    // Both dates must be provided together.
    if (Boolean(data.startDate) !== Boolean(data.endDate)) {
      ctx.addIssue({
        code: "custom",
        message: "Both startDate and endDate must be provided together",
        path: ["endDate"],
      });

      return;
    }

    // Start date must be earlier than end date.
    if (
      data.startDate &&
      data.endDate &&
      new Date(data.startDate) >= new Date(data.endDate)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "startDate must be earlier than endDate",
        path: ["endDate"],
      });
    }
  });

export type TrendyolOrderSyncInput = z.infer<typeof trendyolOrderSyncSchema>;

export type MarketplaceOrderInput = z.infer<typeof marketplaceOrderSchema>;
