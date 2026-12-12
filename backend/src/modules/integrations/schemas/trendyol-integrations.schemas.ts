import { z } from "zod";

const trendyolProductAttributeSchema = z
  .object({
    attributeId: z.number().int().positive(),
    attributeValueId: z.number().int().positive().optional(),
    customAttributeValue: z.string().trim().min(1).optional(),
  })
  .refine(
    (attribute) =>
      attribute.attributeValueId !== undefined ||
      attribute.customAttributeValue !== undefined,
    {
      message: "Either attributeValueId or customAttributeValue is required",
    },
  );

export const trendyolProductPublishSchema = z.object({
  storeId: z.string().uuid(),
  productId: z.string().uuid(),

  productMainId: z.string().trim().min(1).max(100),
  brandId: z.number().int().positive(),
  categoryId: z.number().int().positive(),
  vatRate: z.number().int().min(0).max(100),

  images: z
    .array(
      z.object({
        url: z.url().startsWith("https://"),
      }),
    )
    .min(1)
    .max(8),

  variants: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        listPrice: z.number().positive(),
        attributes: z.array(trendyolProductAttributeSchema),
      }),
    )
    .min(1)
    .max(1000),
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

export const trendyolCredentialsSchema = z.object({
  sellerId: z.string().trim().min(1).max(100),
  apiKey: z.string().trim().min(1).max(500),
  apiSecret: z.string().trim().min(1).max(500),
  environment: z.enum(["PRODUCTION", "STAGE"]),
  userAgentName: z.string().trim().min(1).max(200),
  storeFrontCode: z.string().trim().max(100).optional(),
});

export type TrendyolCredentialsInput = z.infer<
  typeof trendyolCredentialsSchema
>;

export type TrendyolOrderSyncInput = z.infer<typeof trendyolOrderSyncSchema>;

export type TrendyolProductPublishInput = z.infer<
  typeof trendyolProductPublishSchema
>;
