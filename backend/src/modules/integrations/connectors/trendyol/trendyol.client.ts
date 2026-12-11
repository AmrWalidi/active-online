import { Buffer } from "node:buffer";
import { TrendyolProductBatchResult } from "./trendyol-product.types";

export type TrendyolEnvironment = "PRODUCTION" | "STAGE";

export interface TrendyolClientConfig {
  sellerId: string;
  apiKey: string;
  apiSecret: string;
  environment: TrendyolEnvironment;

  // Use "SelfIntegration" when the software belongs
  // to the seller. Otherwise use the approved
  // integration company name.
  userAgentName: string;

  // Required for international storefront requests.
  storeFrontCode?: string;
}

export interface TrendyolStockBatchItem {
  requestItem?: {
    barcode?: string;
    quantity?: number;
  };
  status: string;
  failureReasons?: string[];
}

export interface TrendyolStockBatchResult {
  batchRequestId: string;
  items: TrendyolStockBatchItem[];
  itemCount?: number;
  failedItemCount?: number;
  batchRequestType?: string;
}

export class TrendyolApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "TrendyolApiError";
  }
}

export class TrendyolClient {
  private readonly baseUrl: string;
  private readonly authorization: string;
  private readonly userAgent: string;

  constructor(private readonly config: TrendyolClientConfig) {
    if (!/^\d+$/.test(config.sellerId)) {
      throw new Error("Invalid Trendyol seller ID");
    }

    if (!config.apiKey || !config.apiSecret) {
      throw new Error("Trendyol API credentials are required");
    }

    if (
      !config.userAgentName ||
      !/^[a-zA-Z0-9]+$/.test(config.userAgentName) ||
      config.userAgentName.length > 30
    ) {
      throw new Error("Invalid Trendyol User-Agent name");
    }

    this.baseUrl =
      config.environment === "STAGE"
        ? "https://stageapigw.trendyol.com"
        : "https://apigw.trendyol.com";

    const encodedCredentials = Buffer.from(
      `${config.apiKey}:${config.apiSecret}`,
    ).toString("base64");

    this.authorization = `Basic ${encodedCredentials}`;

    this.userAgent = `${config.sellerId} - ${config.userAgentName}`;
  }

  async request<T>(
    path: string,
    options: {
      method?: "GET" | "POST" | "PUT" | "DELETE";
      query?: Record<string, string | number | undefined>;
      body?: unknown;
    } = {},
  ): Promise<T> {
    if (!path.startsWith("/") || path.startsWith("//")) {
      throw new Error("Invalid Trendyol API path");
    }

    const url = new URL(path, this.baseUrl);

    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }

    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: this.authorization,
      "User-Agent": this.userAgent,
    };

    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    if (this.config.storeFrontCode) {
      headers["storeFrontCode"] = this.config.storeFrontCode;
    }

    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      throw new TrendyolApiError(
        response.status,
        `Trendyol API request failed with status ${response.status}`,
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  }

  getSellerId(): string {
    return this.config.sellerId;
  }

  async getStockBatchResult(
    batchRequestId: string,
  ): Promise<TrendyolStockBatchResult> {
    const normalizedBatchRequestId = batchRequestId.trim();

    if (!normalizedBatchRequestId) {
      throw new Error("TRENDYOL_BATCH_REQUEST_ID_REQUIRED");
    }

    return this.request<TrendyolStockBatchResult>(
      `/integration/product/sellers/${this.getSellerId()}/products/batch-requests/${encodeURIComponent(normalizedBatchRequestId)}`,
      {
        method: "GET",
      },
    );
  }

  async getProductBatchResult(
    batchRequestId: string,
  ): Promise<TrendyolProductBatchResult> {
    const normalizedBatchRequestId = batchRequestId.trim();

    if (!normalizedBatchRequestId) {
      throw new Error("TRENDYOL_BATCH_REQUEST_ID_REQUIRED");
    }

    return this.request<TrendyolProductBatchResult>(
      `/integration/product/sellers/${this.getSellerId()}/products/batch-requests/${encodeURIComponent(normalizedBatchRequestId)}`,
      {
        method: "GET",
      },
    );
  }
}
