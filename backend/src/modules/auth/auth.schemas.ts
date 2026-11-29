import { z } from "zod";

export const loginSchema = z.object({
  organizationId: z.string().uuid(),
  email: z.string().email(),
  password: z.string().min(1),
});
