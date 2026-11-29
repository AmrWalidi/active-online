import { z } from "zod";

const stockOperationSchema = z.object({
  variantId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  quantity: z.number().int().positive().max(1000000),
  reference: z.string().trim().max(150).optional(),
});

export const inboundStockSchema = stockOperationSchema;

export const reserveStockSchema = stockOperationSchema;

export const releaseStockSchema = stockOperationSchema;

export const shipStockSchema = stockOperationSchema;
