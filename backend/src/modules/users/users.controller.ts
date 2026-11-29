import { Request, Response } from "express";
import { prisma } from "../../config/prisma";
import bcrypt from "bcryptjs";
import { createUserSchema } from "./users.schemas";
import { updateUserStatusSchema } from "./users.schemas";
import { updateUserSchema } from "./users.schemas";

export async function getUsers(req: Request, res: Response) {
  try {
    const organizationId = req.user!.organizationId;

    const users = await prisma.user.findMany({
      where: {
        organizationId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        department: {
          select: {
            id: true,
            name: true,
          },
        },
        role: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return res.status(200).json({
      success: true,
      count: users.length,
      data: users,
    });
  } catch (error) {
    console.error("Get users error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve employees",
    });
  }
}

export async function createUser(req: Request, res: Response) {
  try {
    const organizationId = req.user!.organizationId;

    // 1. Validate request body.
    const validation = createUserSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee data",
        errors: validation.error.flatten(),
      });
    }

    const { name, email, password, roleId, departmentId } = validation.data;

    // 2. Verify that the selected role belongs to this organization.
    const role = await prisma.role.findFirst({
      where: {
        id: roleId,
        organizationId,
      },
      select: {
        id: true,
      },
    });

    if (!role) {
      return res.status(404).json({
        success: false,
        message: "Role not found in this organization",
      });
    }

    // 3. Verify department ownership when a department is provided.
    if (departmentId) {
      const department = await prisma.department.findFirst({
        where: {
          id: departmentId,
          organizationId,
        },
        select: {
          id: true,
        },
      });

      if (!department) {
        return res.status(404).json({
          success: false,
          message: "Department not found in this organization",
        });
      }
    }

    // 4. Check whether the email is already registered.
    const existingUser = await prisma.user.findFirst({
      where: {
        organizationId,
        email,
      },
      select: {
        id: true,
      },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An employee with this email already exists",
      });
    }

    // 5. Hash password.
    const passwordHash = await bcrypt.hash(password, 12);

    // 6. Create employee.
    const user = await prisma.user.create({
      data: {
        organizationId,
        name,
        email,
        passwordHash,
        roleId,
        departmentId: departmentId ?? null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        createdAt: true,
        role: {
          select: {
            id: true,
            name: true,
          },
        },
        department: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return res.status(201).json({
      success: true,
      message: "Employee created successfully",
      data: user,
    });
  } catch (error) {
    console.error("Create employee error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create employee",
    });
  }
}

export async function updateUserStatus(req: Request, res: Response) {
  try {
    const organizationId = req.user!.organizationId;
    const currentUserId = req.user!.id;
    const userId = req.params.id;

    if (typeof userId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    const validation = updateUserStatusSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee status",
        errors: validation.error.flatten(),
      });
    }

    if (userId === currentUserId && !validation.data.isActive) {
      return res.status(400).json({
        success: false,
        message: "You cannot deactivate your own account",
      });
    }

    const result = await prisma.user.updateMany({
      where: {
        id: userId,
        organizationId,
      },
      data: {
        isActive: validation.data.isActive,
      },
    });

    if (result.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    const user = await prisma.user.findFirst({
      where: {
        id: userId,
        organizationId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        role: {
          select: {
            id: true,
            name: true,
          },
        },
        department: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: validation.data.isActive
        ? "Employee activated successfully"
        : "Employee deactivated successfully",
      data: user,
    });
  } catch (error) {
    console.error("Update employee status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update employee status",
    });
  }
}

export async function updateUser(req: Request, res: Response) {
  try {
    const organizationId = req.user!.organizationId;
    const userId = req.params.id;

    if (typeof userId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    const validation = updateUserSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee information",
        errors: validation.error.flatten(),
      });
    }

    const { roleId, departmentId, ...basicData } = validation.data;

    if (roleId) {
      const role = await prisma.role.findFirst({
        where: { id: roleId, organizationId },
      });

      if (!role) {
        return res.status(400).json({
          success: false,
          message: "Invalid role",
        });
      }
    }

    if (departmentId) {
      const department = await prisma.department.findFirst({
        where: { id: departmentId, organizationId },
      });

      if (!department) {
        return res.status(400).json({
          success: false,
          message: "Invalid department",
        });
      }
    }

    const existingUser = await prisma.user.findFirst({
      where: { id: userId, organizationId },
    });

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        ...basicData,
        ...(roleId ? { roleId } : {}),
        ...(departmentId !== undefined ? { departmentId } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        role: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
      },
    });

    return res.status(200).json({
      success: true,
      message: "Employee updated successfully",
      data: updatedUser,
    });
  } catch (error: any) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "An employee with this email already exists",
      });
    }

    console.error("Update employee error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update employee",
    });
  }
}

export async function getUserOptions(req: Request, res: Response) {
  try {
    const organizationId = req.user!.organizationId;

    const [roles, departments] = await Promise.all([
      prisma.role.findMany({
        where: { organizationId },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.department.findMany({
        where: { organizationId },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: { roles, departments },
    });
  } catch (error) {
    console.error("Get employee options error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve employee options",
    });
  }
}
