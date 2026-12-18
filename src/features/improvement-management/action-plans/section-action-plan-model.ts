import { structuralAxisOrderIndex } from "@/shared/domain/axis";
import {
  deriveRecommendationStatus,
  type RecommendationStatus,
} from "@/shared/domain/recommendation-status";
import { compareActionPlanActions, type ActionPlanAction } from "./domain-model";
import { completionAwaitsAcceptance, displayedActionProgress } from "./plan-progress";

export type SectionActionPlanSource = {
  cycleId: string;
  formName: string;
  periodLabel: string;
  organizationName: string;
  axisId: string;
  axisName: string;
  sectionId: string;
  sectionName: string;
  sectionOrder: number;
  questionId: string;
  questionOrder: number;
  recommendationId: string;
  questionPrompt: string;
  recommendationText: string;
  recommendationStatus?: RecommendationStatus;
  actions: ActionPlanAction[];
};

export type SectionActionPlanRecommendation = {
  recommendationId: string;
  questionId: string;
  questionOrder: number;
  questionPrompt: string;
  recommendationText: string;
  recommendationStatus: RecommendationStatus;
  actions: ActionPlanAction[];
};

export type SectionOriginQuestion = {
  id: string;
  prompt: string;
  order: number;
};

export type SectionActionPlanMetrics = {
  totalActions: number;
  activeActions: number;
  notStartedActions: number;
  inProgressActions: number;
  completedActions: number;
  /** Conclusão em 100% cujo aceite ainda não ocorreu. Não entra em "não iniciada". */
  awaitingAcceptanceActions: number;
  cancelledActions: number;
  overdueActions: number;
  progressPercentage: number;
};

export type SectionActionPlanGroup = {
  key: string;
  cycleId: string;
  formName: string;
  periodLabel: string;
  organizationName: string;
  axisId: string;
  axisName: string;
  axisOrder: number;
  sectionId: string;
  sectionName: string;
  sectionOrder: number;
  sectionDisplayNumber: number;
  recommendations: SectionActionPlanRecommendation[];
  actions: Array<ActionPlanAction & { recommendationId: string }>;
  metrics: SectionActionPlanMetrics;
};

export type SectionActionPlanAxisGroup = {
  key: string;
  cycleId: string;
  formName: string;
  periodLabel: string;
  organizationName: string;
  axisId: string;
  axisName: string;
  axisOrder: number;
  sections: SectionActionPlanGroup[];
};

type MutableRecommendation = Omit<SectionActionPlanRecommendation, "actions" | "recommendationStatus"> & {
  actions: Map<string, ActionPlanAction>;
  explicitStatus?: RecommendationStatus;
};

function resolveRecommendationStatus(
  actions: readonly ActionPlanAction[],
  explicit?: RecommendationStatus,
): RecommendationStatus {
  if (explicit) return explicit;
  return deriveRecommendationStatus(actions, false, { allCompletedActionsApproved: false });
}

type MutableSection = Omit<SectionActionPlanGroup, "recommendations" | "actions" | "metrics" | "sectionDisplayNumber"> & {
  recommendations: Map<string, MutableRecommendation>;
};

type MutableAxis = Omit<SectionActionPlanAxisGroup, "sections"> & {
  sections: Map<string, MutableSection>;
};

function computeMetrics(
  recommendations: readonly SectionActionPlanRecommendation[],
  displayedProgress?: (
    action: ActionPlanAction,
    recommendation: SectionActionPlanRecommendation,
  ) => number,
): SectionActionPlanMetrics {
  let activeActions = 0;
  let notStartedActions = 0;
  let inProgressActions = 0;
  let completedActions = 0;
  let awaitingAcceptanceActions = 0;
  let cancelledActions = 0;
  let overdueActions = 0;
  let progressSum = 0;
  let totalActions = 0;

  for (const recommendation of recommendations) {
    for (const action of recommendation.actions) {
      totalActions += 1;
      if (action.status === "cancelled") {
        cancelledActions += 1;
        continue;
      }
      const stored = action.progressPercentage;
      const progress = displayedProgress ? displayedProgress(action, recommendation) : stored;
      const awaitsAcceptance = completionAwaitsAcceptance(
        recommendation.recommendationStatus,
        action.status,
      );
      activeActions += 1;
      progressSum += progress;
      const countsStoredCompletion = progress === stored;
      if (awaitsAcceptance) {
        awaitingAcceptanceActions += 1;
      } else if (progress >= 100 || (countsStoredCompletion && action.status === "completed")) {
        completedActions += 1;
      } else if (progress > 0) {
        inProgressActions += 1;
      } else {
        notStartedActions += 1;
      }
      if (action.slaLabel === "overdue" && progress < 100 && !awaitsAcceptance) {
        overdueActions += 1;
      }
    }
  }

  return {
    totalActions,
    activeActions,
    notStartedActions,
    inProgressActions,
    completedActions,
    awaitingAcceptanceActions,
    cancelledActions,
    overdueActions,
    progressPercentage: activeActions === 0 ? 0 : Math.round(progressSum / activeActions),
  };
}

/** Média e contagem pelo percentual que ainda conta, sem alterar o valor gravado na ação. */
export function sectionMetricsWithDisplayedProgress(
  recommendations: readonly SectionActionPlanRecommendation[],
  displayedProgress: (
    action: ActionPlanAction,
    recommendation: SectionActionPlanRecommendation,
  ) => number,
): SectionActionPlanMetrics {
  return computeMetrics(recommendations, displayedProgress);
}

/**
 * Nas listas, o ajuste aberto ainda não tem a leitura das orientações.
 * O percentual anterior fica de fora até a tela da seção confirmar a correção.
 */
export function sectionMetricsWhileAdjustmentUnconfirmed(
  section: Pick<SectionActionPlanGroup, "recommendations">,
): SectionActionPlanMetrics {
  return computeMetrics(section.recommendations, (action, recommendation) =>
    displayedActionProgress(action.progressPercentage, {
      cancelled: action.status === "cancelled",
      adjustmentRequested: recommendation.recommendationStatus === "adjustment_requested",
      provisionInformed:
        recommendation.recommendationStatus === "adjustment_requested" ? null : true,
      awaitingAcceptance: completionAwaitsAcceptance(
        recommendation.recommendationStatus,
        action.status,
      ),
    }),
  );
}

function sourceScopeKey(source: SectionActionPlanSource): string {
  return `${source.cycleId}\u0000${source.axisId || source.axisName}`;
}

function sourceSectionKey(source: SectionActionPlanSource): string {
  return `${source.cycleId}\u0000${source.sectionId || source.sectionName}`;
}

function compareActions(a: ActionPlanAction, b: ActionPlanAction): number {
  if (a.sectionActionNumber != null && b.sectionActionNumber != null) {
    return a.sectionActionNumber - b.sectionActionNumber || compareActionPlanActions(a, b);
  }
  return compareActionPlanActions(a, b);
}

/**
 * Read model de apresentação do Plano de integridade e compliance na lógica de guarda-chuva:
 * Diagnóstico → Eixo → Seção → Plano da seção → Ações.
 *
 * A recomendação continua como vínculo de origem de cada ação, mas deixa de ser
 * o agrupador principal da execução. Nenhum dado é persistido ou duplicado.
 */
export function buildSectionActionPlanHierarchy(
  sources: readonly SectionActionPlanSource[],
): SectionActionPlanAxisGroup[] {
  const axes = new Map<string, MutableAxis>();

  for (const source of sources) {
    const axisKey = sourceScopeKey(source);
    let axis = axes.get(axisKey);
    if (!axis) {
      axis = {
        key: axisKey,
        cycleId: source.cycleId,
        formName: source.formName,
        periodLabel: source.periodLabel,
        organizationName: source.organizationName,
        axisId: source.axisId,
        axisName: source.axisName,
        axisOrder: structuralAxisOrderIndex(source.axisName),
        sections: new Map(),
      };
      axes.set(axisKey, axis);
    }

    const sectionKey = sourceSectionKey(source);
    let section = axis.sections.get(sectionKey);
    if (!section) {
      section = {
        key: sectionKey,
        cycleId: source.cycleId,
        formName: source.formName,
        periodLabel: source.periodLabel,
        organizationName: source.organizationName,
        axisId: source.axisId,
        axisName: source.axisName,
        axisOrder: axis.axisOrder,
        sectionId: source.sectionId,
        sectionName: source.sectionName,
        sectionOrder: source.sectionOrder,
        recommendations: new Map(),
      };
      axis.sections.set(sectionKey, section);
    } else if (source.sectionOrder < section.sectionOrder) {
      section.sectionOrder = source.sectionOrder;
    }

    let recommendation = section.recommendations.get(source.recommendationId);
    if (!recommendation) {
      recommendation = {
        recommendationId: source.recommendationId,
        questionId: source.questionId,
        questionOrder: source.questionOrder,
        questionPrompt: source.questionPrompt,
        recommendationText: source.recommendationText,
        explicitStatus: source.recommendationStatus,
        actions: new Map(),
      };
      section.recommendations.set(source.recommendationId, recommendation);
    } else if (source.recommendationStatus) {
      recommendation.explicitStatus = source.recommendationStatus;
    }
    for (const action of source.actions) {
      recommendation.actions.set(action.id, action);
    }
  }

  return [...axes.values()]
    .sort((a, b) =>
      a.cycleId.localeCompare(b.cycleId) ||
      a.axisOrder - b.axisOrder ||
      a.axisName.localeCompare(b.axisName, "pt-BR"),
    )
    .map((axis) => {
      const sections = [...axis.sections.values()]
        .sort((a, b) => a.sectionOrder - b.sectionOrder || a.sectionName.localeCompare(b.sectionName, "pt-BR"))
        .map((section, sectionIndex) => {
          const recommendations = [...section.recommendations.values()]
            .sort((a, b) => a.questionOrder - b.questionOrder || a.recommendationId.localeCompare(b.recommendationId))
            .map((recommendation) => {
              const actions = [...recommendation.actions.values()].sort(compareActions);
              return {
                recommendationId: recommendation.recommendationId,
                questionId: recommendation.questionId,
                questionOrder: recommendation.questionOrder,
                questionPrompt: recommendation.questionPrompt,
                recommendationText: recommendation.recommendationText,
                recommendationStatus: resolveRecommendationStatus(
                  actions,
                  recommendation.explicitStatus,
                ),
                actions,
              };
            });
          const actions = recommendations.flatMap((recommendation) =>
            recommendation.actions.map((action) => ({
              ...action,
              recommendationId: recommendation.recommendationId,
            })),
          );
          return {
            ...section,
            sectionDisplayNumber:
              Number.isFinite(section.sectionOrder) && section.sectionOrder >= 1
                ? section.sectionOrder
                : sectionIndex + 1,
            recommendations,
            actions,
            metrics: computeMetrics(recommendations),
          };
        });
      return { ...axis, sections };
    });
}


export type SectionActionPlanItemLike = {
  cycleId?: string;
  formName: string;
  periodLabel?: string;
  organizationName: string;
  axisId?: string;
  axisName: string;
  sectionId: string;
  sectionName: string;
  sectionOrder: number;
  questionId: string;
  questionOrder: number;
  recommendationId: string;
  questionPrompt: string;
  recommendationText: string;
  recommendationStatus?: RecommendationStatus;
  status?: RecommendationStatus;
  plans: ActionPlanAction[];
};

export function sectionActionPlanSourcesFromListItems(
  items: readonly SectionActionPlanItemLike[],
): SectionActionPlanSource[] {
  return items.map((item) => ({
    cycleId: item.cycleId ?? "",
    formName: item.formName,
    periodLabel: item.periodLabel ?? "",
    organizationName: item.organizationName,
    axisId: item.axisId ?? "",
    axisName: item.axisName,
    sectionId: item.sectionId,
    sectionName: item.sectionName,
    sectionOrder: item.sectionOrder,
    questionId: item.questionId,
    questionOrder: item.questionOrder,
    recommendationId: item.recommendationId,
    questionPrompt: item.questionPrompt,
    recommendationText: item.recommendationText,
    recommendationStatus: item.recommendationStatus ?? item.status,
    actions: item.plans,
  }));
}

export function sectionOriginQuestions(
  section: Pick<SectionActionPlanGroup, "recommendations">,
): SectionOriginQuestion[] {
  const seen = new Map<string, SectionOriginQuestion>();
  for (const recommendation of section.recommendations) {
    const id = recommendation.questionId || recommendation.recommendationId;
    if (seen.has(id)) continue;
    seen.set(id, {
      id,
      prompt: recommendation.questionPrompt.trim(),
      order: recommendation.questionOrder,
    });
  }
  return [...seen.values()].sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
}

export function isSectionRecommendationCompleted(
  recommendation: SectionActionPlanRecommendation,
): boolean {
  return recommendation.recommendationStatus === "completed";
}

export function findSectionActionPlan(
  hierarchy: readonly SectionActionPlanAxisGroup[],
  cycleId: string,
  sectionId: string,
): SectionActionPlanGroup | null {
  for (const axis of hierarchy) {
    if (axis.cycleId !== cycleId) continue;
    const section = axis.sections.find((candidate) => candidate.sectionId === sectionId);
    if (section) return section;
  }
  return null;
}

/**
 * Mantém as seções que contêm alguma recomendação encontrada pelo filtro,
 * sem recalcular indicadores sobre o recorte.
 */
export function filterSectionHierarchyByMatchingRecommendations(
  hierarchy: readonly SectionActionPlanAxisGroup[],
  matchingRecommendationIds: ReadonlySet<string>,
): SectionActionPlanAxisGroup[] {
  if (matchingRecommendationIds.size === 0) return [];
  return hierarchy
    .map((axis) => ({
      ...axis,
      sections: axis.sections.filter((section) =>
        section.recommendations.some((recommendation) =>
          matchingRecommendationIds.has(recommendation.recommendationId),
        ),
      ),
    }))
    .filter((axis) => axis.sections.length > 0);
}
