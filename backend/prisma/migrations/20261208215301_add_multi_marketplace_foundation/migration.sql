-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE', 'ERROR');

-- CreateEnum
CREATE TYPE "SyncJobStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCESS', 'FAILED');

-- CreateEnum
CREATE TYPE "SyncOperation" AS ENUM ('IMPORT_ORDERS', 'SYNC_PRODUCTS', 'SYNC_STOCK', 'SYNC_PRICES', 'PUBLISH_PRODUCT', 'UPDATE_LISTING_STATUS', 'UPDATE_ORDER_STATUS', 'FULL_SYNC');

-- CreateTable
CREATE TABLE "MarketplaceCredential" (
    "id" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "credentialsEncrypted" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "lastValidatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketplaceCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketplaceListing" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "externalProductId" TEXT,
    "status" "ListingStatus" NOT NULL DEFAULT 'DRAFT',
    "syncStatus" "IntegrationSyncStatus",
    "lastSyncedAt" TIMESTAMP(3),
    "lastSyncError" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketplaceListing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketplaceListingVariant" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "externalVariantId" TEXT,
    "externalSku" TEXT,
    "externalBarcode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketplaceListingVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncJob" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "storeId" UUID NOT NULL,
    "operation" "SyncOperation" NOT NULL,
    "status" "SyncJobStatus" NOT NULL DEFAULT 'PENDING',
    "payload" JSONB,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "scheduledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SyncJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceCredential_storeId_key" ON "MarketplaceCredential"("storeId");

-- CreateIndex
CREATE INDEX "MarketplaceListing_organizationId_status_idx" ON "MarketplaceListing"("organizationId", "status");

-- CreateIndex
CREATE INDEX "MarketplaceListing_productId_idx" ON "MarketplaceListing"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceListing_storeId_productId_key" ON "MarketplaceListing"("storeId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceListing_storeId_externalProductId_key" ON "MarketplaceListing"("storeId", "externalProductId");

-- CreateIndex
CREATE INDEX "MarketplaceListingVariant_variantId_idx" ON "MarketplaceListingVariant"("variantId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceListingVariant_listingId_variantId_key" ON "MarketplaceListingVariant"("listingId", "variantId");

-- CreateIndex
CREATE INDEX "SyncJob_storeId_status_scheduledAt_idx" ON "SyncJob"("storeId", "status", "scheduledAt");

-- CreateIndex
CREATE INDEX "SyncJob_organizationId_createdAt_idx" ON "SyncJob"("organizationId", "createdAt");

-- AddForeignKey
ALTER TABLE "MarketplaceCredential" ADD CONSTRAINT "MarketplaceCredential_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceListing" ADD CONSTRAINT "MarketplaceListing_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceListing" ADD CONSTRAINT "MarketplaceListing_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceListing" ADD CONSTRAINT "MarketplaceListing_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceListingVariant" ADD CONSTRAINT "MarketplaceListingVariant_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceListingVariant" ADD CONSTRAINT "MarketplaceListingVariant_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncJob" ADD CONSTRAINT "SyncJob_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
