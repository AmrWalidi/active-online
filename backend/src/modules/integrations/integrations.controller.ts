import { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { marketplaceOrderSchema } from "./integrations.schemas";
import { importTrendyolOrder } from "./services/order-import.service";

export async function receiveTrendyolOrder(req: Request, res: Response) {
  try {
    // 1. Verify the webhook secret.
    const expectedSecret = process.env.MARKETPLACE_WEBHOOK_SECRET;
    const receivedSecret = req.header("x-webhook-secret");

    if (!expectedSecret || receivedSecret !== expectedSecret) {
      return res.status(401).json({
        success: false,
        message: "Invalid webhook credentials",
      });
    }

    // 2. Validate the incoming payload.
    const validation = marketplaceOrderSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid marketplace order payload",
        errors: validation.error.flatten(),
      });
    }

    const input = validation.data;

    // 3. Resolve the organization from the connected Trendyol store.
    const store = await prisma.store.findFirst({
      where: {
        externalStoreId: input.externalStoreId,
        platform: "TRENDYOL",
        status: "ACTIVE",
      },
      select: {
        organizationId: true,
      },
    });

    if (!store) {
      return res.status(404).json({
        success: false,
        message: "Connected Trendyol store not found",
      });
    }

    // 4. Import the order.
    const order = await importTrendyolOrder({
      organizationId: store.organizationId,
      input,
    });

    return res.status(201).json({
      success: true,
      message: "Trendyol order imported successfully",
      data: {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        success: false,
        message: "This marketplace order has already been imported",
      });
    }
    if (error instanceof Error) {
      if (error.message === "STORE_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Connected Trendyol store not found",
        });
      }

      if (error.message === "WAREHOUSE_NOT_FOUND") {
        return res.status(409).json({
          success: false,
          message: "No warehouse is configured for this organization",
        });
      }

      if (
        error.message === "CONFLICTING_SKU_PRICES" ||
        error.message.startsWith("VARIANT_NOT_FOUND:") ||
        error.message.startsWith("INSUFFICIENT_STOCK:")
      ) {
        return res.status(409).json({
          success: false,
          message: error.message,
        });
      }
    }

    console.error("Trendyol webhook error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to import marketplace order",
    });
  }
}
