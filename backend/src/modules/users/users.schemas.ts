import { z } from "zod";

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(150),

  email: z
    .string()
    .trim()
    .email()
    .max(150)
    .transform((value) => value.toLowerCase()),

  password: z.string().min(8).max(100),

  roleId: z.string().uuid(),

  departmentId: z.string().uuid().nullable().optional(),
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    email: z
      .string()
      .trim()
      .email()
      .max(150)
      .transform((value) => value.toLowerCase())
      .optional(),
    roleId: z.string().uuid().optional(),
    departmentId: z.string().uuid().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export type CreateUserInput = z.infer<typeof createUserSchema>;
