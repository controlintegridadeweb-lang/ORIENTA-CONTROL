import { countLabel } from "@/shared/format/count-label";
import type { RecommendationStatus } from "@/shared/domain/recommendation-status";
import type {
  SectionActionPlanAxisGroup,
  SectionActionPlanGroup,
  SectionActionPlanRecommendation,
} from "./section-action-plan-model";

export const SECTION_PLAN_EMPTY = {
  actionsTitle: "Nenhuma ação foi cadastrada para as recomendações desta seção.",
  actionsDescription: "O acompanhamento ficará disponível quando houver ações vinculadas às recomendações.",
  monitoringTitle: "Não há ações para monitorar nesta seção",
  monitoringDescription: "O monitoramento ficará disponível quando houver ações cadastradas.",
} as const;

const SITUATION_PARTS: Array<{
  status: RecommendationStatus;
  singular: string;
  plural: string;
}> = [
  { status: "adjustment_requested", singular: "solicitação de ajuste", plural: "solicitações de ajuste" },
  { status: "exception_requested", singular: "exceção em análise", plural: "exceções em análise" },
  { status: "awaiting_approval", singular: "aguardando aceite", plural: "aguardando aceite" },
  { status: "generated", singular: "gerada", plural: "geradas" },
  { status: "in_action_plan", singular: "em plano de integridade e compliance", plural: "em plano de integridade e compliance" },
  { status: "completed", singular: "execução aceita", plural: "execuções aceitas" },
  { status: "dismissed", singular: "dispensada", plural: "dispensadas" },
];

export type SectionSituationPart = {
  status: RecommendationStatus;
  label: string;
  count: number;
};

function situationLabel(count: number, singular: string, plural: string): string {
  const text = count === 1 ? singular : plural;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function sectionRecommendationSituationParts(
  recommendations: readonly SectionActionPlanRecommendation[],
): SectionSituationPart[] {
  const parts: SectionSituationPart[] = [];
  for (const { status, singular, plural } of SITUATION_PARTS) {
    const count = recommendations.filter((item) => item.recommendationStatus === status).length;
    if (count > 0) parts.push({ status, count, label: situationLabel(count, singular, plural) });
  }
  return parts;
}

export function sectionRecommendationSituationSummary(
  recommendations: readonly SectionActionPlanRecommendation[],
): string {
  return sectionRecommendationSituationParts(recommendations)
    .map((part) => `${part.count} ${part.label.toLowerCase()}`)
    .join(" · ");
}

export function sectionExecutionSituationSummary(section: SectionActionPlanGroup): string {
  return [
    countLabel(section.recommendations.length, "recomendação", "recomendações"),
    countLabel(section.metrics.totalActions, "ação", "ações"),
    countLabel(section.metrics.completedActions, "concluída", "concluídas"),
  ].join(" · ");
}

/** Rótulos A1, A2… usados na seção, para a busca achar a ação pelo número exibido. */
export function actionSearchHintsByRecommendation(
  hierarchy: readonly SectionActionPlanAxisGroup[],
): Map<string, string> {
  const hints = new Map<string, string>();
  for (const axis of hierarchy) {
    for (const section of axis.sections) {
      section.recommendations.forEach((recommendation, recommendationIndex) => {
        const labels = recommendation.actions.map((_, actionIndex) => {
          const number = actionNumberInSection(section, recommendationIndex, actionIndex);
          return `ação a${number} a${number}`;
        });
        if (labels.length > 0) hints.set(recommendation.recommendationId, labels.join(" "));
      });
    }
  }
  return hints;
}

export function actionNumberInSection(
  section: SectionActionPlanGroup,
  recommendationIndex: number,
  actionIndex: number,
): number {
  const previousActions = section.recommendations
    .slice(0, recommendationIndex)
    .reduce((total, recommendation) => total + recommendation.actions.length, 0);
  return previousActions + actionIndex + 1;
}
