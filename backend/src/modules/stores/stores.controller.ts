import { Request, Response, NextFunction } from "express";
import { prisma } from "../../config/prisma";

export const getStores = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const organizationId = req.user?.organizationId;

    if (!organizationId) {
      return res.status(401).json({
        success: false,
        message: "Organization not found in authenticated user.",
      });
    }

    const stores = await prisma.store.findMany({
      where: {
        organizationId,
      },
      select: {
        id: true,
        name: true,
        platform: true,
        externalStoreId: true,
        status: true,
        lastSyncedAt: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return res.json({
      success: true,
      count: stores.length,
      data: stores,
    });
  } catch (error) {
    next(error);
  }
};
