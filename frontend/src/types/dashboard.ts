import type { OrderSource } from "../types/order";

export interface DashboardSummary {
  totalOrders: number;
  statusBreakdown: Record<string, number>;

  totalRevenue: string;
  totalCosts: string;
  totalProfit: string;

  lowStockCount: number;

  lowStockItems: {
    productName: string;
    sku: string;
    warehouse: string;
    availableQuantity: number;
    threshold: number;
  }[];

  production: {
    pending: number;
    inProgress: number;
  };

  unreadNotifications: number;

  recentOrders: {
    id: string;
    orderNumber: string;
    source: OrderSource;
    status: string;
    totalAmount: string;
    currency: string;
    createdAt: string;
    store: {
      name: string;
      platform: string;
    };
  }[];
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}
