import { createHash } from "crypto";
import { prisma } from "../../../config/prisma";
import { createOrderService } from "../../orders/orders.service";
import { MarketplaceOrderInput } from "../schemas/integrations.schemas";
import { MarketplaceOrder } from "../core/marketplace.types";

type ImportOrderOptions = {
  organizationId: string;
  input: MarketplaceOrderInput;
};

type ImportFetchedOrderOptions = {
  organizationId: string;
  storeId: string;
  order: MarketplaceOrder;
};

export async function importTrendyolOrder({
  organizationId,
  input,
}: ImportOrderOptions) {
  // 1. Find the connected Trendyol store.
  const store = await prisma.store.findFirst({
    where: {
      organizationId,
      externalStoreId: input.externalStoreId,
      platform: "TRENDYOL",
      status: "ACTIVE",
    },
  });

  if (!store) {
    throw new Error("STORE_NOT_FOUND");
  }

  // 2. Aggregate items by SKU.
  const itemsBySku = new Map<string, { quantity: number; unitPrice: string }>();

  for (const item of input.items) {
    const existing = itemsBySku.get(item.sku);

    if (existing) {
      if (existing.unitPrice !== item.unitPrice) {
        throw new Error("CONFLICTING_SKU_PRICES");
      }

      existing.quantity += item.quantity;
    } else {
      itemsBySku.set(item.sku, {
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      });
    }
  }

  // 3. Find internal variants and their warehouse stock.
  const variants = await prisma.productVariant.findMany({
    where: {
      organizationId,
      sku: {
        in: Array.from(itemsBySku.keys()),
      },
    },
    include: {
      inventory: {
        include: {
          warehouse: true,
        },
        orderBy: {
          availableQuantity: "desc",
        },
      },
    },
  });

  const variantsBySku = new Map(
    variants.map((variant) => [variant.sku, variant]),
  );

  const orderItems: {
    variantId: string;
    warehouseId: string;
    quantity: number;
    unitPrice: string;
  }[] = [];

  // 4. Allocate requested quantities across warehouses.
  for (const [sku, requested] of itemsBySku) {
    const variant = variantsBySku.get(sku);

    if (!variant) {
      throw new Error(`VARIANT_NOT_FOUND:${sku}`);
    }

    let remainingQuantity = requested.quantity;

    const warehouseStocks = variant.inventory.filter(
      (stock) =>
        stock.warehouse.organizationId === organizationId &&
        stock.availableQuantity > 0,
    );

    for (const stock of warehouseStocks) {
      if (remainingQuantity <= 0) break;

      const allocatedQuantity = Math.min(
        remainingQuantity,
        stock.availableQuantity,
      );

      orderItems.push({
        variantId: variant.id,
        warehouseId: stock.warehouseId,
        quantity: allocatedQuantity,
        unitPrice: requested.unitPrice,
      });

      remainingQuantity -= allocatedQuantity;
    }

    if (remainingQuantity > 0) {
      throw new Error(`INSUFFICIENT_STOCK:${sku}`);
    }
  }

  // 5. Generate a deterministic idempotency key.
  const idempotencyKey = createHash("sha256")
    .update(`${store.id}:${input.externalOrderId}`)
    .digest("hex");

  // Keep the internal order number unique across stores.
  const orderNumber =
    `TRD-${idempotencyKey.slice(0, 12)}-${input.orderNumber}`.slice(0, 100);

  // 6. Create the order through the shared order service.
  return createOrderService({
    organizationId,
    externalOrderId: input.externalOrderId,
    input: {
      storeId: store.id,
      orderNumber,
      customerName: input.customerName,
      idempotencyKey,
      items: orderItems,
    },
    source: "MARKETPLACE",
  });
}

export async function importFetchedTrendyolOrder({
  organizationId,
  storeId,
  order,
}: ImportFetchedOrderOptions) {
  // Resolve the exact Active Online marketplace account.
  const store = await prisma.store.findFirst({
    where: {
      id: storeId,
      organizationId,
      platform: "TRENDYOL",
      status: "ACTIVE",
    },
    select: {
      id: true,
      externalStoreId: true,
    },
  });

  if (!store || !store.externalStoreId) {
    throw new Error("STORE_NOT_FOUND");
  }

  // Convert the connector's normalized order into
  // the existing webhook import input format.
  const input: MarketplaceOrderInput = {
    externalStoreId: store.externalStoreId,
    externalOrderId: order.externalOrderId,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    items: order.items.map((item) => ({
      sku: item.sku,
      quantity: item.quantity,
      unitPrice: item.unitPrice.toString(),
    })),
  };

  // Reuse the existing import implementation.
  return importTrendyolOrder({
    organizationId,
    input,
  });
}
