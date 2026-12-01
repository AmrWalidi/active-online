export type ProductionStageType =
  | "RECEIVED"
  | "INVENTORY_VERIFICATION"
  | "PRODUCTION"
  | "PRINTING_PREPARATION"
  | "QUALITY_CONTROL"
  | "PACKAGING"
  | "SHIPPING"
  | "DELIVERED";

export type StageStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "BLOCKED";

export interface AssignedEmployee {
  id: string;
  name: string;
  email: string;
}

export interface ProductionStage {
  id: string;
  orderId: string;
  stage: ProductionStageType;
  status: StageStatus;
  assignedToId: string | null;
  assignedTo: AssignedEmployee | null;
  startedAt: string | null;
  completedAt: string | null;
  dueAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductionStagesResponse {
  success: boolean;
  data: ProductionStage[];
}

export interface UpdateProductionStageInput {
  status: StageStatus;
  dueAt?: string | null;
}

export interface AssignProductionStageInput {
  assignedToId: string | null;
}
