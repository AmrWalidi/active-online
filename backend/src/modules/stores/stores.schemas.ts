import { z } from "zod";
import { StorePlatform, StoreStatus } from "@prisma/client";

export const createStoreSchema = z.object({
  name: z.string().trim().min(2).max(150),
  platform: z.nativeEnum(StorePlatform),
  externalStoreId: z.string().trim().max(150).nullable().optional(),
});

export const updateStoreSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    platform: z.nativeEnum(StorePlatform).optional(),
    externalStoreId: z.string().trim().max(150).nullable().optional(),
    status: z.nativeEnum(StoreStatus).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided.",
  });
