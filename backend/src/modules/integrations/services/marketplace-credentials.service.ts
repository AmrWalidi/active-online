import { prisma } from "../../../config/prisma";
import {
  encryptCredential,
  decryptCredential,
} from "../../../config/marketplaceEncryption";

export type MarketplaceCredentials = Record<string, string>;

async function verifyStoreOwnership(
  storeId: string,
  organizationId: string,
): Promise<void> {
  const store = await prisma.store.findFirst({
    where: {
      id: storeId,
      organizationId,
    },
    select: {
      id: true,
    },
  });

  if (!store) {
    throw new Error("Marketplace store not found");
  }
}

/**
 * Encrypt and save credentials for a marketplace store.
 */
export async function saveMarketplaceCredentials(
  storeId: string,
  organizationId: string,
  credentials: MarketplaceCredentials,
) {
  await verifyStoreOwnership(storeId, organizationId);

  if (
    !credentials ||
    typeof credentials !== "object" ||
    Array.isArray(credentials) ||
    Object.keys(credentials).length === 0
  ) {
    throw new Error("Valid marketplace credentials are required");
  }

  const serializedCredentials = JSON.stringify(credentials);
  const credentialsEncrypted = encryptCredential(serializedCredentials);

  return prisma.marketplaceCredential.upsert({
    where: {
      storeId,
    },
    create: {
      storeId,
      credentialsEncrypted,
    },
    update: {
      credentialsEncrypted,
      lastValidatedAt: null,
    },
    select: {
      id: true,
      storeId: true,
      expiresAt: true,
      lastValidatedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

/**
 * Retrieve and decrypt credentials for internal connector use.
 */
export async function getMarketplaceCredentials(
  storeId: string,
  organizationId: string,
): Promise<MarketplaceCredentials | null> {
  await verifyStoreOwnership(storeId, organizationId);

  const record = await prisma.marketplaceCredential.findUnique({
    where: {
      storeId,
    },
  });

  if (!record) {
    return null;
  }

  const decrypted = decryptCredential(record.credentialsEncrypted);

  const credentials: unknown = JSON.parse(decrypted);

  if (
    !credentials ||
    typeof credentials !== "object" ||
    Array.isArray(credentials)
  ) {
    throw new Error("Stored marketplace credentials are invalid");
  }

  return credentials as MarketplaceCredentials;
}

/**
 * Delete credentials belonging to a marketplace store.
 */
export async function deleteMarketplaceCredentials(
  storeId: string,
  organizationId: string,
): Promise<void> {
  await verifyStoreOwnership(storeId, organizationId);

  await prisma.marketplaceCredential.deleteMany({
    where: {
      storeId,
    },
  });
}

/**
 * Record a successful marketplace credential validation.
 */
export async function markCredentialsValidated(
  storeId: string,
  organizationId: string,
) {
  await verifyStoreOwnership(storeId, organizationId);

  const result = await prisma.marketplaceCredential.updateMany({
    where: {
      storeId,
    },
    data: {
      lastValidatedAt: new Date(),
    },
  });

  if (result.count === 0) {
    throw new Error("Marketplace credentials not found");
  }
}

export async function getMarketplaceCredentialMetadata(
  storeId: string,
  organizationId: string,
) {
  await verifyStoreOwnership(storeId, organizationId);

  return prisma.marketplaceCredential.findUnique({
    where: { storeId },
    select: {
      id: true,
      storeId: true,
      expiresAt: true,
      lastValidatedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}
