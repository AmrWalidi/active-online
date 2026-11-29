export type IntegrationSyncStatus = "SUCCESS" | "FAILED";

export interface IntegrationSyncLog {
  id: string;
  status: IntegrationSyncStatus;
  eventType: string;
  externalOrderId: string | null;
  message: string | null;
  createdAt: string;
}

export interface IntegrationHealth {
  id: string;
  name: string;
  platform: string;
  externalStoreId: string | null;
  connectionStatus: string;
  lastSyncedAt: string | null;
  successCount: number;
  failureCount: number;
  lastSuccessfulSync: IntegrationSyncLog | null;
  lastFailedSync: IntegrationSyncLog | null;
  recentLogs: IntegrationSyncLog[];
}

export interface IntegrationHealthResponse {
  success: boolean;
  count: number;
  data: IntegrationHealth[];
}
