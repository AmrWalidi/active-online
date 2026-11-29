-- CreateEnum
CREATE TYPE "IntegrationSyncStatus" AS ENUM ('SUCCESS', 'FAILED');

-- CreateTable
CREATE TABLE "IntegrationSyncLog" (
    "id" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "status" "IntegrationSyncStatus" NOT NULL,
    "eventType" TEXT NOT NULL,
    "externalOrderId" TEXT,
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntegrationSyncLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IntegrationSyncLog_storeId_createdAt_idx" ON "IntegrationSyncLog"("storeId", "createdAt");

-- CreateIndex
CREATE INDEX "IntegrationSyncLog_status_createdAt_idx" ON "IntegrationSyncLog"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "IntegrationSyncLog" ADD CONSTRAINT "IntegrationSyncLog_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
