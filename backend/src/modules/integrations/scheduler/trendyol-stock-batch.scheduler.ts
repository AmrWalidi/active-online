import { Prisma } from "@prisma/client";
import { prisma } from "../../../config/prisma";
import { checkTrendyolStockBatch } from "../services/trendyol/trendyol-stock-batch-status.service";

const POLLING_INTERVAL_MS = 15_000;
const MAX_JOBS_PER_CYCLE = 10;

let pollingTimer: ReturnType<typeof setInterval> | null = null;
let isPolling = false;

async function pollTrendyolStockBatches() {
  // Prevent overlapping polling cycles.
  if (isPolling) {
    return;
  }

  isPolling = true;

  try {
    const eligibleJobs = await prisma.syncJob.findMany({
      where: {
        operation: "SYNC_STOCK",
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
        const status = await checkTrendyolStockBatch({
          organizationId: job.organizationId,
          jobId: job.id,
        });

        if (status.status === "SUCCESS" || status.status === "FAILED") {
          console.log(
            `Trendyol stock batch ${job.id} completed with status ${status.status}.`,
          );
        }
      } catch (error) {
        // The job remains eligible for a later retry.
        console.error(
          `Trendyol stock batch polling failed for job ${job.id}:`,
          error instanceof Error ? error.message : "Unknown error",
        );
      }
    }
  } catch (error) {
    console.error(
      "Trendyol stock batch polling cycle failed:",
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

  console.log("Trendyol stock batch polling started.");

  // Run once when the server starts.
  void pollTrendyolStockBatches();

  // Then check every 15 seconds.
  pollingTimer = setInterval(() => {
    void pollTrendyolStockBatches();
  }, POLLING_INTERVAL_MS);
}
