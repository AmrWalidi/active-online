import { z } from "zod";

export const updateStageSchema = z.object({
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "BLOCKED"]),
  dueAt: z.string().datetime().optional().nullable(),
});

export const assignStageSchema = z.object({
  assignedToId: z.string().uuid().nullable(),
});

export type UpdateStageInput = z.infer<typeof updateStageSchema>;

export type AssignStageInput = z.infer<typeof assignStageSchema>;
