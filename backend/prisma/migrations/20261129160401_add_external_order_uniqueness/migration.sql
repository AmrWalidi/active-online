/*
  Warnings:

  - A unique constraint covering the columns `[storeId,externalOrderId]` on the table `Order` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "Order_storeId_externalOrderId_key" ON "Order"("storeId", "externalOrderId");
