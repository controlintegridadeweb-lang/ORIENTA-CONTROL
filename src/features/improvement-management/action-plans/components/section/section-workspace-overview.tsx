import type { SectionActionPlanGroup } from "@/features/improvement-management/action-plans/section-action-plan-model";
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

/** Identificação da seção no monitoramento do administrador. Contagens de ação e a barra ficam no painel de situação. */
export function SectionMonitoringContext({ section }: Props) {
  const cycleLabel = [section.formName, section.periodLabel].filter(Boolean).join(" · ");
  const surface = recommendationAxisSurface(section.axisName);

  return (
    <OverviewCardShell accentColor={surface.accent}>
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        <OverviewFact label="Formulário" value={cycleLabel} />
        <OverviewFact label="Órgão" value={section.organizationName} />
        <OverviewFact label="Eixo" value={section.axisName} />
        <OverviewFact
          label={`Seção ${section.sectionDisplayNumber}`}
          value={section.sectionName}
        />
        <OverviewFact label="Recomendações" value={String(section.recommendations.length)} />
      </div>
    </OverviewCardShell>
  );
}

export function SectionWorkspaceOverview({ section }: Props) {
  const cycleLabel = [section.formName, section.periodLabel].filter(Boolean).join(" · ");
  const surface = recommendationAxisSurface(section.axisName);
  const progress = section.metrics.progressPercentage;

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
              <OverviewFact label="Recomendações" value={String(section.recommendations.length)} />
              <OverviewFact label="Ações" value={String(section.metrics.totalActions)} />
              <OverviewFact label="Concluídas" value={String(section.metrics.completedActions)} />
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

      <SectionMonitoringSectors section={section} />
    </div>
  );
}
