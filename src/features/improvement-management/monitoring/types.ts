import type {
  AdminPlanItem,
  AdminPlanPageLayout,
  AdminPlanSummary,
} from "@/features/improvement-management/action-plans/admin-monitoring";
import type {
  AdminRecommendationItem,
  AdminRecommendationSummary,
} from "@/features/improvement-management/recommendations/admin-presentation";
import type { RecommendationStatus } from "@/shared/domain/recommendation-status";
import type { AdminPlanView } from "@/features/improvement-management/action-plans/admin-monitoring";

export type AdminActionPlanLayout = AdminPlanPageLayout;
type AdminRecommendationLayout = "list" | "organization";

export type AdminPlanCardFilter = null | "in_progress" | "completed" | "overdue";

export type AdminRecommendationCardFilter =
  | null
  | "without_plan"
  | "executing"
  | "completed"
  | "overdue";

export type AdminActionPlanMonitoringQuery = {
  organizationId?: string;
  formId?: string;
  cycleId?: string;
  view?: "" | AdminPlanView;
  search?: string;
  from?: string;
  to?: string;
  cardFilter?: AdminPlanCardFilter;
  layout?: AdminActionPlanLayout;
  page?: number;
  pageSize?: number;
};

export type AdminRecommendationMonitoringQuery = {
  organizationId?: string;
  formId?: string;
  cycleId?: string;
  axisId?: string;
  status?: "" | RecommendationStatus;
  search?: string;
  from?: string;
  to?: string;
  cardFilter?: AdminRecommendationCardFilter;
  layout?: AdminRecommendationLayout;
  page?: number;
  pageSize?: number;
};

type AdminMonitoringResult<TItem, TSummary, TLayout extends string> = {
  items: TItem[];
  summary: TSummary;
  /** Total de ações após filtros e filtro de card. */
  total: number;
  /** Total da unidade paginada: ações, seções ou organizações. */
  paginationTotal: number;
  page: number;
  pageSize: number;
  totalPages: number;
  layout: TLayout;
  selectedCycleLabel: string | null;
};

export type AdminActionPlanMonitoringResult = AdminMonitoringResult<
  AdminPlanItem,
  AdminPlanSummary,
  AdminActionPlanLayout
> & {
  /** Mesma unidade de paginationTotal, antes do filtro do indicador. */
  scopeTotal: number;
};

export type AdminRecommendationMonitoringResult = AdminMonitoringResult<
  AdminRecommendationItem,
  AdminRecommendationSummary,
  AdminRecommendationLayout
>;
