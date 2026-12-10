import "dotenv/config";
import app from "./app";
import { detectOverdueProductionStages } from "./modules/notifications/notifications.scheduler";
import { detectDelayedOrders } from "./modules/notifications/order-delay.scheduler";
import { startTrendyolStockBatchPolling } from "./modules/integrations/scheduler/trendyol-stock-batch.scheduler";

const PORT = process.env.PORT || 5000;

async function runOverdueDetection() {
  try {
    const result = await detectOverdueProductionStages();

    const orderResult = await detectDelayedOrders();

    if (orderResult.createdCount > 0) {
      console.log(
        `Order delay detection: checked ${orderResult.checkedCount} orders, created ${orderResult.createdCount} notifications.`,
      );
    }

    if (result.createdCount > 0) {
      console.log(
        `Overdue detection: checked ${result.checkedCount} stages, created ${result.createdCount} notifications.`,
      );
    }
  } catch (error) {
    console.error("Overdue detection failed:", error);
  }
}

app.listen(PORT, () => {
  console.log(`Active Online API running on port ${PORT}`);

  // Run once when the server starts.
  void runOverdueDetection();

  // Check for overdue production stages every minute.
  setInterval(() => {
    void runOverdueDetection();
  }, 60_000);

  startTrendyolStockBatchPolling();
});
