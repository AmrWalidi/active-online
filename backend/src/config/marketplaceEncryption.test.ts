import "dotenv/config";
import { encryptCredential, decryptCredential } from "./marketplaceEncryption";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

const originalCredential = "test-trendyol-api-secret-123";

const encrypted = encryptCredential(originalCredential);

assert(
  encrypted !== originalCredential,
  "Credential should not be stored as plain text",
);

const decrypted = decryptCredential(encrypted);

assert(
  decrypted === originalCredential,
  "Decrypted credential does not match original",
);

console.log("PASS: Credential encryption");

const encryptedAgain = encryptCredential(originalCredential);

assert(encryptedAgain !== encrypted, "Encryption should use a new random IV");

console.log("PASS: Random IV generation");

try {
  decryptCredential(encrypted + "00");

  throw new Error("Tampered credential was accepted");
} catch (error) {
  if (
    error instanceof Error &&
    error.message === "Tampered credential was accepted"
  ) {
    throw error;
  }
}

console.log("PASS: Tampered credential detection");

console.log("All encryption tests passed.");
