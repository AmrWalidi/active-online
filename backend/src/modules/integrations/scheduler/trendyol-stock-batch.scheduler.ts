import { Prisma } from "@prisma/client";
import { prisma } from "../../../config/prisma";

import { checkTrendyolStockBatch } from "../services/trendyol/trendyol-stock-batch-status.service";
import { checkTrendyolPriceBatch } from "../services/trendyol/trendyol-price-batch-status.service";

const POLLING_INTERVAL_MS = 15_000;
const MAX_JOBS_PER_CYCLE = 10;

let pollingTimer: ReturnType<typeof setInterval> | null = null;
let isPolling = false;

async function pollTrendyolBatches() {
  // Prevent overlapping polling cycles.
  if (isPolling) {
    return;
  }

  isPolling = true;

  try {
    const eligibleJobs = await prisma.syncJob.findMany({
      where: {
        operation: {
          in: ["SYNC_STOCK", "SYNC_PRICES"],
        },
        status: "RUNNING",
        store: {
          platform: "TRENDYOL",
        },
        updatedAt: {
          lte: new Date(Date.now() - POLLING_INTERVAL_MS),
        },
      },
      select: {
        id: true,
        organizationId: true,
        operation: true,
        result: true,
      },
      orderBy: {
        updatedAt: "asc",
      },
      take: 50,
    });

    let processedCount = 0;

    for (const job of eligibleJobs) {
      if (processedCount >= MAX_JOBS_PER_CYCLE) {
        break;
      }

      const result =
        job.result &&
        typeof job.result === "object" &&
        !Array.isArray(job.result)
          ? (job.result as Prisma.JsonObject)
          : {};

      // Only poll jobs for which Trendyol accepted a batch.
      if (
        typeof result.batchRequestId !== "string" ||
        !result.batchRequestId.trim()
      ) {
        continue;
      }

      processedCount++;

      try {
        const status =
          job.operation === "SYNC_STOCK"
            ? await checkTrendyolStockBatch({
                organizationId: job.organizationId,
                jobId: job.id,
              })
            : await checkTrendyolPriceBatch({
                organizationId: job.organizationId,
                jobId: job.id,
              });

        if (status.status === "SUCCESS" || status.status === "FAILED") {
          console.log(
            `Trendyol ${job.operation} batch ${job.id} completed with status ${status.status}.`,
          );
        }
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";

        // An in-memory mock batch cannot be recovered after it disappears.
        if (
          process.env.MARKETPLACE_MOCK_MODE === "true" &&
          job.operation === "SYNC_STOCK" &&
          errorMessage === "MOCK_STOCK_BATCH_NOT_FOUND"
        ) {
          const previousResult =
            job.result &&
            typeof job.result === "object" &&
            !Array.isArray(job.result)
              ? (job.result as Prisma.JsonObject)
              : {};

          await prisma.syncJob.updateMany({
            where: {
              id: job.id,
              organizationId: job.organizationId,
              status: "RUNNING",
            },
            data: {
              status: "FAILED",
              finishedAt: new Date(),
              lastError: errorMessage,
              result: {
                ...previousResult,
                batchStatus: "FAILED",
                batchError: errorMessage,
              } as Prisma.InputJsonValue,
            },
          });

          console.warn(
            `Trendyol mock stock job ${job.id} marked FAILED because its in-memory batch no longer exists.`,
          );

          continue;
        }

        // Other errors remain eligible for retry.
        console.error(
          `Trendyol ${job.operation} batch polling failed for job ${job.id}:`,
          errorMessage,
        );
      }
    }
  } catch (error) {
    console.error(
      "Trendyol batch polling cycle failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
  } finally {
    isPolling = false;
  }
}

export function startTrendyolStockBatchPolling() {
  if (pollingTimer) {
    return;
  }

  console.log("Trendyol stock and price batch polling started.");

  // Run once when the server starts.
  void pollTrendyolBatches();

  // Then check every 15 seconds.
  pollingTimer = setInterval(() => {
    void pollTrendyolBatches();
  }, POLLING_INTERVAL_MS);
}
