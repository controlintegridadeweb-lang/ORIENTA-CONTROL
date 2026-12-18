"use client";

import type { SectionActionPlanGroup } from "@/features/improvement-management/action-plans/section-action-plan-model";
import { useDisplayedSectionMetrics } from "@/features/improvement-management/action-plans/components/section/adjustment-progress";
import { recommendationCardType } from "@/features/improvement-management/recommendations/components/recommendation-card-typography";
import { recommendationAxisSurface } from "@/features/improvement-management/recommendations/components/recommendation-list-surface";
import { RECOMMENDATION_CARD_LABELS } from "@/features/improvement-management/recommendations/components/respondent/recommendation-card-view-model";
import { RespondentRecommendationProgress } from "@/features/improvement-management/recommendations/components/respondent/respondent-recommendation-progress";
import {
  OverviewBlockTitle,
  OverviewCardShell,
  overviewStack,
} from "@/features/improvement-management/recommendations/components/hub/overview-section-primitives";
import { SectionMonitoringSectors } from "@/features/improvement-management/action-plans/components/section/section-monitoring-sectors";

function OverviewFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <p className={recommendationCardType.caption}>{label}</p>
      <p className={recommendationCardType.content}>{value || "—"}</p>
    </div>
  );
}

type Props = {
  section: SectionActionPlanGroup;
};

type CountFact = {
  key: string;
  label: string;
  value: number;
};

/** Uma leitura só: o total e os grupos que dividem esse total. Em atraso entra sempre. */
function sectionCountFacts(section: SectionActionPlanGroup): CountFact[] {
  const metrics = section.metrics;
  const facts: CountFact[] = [
    {
      key: "recommendations",
      label: "Recomendações",
      value: section.recommendations.length,
    },
    {
      key: "actions",
      label: metrics.totalActions === 1 ? "Ação" : "Ações",
      value: metrics.totalActions,
    },
  ];
  const groups: CountFact[] = [
    {
      key: "not_started",
      label: metrics.notStartedActions === 1 ? "Não iniciada" : "Não iniciadas",
      value: metrics.notStartedActions,
    },
    { key: "in_progress", label: "Em andamento", value: metrics.inProgressActions },
    {
      key: "awaiting_acceptance",
      label: "Aguardando aceite",
      value: metrics.awaitingAcceptanceActions,
    },
    {
      key: "completed",
      label: metrics.completedActions === 1 ? "Concluída" : "Concluídas",
      value: metrics.completedActions,
    },
    {
      key: "cancelled",
      label: metrics.cancelledActions === 1 ? "Cancelada" : "Canceladas",
      value: metrics.cancelledActions,
    },
  ];
  const present = groups.filter((fact) => fact.value > 0);
  const repeatsTotal = present.length === 1 && present[0]?.value === metrics.totalActions;
  if (!repeatsTotal) facts.push(...present);
  facts.push({ key: "overdue", label: "Em atraso", value: metrics.overdueActions });
  return facts;
}

function useSectionWithDisplayedMetrics(section: SectionActionPlanGroup): SectionActionPlanGroup {
  return { ...section, metrics: useDisplayedSectionMetrics(section) };
}

/** Identificação da seção. Com ações, a situação fica neste mesmo cartão. */
export function SectionMonitoringContext({ section }: Props) {
  const displayed = useSectionWithDisplayedMetrics(section);
  const cycleLabel = [displayed.formName, displayed.periodLabel].filter(Boolean).join(" · ");
  const surface = recommendationAxisSurface(displayed.axisName);
  const hasActions = displayed.actions.length > 0;
  const progress = displayed.metrics.progressPercentage;

  return (
    <OverviewCardShell accentColor={surface.accent}>
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        <OverviewFact label="Formulário" value={cycleLabel} />
        <OverviewFact label="Órgão" value={displayed.organizationName} />
        <OverviewFact label="Eixo" value={displayed.axisName} />
        <OverviewFact
          label={`Seção ${displayed.sectionDisplayNumber}`}
          value={displayed.sectionName}
        />
        {hasActions ? null : (
          <OverviewFact label="Recomendações" value={String(displayed.recommendations.length)} />
        )}
      </div>
      {hasActions ? (
        <div className="space-y-4 border-t border-slate-100 pt-4">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {sectionCountFacts(displayed).map((fact) => (
              <div key={fact.key} className="min-w-0 space-y-1">
                <dt className={recommendationCardType.caption}>{fact.label}</dt>
                <dd className={recommendationCardType.content}>{fact.value}</dd>
              </div>
            ))}
          </dl>
          <div
            className="space-y-2 rounded-lg px-3 py-3"
            style={{ backgroundColor: surface.soft }}
          >
            <h3 className={recommendationCardType.caption}>Execução média</h3>
            <div className="flex items-center gap-3">
              <span className="shrink-0 text-sm font-normal tabular-nums text-slate-800">
                {progress}%
              </span>
              <div className="min-w-0 flex-1">
                <RespondentRecommendationProgress
                  value={progress}
                  size="md"
                  ariaLabel={`Execução média de ${progress} por cento`}
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </OverviewCardShell>
  );
}

export function SectionWorkspaceOverview({ section }: Props) {
  const displayed = useSectionWithDisplayedMetrics(section);
  const cycleLabel = [displayed.formName, displayed.periodLabel].filter(Boolean).join(" · ");
  const surface = recommendationAxisSurface(displayed.axisName);
  const progress = displayed.metrics.progressPercentage;

  return (
    <div className="space-y-8">
      <section aria-labelledby="section-overview-heading" className={overviewStack}>
        <OverviewBlockTitle id="section-overview-heading" title="Visão geral" />
        <OverviewCardShell accentColor={surface.accent}>
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            <OverviewFact label="Formulário" value={cycleLabel} />
            <OverviewFact label="Órgão" value={section.organizationName} />
            <OverviewFact label="Eixo" value={section.axisName} />
            <OverviewFact
              label={`Seção ${section.sectionDisplayNumber}`}
              value={section.sectionName}
            />
            <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-4 sm:col-span-2">
              <OverviewFact label="Recomendações" value={String(displayed.recommendations.length)} />
              <OverviewFact label="Ações" value={String(displayed.metrics.totalActions)} />
              <OverviewFact
                label={
                  displayed.metrics.awaitingAcceptanceActions > 0 &&
                  displayed.metrics.completedActions === 0
                    ? "Aguardando aceite"
                    : "Concluídas"
                }
                value={String(
                  displayed.metrics.awaitingAcceptanceActions > 0 &&
                    displayed.metrics.completedActions === 0
                    ? displayed.metrics.awaitingAcceptanceActions
                    : displayed.metrics.completedActions,
                )}
              />
            </div>
            <div
              className="space-y-2 rounded-lg px-3 py-3 sm:col-span-2"
              style={{ backgroundColor: surface.soft }}
            >
              <p className={recommendationCardType.caption}>{RECOMMENDATION_CARD_LABELS.progress}</p>
              <div className="flex items-center gap-3">
                <span className="shrink-0 text-sm font-normal tabular-nums text-slate-800">
                  {progress}%
                </span>
                <div className="min-w-0 flex-1">
                  <RespondentRecommendationProgress
                    value={progress}
                    size="md"
                    ariaLabel={RECOMMENDATION_CARD_LABELS.progress}
                  />
                </div>
              </div>
            </div>
          </div>
        </OverviewCardShell>
      </section>

      <SectionMonitoringSectors section={displayed} />
    </div>
  );
}
