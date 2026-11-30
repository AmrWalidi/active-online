import { Request, Response, NextFunction } from "express";
import { prisma } from "../../config/prisma";
import { createStoreSchema, updateStoreSchema } from "./stores.schemas";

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
      where: { organizationId },
      select: {
        id: true,
        name: true,
        platform: true,
        externalStoreId: true,
        status: true,
        lastSyncedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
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

export const createStore = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const organizationId = req.user?.organizationId;
    const userId = req.user?.id;

    if (!organizationId) {
      return res.status(401).json({
        success: false,
        message: "Organization not found in authenticated user.",
      });
    }

    const validation = createStoreSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid store data.",
        errors: validation.error.flatten(),
      });
    }

    const { name, platform, externalStoreId } = validation.data;

    const store = await prisma.$transaction(async (tx) => {
      const createdStore = await tx.store.create({
        data: {
          organizationId,
          name,
          platform,
          externalStoreId: externalStoreId ?? null,
          status: "PENDING",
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
      });

      await tx.activityLog.create({
        data: {
          organizationId,
          userId: userId ?? null,
          action: "STORE_CREATED",
          entityType: "STORE",
          entityId: createdStore.id,
          metadata: {
            name: createdStore.name,
            platform: createdStore.platform,
          },
        },
      });

      return createdStore;
    });

    return res.status(201).json({
      success: true,
      message: "Store created successfully.",
      data: store,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        success: false,
        message:
          "A store with this platform and external store ID already exists.",
      });
    }

    next(error);
  }
};

export const updateStore = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const organizationId = req.user?.organizationId;
    const userId = req.user?.id;
    const storeId = req.params.id;

    if (!organizationId) {
      return res.status(401).json({
        success: false,
        message: "Organization not found in authenticated user.",
      });
    }

    if (typeof storeId !== "string" || !storeId) {
      return res.status(400).json({
        success: false,
        message: "Store ID is required.",
      });
    }

    const validation = updateStoreSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid store data.",
        errors: validation.error.flatten(),
      });
    }

    const existingStore = await prisma.store.findFirst({
      where: {
        id: storeId,
        organizationId,
      },
    });

    if (!existingStore) {
      return res.status(404).json({
        success: false,
        message: "Store not found.",
      });
    }

    const store = await prisma.$transaction(async (tx) => {
      const updatedStore = await tx.store.update({
        where: { id: storeId },
        data: validation.data,
        select: {
          id: true,
          name: true,
          platform: true,
          externalStoreId: true,
          status: true,
          lastSyncedAt: true,
          createdAt: true,
        },
      });

      await tx.activityLog.create({
        data: {
          organizationId,
          userId: userId ?? null,
          action: "STORE_UPDATED",
          entityType: "STORE",
          entityId: updatedStore.id,
          metadata: {
            changes: validation.data,
          },
        },
      });

      return updatedStore;
    });

    return res.json({
      success: true,
      message: "Store updated successfully.",
      data: store,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        success: false,
        message:
          "A store with this platform and external store ID already exists.",
      });
    }

    next(error);
  }
};
