import { z } from "zod";

export const createWarehouseSchema = z.object({
  name: z.string().trim().min(2).max(100),
  location: z.string().trim().max(255).optional().nullable(),
});
