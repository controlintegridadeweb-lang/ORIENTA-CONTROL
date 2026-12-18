import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
} from "lucide-react";
import type { ActionPlanListItem } from "./types";
import type { ActionPlanAction } from "./domain-model";
import type { PlanStatus } from "./schemas";
import {
  completionAwaitsAcceptance,
  displayedActionProgress,
} from "./plan-progress";
import type { RecommendationStatus } from "@/shared/domain/recommendation-status";
import { structuralAxisOrderIndex } from "@/shared/domain/axis";
import { formSurface } from "@/shared/layout/form-surface";

export type AdminPlanPageLayout = "list" | "section" | "organization";
import { ACTION_PLAN_REGISTRY } from "@/shared/ui/status-registry";

export type StatusMeta = {
  label: string;
  description: string;
  icon: LucideIcon;
  badgeClasses: string;
  columnBg: string;
};

export const STATUS_META: Record<PlanStatus, StatusMeta> = Object.fromEntries(
  (Object.keys(ACTION_PLAN_REGISTRY) as PlanStatus[]).map((k) => {
    const e = ACTION_PLAN_REGISTRY[k];
    return [
      k,
      {
        label: e.label,
        description: e.description ?? "",
        icon: e.icon!,
        badgeClasses: e.colorClass,
        columnBg: e.columnBg ?? "",
      },
    ];
  }),
) as Record<PlanStatus, StatusMeta>;

export type RiskLevel = "healthy" | "low" | "medium" | "high";

export type RiskMeta = {
  label: string;
  description: string;
  icon: LucideIcon;
  badgeClasses: string;
};

export const RISK_META: Record<RiskLevel, RiskMeta> = {
  healthy: {
    label: "Saudável",
    description: "Execução em dia.",
    icon: ShieldCheck,
    badgeClasses: formSurface.badge.brand,
  },
  low: {
    label: "Baixo risco",
    icon: ShieldQuestion,
    badgeClasses: formSurface.badge.neutral,
    description: "",
  },
  medium: {
    label: "Médio risco",
    icon: AlertTriangle,
    badgeClasses: formSurface.badge.warning,
    description: "",
  },
  high: {
    label: "Alto risco",
    icon: ShieldAlert,
    badgeClasses: formSurface.badge.danger,
    description: "",
  },
};


/** Progresso persistido da ação; ausência → 0. */
export function progressFromAction(
  plan: { progressPercentage: number } | null | undefined,
): number {
  return plan?.progressPercentage ?? 0;
}

const MS_PER_DAY = 86_400_000;

function daysSince(iso: string | null | undefined, now: Date = new Date()): number | null {
  if (!iso) return null;
  const ref = new Date(iso);
  if (Number.isNaN(ref.getTime())) return null;
  return Math.max(0, Math.floor((now.getTime() - ref.getTime()) / MS_PER_DAY));
}

function lastActivityLabel(iso: string | null | undefined, now: Date = new Date()): string {
  const days = daysSince(iso, now);
  if (days == null) return "Sem atualização";
  if (days === 0) return "Hoje";
  if (days === 1) return "Ontem";
  return `Há ${days} dias`;
}

export type AdminPlanView =
  | PlanStatus
  | "overdue"
  | "deadline_change"
  | "adjustment_requested"
  | "awaiting_approval"
  | "execution_accepted";

/** Situação da recomendação que o filtro do plano recorta, além do estado da ação. */
export const PLAN_RECOMMENDATION_SITUATION_VIEWS = {
  adjustment_requested: "adjustment_requested",
  awaiting_approval: "awaiting_approval",
  execution_accepted: "completed",
} as const satisfies Record<string, RecommendationStatus>;

export function recommendationStatusForPlanView(
  view: AdminPlanView,
): RecommendationStatus | null {
  if (view in PLAN_RECOMMENDATION_SITUATION_VIEWS) {
    return PLAN_RECOMMENDATION_SITUATION_VIEWS[view as keyof typeof PLAN_RECOMMENDATION_SITUATION_VIEWS];
  }
  return null;
}

/** Atraso é uma visão derivada do SLA, nunca um estado gravável. */
export function derivePlanView(row: ActionPlanListItem, _now: Date = new Date()): AdminPlanView {
  const plan = row.plans[0] ?? null;
  if (!plan) return "not_started";
  if (row.slaLabel === "overdue") return "overdue";
  return plan.status;
}

export function deriveRiskScore(row: ActionPlanListItem, now: Date = new Date()): number {
  const plan = row.plans[0] ?? null;
  if (!plan) return 50;
  if (plan.status === "completed") return 0;
  if (plan.status === "cancelled") return 10;
  let score = 0;
  if (row.slaLabel === "overdue") score += 40;
  else if (row.slaLabel === "due_soon") score += 15;
  const days = daysSince(plan.updatedAt, now);
  if (days != null && days > 14) score += 20;
  if (plan.progressPercentage <= 25) score += 20;
  if (!plan.responsibleName?.trim()) score += 10;
  return Math.max(0, Math.min(100, score));
}

export function riskLevelFromScore(score: number, hasPlan: boolean, completed: boolean): RiskLevel {
  if (completed) return "healthy";
  if (!hasPlan) return "medium";
  if (score >= 60) return "high";
  if (score >= 30) return "medium";
  return "low";
}

export type AdminPlanItem = {
  rowKey: string;
  recommendationId: string;
  questionId: string;
  planId: string | null;
  organizationId: string;
  organizationName: string;
  formId: string;
  cycleId: string;
  periodLabel: string;
  formName: string;
  formVersion: number;
  axisId: string;
  axisName: string;
  sectionId: string;
  sectionName: string;
  sectionOrder: number;
  questionOrder: number;
  questionPrompt: string;
  recommendationText: string;
  recommendationType: string;
  recommendationStatus: RecommendationStatus;
  view: AdminPlanView;
  riskScore: number;
  risk: RiskLevel;
  hasPlan: boolean;
  isOverdue: boolean;
  isDueSoon: boolean;
  planStatus: PlanStatus | null;
  actionText: string;
  observations: string | null;
  responsibleName: string;
  responsibleSector: string;
  startDate: string | null;
  dueDate: string | null;
  updatedAt: string | null;
  lastActivityLabel: string;
  progress: number;
  totalActionsForRecommendation: number;
  slaLabel: ActionPlanListItem["slaLabel"];
  pendingDeadlineChangeRequest: boolean;
  /** Criação da ação; ordena A1, A2 junto com o id. */
  actionCreatedAt?: string | null;
  /** Posição da ação na seção inteira, independente da página. */
  sectionActionNumber?: number | null;
};

export function toAdminPlanItem(row: ActionPlanListItem, now: Date = new Date()): AdminPlanItem {
  const plan = row.plans[0] ?? null;
  const view = derivePlanView(row, now);
  const completed = plan?.status === "completed";
  const riskScore = deriveRiskScore(row, now);
  return {
    rowKey: `${row.recommendationId}:${plan?.id ?? "none"}`,
    recommendationId: row.recommendationId,
    questionId: row.questionId,
    planId: plan?.id ?? null,
    organizationId: row.organizationId,
    organizationName: row.organizationName,
    formId: row.formId,
    cycleId: row.cycleId ?? "",
    periodLabel: row.periodLabel ?? "",
    formName: row.formName,
    formVersion: row.formVersion,
    axisId: row.axisId ?? "",
    axisName: row.axisName,
    sectionId: row.sectionId,
    sectionName: row.sectionName,
    sectionOrder: row.sectionOrder,
    questionOrder: row.questionOrder,
    questionPrompt: row.questionPrompt,
    recommendationText: row.recommendationText,
    recommendationType: row.recommendationType,
    recommendationStatus: row.recommendationStatus,
    view,
    riskScore,
    risk: riskLevelFromScore(riskScore, row.plans.length > 0, completed),
    hasPlan: row.plans.length > 0,
    isOverdue: view === "overdue",
    isDueSoon: row.slaLabel === "due_soon",
    planStatus: plan?.status ?? null,
    actionText: plan?.actionText ?? "",
    observations: plan?.observations ?? null,
    responsibleName: plan?.responsibleName ?? "",
    responsibleSector: plan?.responsibleSector ?? "",
    startDate: plan?.startDate || null,
    dueDate: plan?.dueDate || null,
    updatedAt: plan?.updatedAt || null,
    lastActivityLabel: lastActivityLabel(plan?.updatedAt, now),
    progress: progressFromAction(plan),
    totalActionsForRecommendation: row.recommendationActionCount ?? row.plans.length,
    slaLabel: row.slaLabel,
    pendingDeadlineChangeRequest: plan?.pendingDeadlineChangeRequest === true,
    actionCreatedAt: plan?.createdAt ?? null,
  };
}

export type OrganizationSummary = {
  organizationId: string;
  organizationName: string;
  total: number;
  inProgress: number;
  withoutPlan: number;
  overdue: number;
  completed: number;
  highRisk: number;
  averageProgress: number;
  executionPct: number;
};

export function groupByOrganization(items: AdminPlanItem[]): OrganizationSummary[] {
  const map = new Map<string, AdminPlanItem[]>();
  for (const i of items) {
    const arr = map.get(i.organizationId) ?? [];
    arr.push(i);
    map.set(i.organizationId, arr);
  }
  const groups: OrganizationSummary[] = [];
  for (const [orgId, rows] of map) {
    let progressSum = 0;
    const counters: OrganizationSummary = {
      organizationId: orgId,
      organizationName: rows[0]?.organizationName ?? "(org)",
      total: rows.length,
      inProgress: 0,
      withoutPlan: 0,
      overdue: 0,
      completed: 0,
      highRisk: 0,
      averageProgress: 0,
      executionPct: 0,
    };
    for (const r of rows) {
      progressSum += displayedPlanProgress(r);
      if (countsAsInProgressCard(r)) {
        counters.inProgress += 1;
      }
      if (!r.hasPlan) counters.withoutPlan += 1;
      if (r.isOverdue) counters.overdue += 1;
      if (countsAsCompletedCard(r)) {
        counters.completed += 1;
      }
      if (r.risk === "high") counters.highRisk += 1;
    }
    counters.averageProgress =
      counters.total === 0 ? 0 : Math.round(progressSum / counters.total);
    counters.executionPct =
      counters.total === 0 ? 0 : Math.round((counters.completed / counters.total) * 100);
    groups.push(counters);
  }
  return groups.sort(
    (a, b) =>
      b.highRisk - a.highRisk
      || b.overdue - a.overdue
      || a.organizationName.localeCompare(b.organizationName, "pt-BR")
      || a.organizationId.localeCompare(b.organizationId),
  );
}

export type AdminPlanSummary = {
  total: number;
  inProgress: number;
  completed: number;
  overdue: number;
  withoutResponsible: number;
  dueSoon: number;
  highRisk: number;
  lowProgress: number;
};

export function summarize(items: readonly AdminPlanItem[]): AdminPlanSummary {
  const s: AdminPlanSummary = {
    total: items.length,
    inProgress: 0,
    completed: 0,
    overdue: 0,
    withoutResponsible: 0,
    dueSoon: 0,
    highRisk: 0,
    lowProgress: 0,
  };
  for (const i of items) {
    if (countsAsCompletedCard(i)) {
      s.completed += 1;
    }
    if (countsAsInProgressCard(i)) {
      s.inProgress += 1;
    }
    if (i.isOverdue) s.overdue += 1;
    if (i.isDueSoon) s.dueSoon += 1;
    if (i.hasPlan && !i.responsibleName?.trim()) s.withoutResponsible += 1;
    if (i.risk === "high") s.highRisk += 1;
    if (i.hasPlan && i.progress <= 25) s.lowProgress += 1;
  }
  return s;
}

type AdminPlanCardFilter = "in_progress" | "completed" | "overdue";

/** Mesmo recorte do card: não iniciada ou em execução, e o atraso fica no outro card. */
function countsAsInProgressCard(item: AdminPlanItem): boolean {
  return item.hasPlan && (item.view === "in_progress" || item.view === "not_started");
}

/**
 * Conclusão que entra no card. Ação em aguardando aceite continua finalizada no banco,
 * mas a execução ainda não vale.
 */
function countsAsCompletedCard(item: AdminPlanItem): boolean {
  return item.planStatus === "completed"
    && item.recommendationStatus !== "awaiting_approval";
}

/** Percentual exibido: ajuste aberto e aceite pendente não usam o valor gravado. */
function displayedPlanProgress(item: AdminPlanItem): number {
  return displayedActionProgress(item.progress, {
    cancelled: item.planStatus === "cancelled",
    adjustmentRequested: item.recommendationStatus === "adjustment_requested",
    provisionInformed: item.recommendationStatus === "adjustment_requested" ? null : true,
    awaitingAcceptance: completionAwaitsAcceptance(
      item.recommendationStatus,
      item.planStatus ?? "",
    ),
  });
}

function matchesAdminPlanCard(item: AdminPlanItem, cardFilter: AdminPlanCardFilter): boolean {
  if (cardFilter === "in_progress") {
    return countsAsInProgressCard(item);
  }
  if (cardFilter === "completed") return countsAsCompletedCard(item);
  return item.isOverdue;
}

/**
 * Na seção e na organização, o filtro escolhe a seção.
 * A lista recebe as outras ações da mesma seção para o selo e o progresso ficarem reais.
 */
function actionsOnMatchingSections(
  matched: readonly AdminPlanItem[],
  sectionContext: readonly AdminPlanItem[] | undefined,
  layout: AdminPlanPageLayout,
): AdminPlanItem[] {
  if (!sectionContext || layout === "list") return [...matched];
  const keys = new Set(matched.map((item) => sectionKey(item)));
  const matchedKeys = new Set(matched.map((item) => item.rowKey));
  const siblings = sectionContext.filter(
    (item) => keys.has(sectionKey(item)) && !matchedKeys.has(item.rowKey),
  );
  return [...matched, ...siblings];
}

function sectionKey(item: AdminPlanItem): string {
  return `${item.cycleId}\u0000${item.sectionId}`;
}

/** Ordem do diagnóstico: ciclo, eixo institucional, seção e ação. */
function compareDiagnosticOrder(left: AdminPlanItem, right: AdminPlanItem): number {
  return left.cycleId.localeCompare(right.cycleId)
    || structuralAxisOrderIndex(left.axisName) - structuralAxisOrderIndex(right.axisName)
    || left.axisName.localeCompare(right.axisName, "pt-BR")
    || left.sectionOrder - right.sectionOrder
    || left.sectionName.localeCompare(right.sectionName, "pt-BR")
    || left.sectionId.localeCompare(right.sectionId)
    || left.questionOrder - right.questionOrder
    || left.recommendationId.localeCompare(right.recommendationId)
    || (left.actionCreatedAt ?? "").localeCompare(right.actionCreatedAt ?? "")
    || (left.planId ?? "").localeCompare(right.planId ?? "");
}

function distinctCount(items: readonly AdminPlanItem[], key: (item: AdminPlanItem) => string): number {
  return new Set(items.map(key)).size;
}

/**
 * Pagina um conjunto já recortado pela situação.
 * Os indicadores saem do conjunto inteiro; o card restringe só a lista.
 * A página usa a mesma unidade da visão: ação, seção inteira ou organização.
 */
export function pageAdminPlanItems(
  items: readonly AdminPlanItem[],
  options: {
    page: number;
    pageSize: number;
    layout: AdminPlanPageLayout;
    cardFilter?: AdminPlanCardFilter | null;
    /** Ações do mesmo escopo, antes do recorte de situação, para completar a seção. */
    sectionContext?: readonly AdminPlanItem[];
  },
): {
  items: AdminPlanItem[];
  summary: AdminPlanSummary;
  total: number;
  paginationTotal: number;
  scopeTotal: number;
  page: number;
  pageSize: number;
  totalPages: number;
  layout: AdminPlanPageLayout;
} {
  const pageSize = Math.max(1, options.pageSize);
  const summary = summarize(items);
  const cardFilter = options.cardFilter;
  const matched = cardFilter
    ? items.filter((item) => matchesAdminPlanCard(item, cardFilter))
    : [...items];
  const layout = options.layout;
  const visible = actionsOnMatchingSections(matched, options.sectionContext, layout);

  if (layout === "organization") {
    const orgOrder = groupByOrganization(visible).map((group) => group.organizationId);
    const totalPages = Math.max(1, Math.ceil(orgOrder.length / pageSize));
    const page = Math.min(Math.max(1, options.page), totalPages);
    const pageOrgIds = orgOrder.slice((page - 1) * pageSize, page * pageSize);
    const rank = new Map(pageOrgIds.map((id, index) => [id, index]));
    return {
      items: visible
        .filter((item) => rank.has(item.organizationId))
        .sort((left, right) =>
          (rank.get(left.organizationId) ?? 0) - (rank.get(right.organizationId) ?? 0)
          || compareDiagnosticOrder(left, right),
        ),
      summary,
      total: matched.length,
      paginationTotal: orgOrder.length,
      scopeTotal: distinctCount(items, (item) => item.organizationId),
      page,
      pageSize,
      totalPages,
      layout,
    };
  }

  if (layout === "section") {
    const ordered = [...visible].sort(compareDiagnosticOrder);
    const sectionOrder: string[] = [];
    const seen = new Set<string>();
    for (const item of ordered) {
      const key = sectionKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      sectionOrder.push(key);
    }
    const totalPages = Math.max(1, Math.ceil(sectionOrder.length / pageSize));
    const page = Math.min(Math.max(1, options.page), totalPages);
    const pageKeys = new Set(sectionOrder.slice((page - 1) * pageSize, page * pageSize));
    return {
      items: ordered.filter((item) => pageKeys.has(sectionKey(item))),
      summary,
      total: matched.length,
      paginationTotal: sectionOrder.length,
      scopeTotal: distinctCount(items, sectionKey),
      page,
      pageSize,
      totalPages,
      layout,
    };
  }

  const ordered = [...visible].sort(compareDiagnosticOrder);
  const totalPages = Math.max(1, Math.ceil(ordered.length / pageSize));
  const page = Math.min(Math.max(1, options.page), totalPages);
  const start = (page - 1) * pageSize;
  return {
    items: ordered.slice(start, start + pageSize),
    summary,
    total: matched.length,
    paginationTotal: ordered.length,
    scopeTotal: items.length,
    page,
    pageSize,
    totalPages,
    layout: "list",
  };
}

/** Adapta uma linha administrativa de monitoramento para a ação canônica de leitura. */
export function actionFromAdminPlanItem(item: AdminPlanItem): ActionPlanAction | null {
  if (!item.planId || !item.planStatus) return null;
  return {
    id: item.planId,
    actionText: item.actionText,
    startDate: item.startDate ?? "",
    dueDate: item.dueDate ?? "",
    responsibleSector: item.responsibleSector,
    responsibleUserId: null,
    responsibleName: item.responsibleName,
    progressPercentage: item.progress,
    status: item.planStatus,
    observations: item.observations,
    updatedAt: item.updatedAt ?? "",
    revision: 1,
    documents: [],
    slaLabel: item.slaLabel,
    pendingDeadlineChangeRequest: item.pendingDeadlineChangeRequest,
    createdAt: item.actionCreatedAt ?? undefined,
    ...(item.sectionActionNumber != null
      ? { sectionActionNumber: item.sectionActionNumber }
      : {}),
  };
}
