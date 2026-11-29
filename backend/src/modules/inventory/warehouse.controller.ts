import { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { createWarehouseSchema } from "./warehouse.schemas";

export async function createWarehouse(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const validation = createWarehouseSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid warehouse data",
        errors: validation.error.flatten(),
      });
    }

    const warehouse = await prisma.warehouse.create({
      data: {
        organizationId: req.user.organizationId,
        name: validation.data.name,
        location: validation.data.location,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Warehouse created successfully",
      data: warehouse,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        success: false,
        message: "A warehouse with this name already exists",
      });
    }

    next(error);
  }
}

export async function getWarehouses(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const warehouses = await prisma.warehouse.findMany({
      where: {
        organizationId: req.user.organizationId,
      },
      include: {
        _count: {
          select: {
            inventory: true,
          },
        },
      },
      orderBy: {
        name: "asc",
      },
    });

    return res.json({
      success: true,
      count: warehouses.length,
      data: warehouses,
    });
  } catch (error) {
    next(error);
  }
}
