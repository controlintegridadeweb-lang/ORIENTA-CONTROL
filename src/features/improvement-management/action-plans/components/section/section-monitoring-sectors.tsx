"use client";

import type { ActionPlanAction } from "@/features/improvement-management/action-plans/domain-model";
import { actionNumberInSection } from "@/features/improvement-management/action-plans/section-action-plan-copy";
import {
  completionAwaitsAcceptance,
  displayedActionProgress,
} from "@/features/improvement-management/action-plans/plan-progress";
import type {
  SectionActionPlanGroup,
  SectionActionPlanRecommendation,
} from "@/features/improvement-management/action-plans/section-action-plan-model";
import { useAdjustmentProgress } from "@/features/improvement-management/action-plans/components/section/adjustment-progress";
import {
  OverviewBlockTitle,
  OverviewCardShell,
  overviewStack,
} from "@/features/improvement-management/recommendations/components/hub/overview-section-primitives";
import { recommendationCardType } from "@/features/improvement-management/recommendations/components/recommendation-card-typography";
import { recommendationAxisSurface } from "@/features/improvement-management/recommendations/components/recommendation-list-surface";
import { RespondentRecommendationProgress } from "@/features/improvement-management/recommendations/components/respondent/respondent-recommendation-progress";
import { countLabel } from "@/shared/format/count-label";

type SectorAction = {
  id: string;
  label: string;
  text: string;
  progress: number;
};

export type SectionSectorGroup = {
  sector: string;
  actions: SectorAction[];
};

export function sectionActionsBySector(
  section: SectionActionPlanGroup,
  progressOf: (
    action: ActionPlanAction,
    recommendationStatus: SectionActionPlanRecommendation["recommendationStatus"],
  ) => number = (action) => action.progressPercentage,
): SectionSectorGroup[] {
  const groups = new Map<string, SectorAction[]>();

  section.recommendations.forEach((recommendation, recommendationIndex) => {
    recommendation.actions.forEach((action, actionIndex) => {
      const sector = action.responsibleSector.trim() || "Não informado";
      const rows = groups.get(sector) ?? [];
      rows.push({
        id: action.id,
        label: `A${actionNumberInSection(section, recommendationIndex, actionIndex)}`,
        text: action.actionText,
        progress: progressOf(action, recommendation.recommendationStatus),
      });
      groups.set(sector, rows);
    });
  });

  return [...groups.entries()]
    .map(([sector, actions]) => ({ sector, actions }))
    .sort(
      (left, right) =>
        right.actions.length - left.actions.length ||
        left.sector.localeCompare(right.sector, "pt-BR"),
    );
}

export function SectionMonitoringSectors({ section }: { section: SectionActionPlanGroup }) {
  const adjustment = useAdjustmentProgress();
  const groups = sectionActionsBySector(section, (action, recommendationStatus) => {
    const informed = adjustment?.provisionByActionId.get(action.id);
    return displayedActionProgress(action.progressPercentage, {
      cancelled: action.status === "cancelled",
      adjustmentRequested: recommendationStatus === "adjustment_requested",
      provisionInformed:
        informed === undefined
          ? recommendationStatus === "adjustment_requested"
            ? null
            : true
          : informed,
      awaitingAcceptance: completionAwaitsAcceptance(recommendationStatus, action.status),
    });
  });
  if (groups.length === 0) return null;
  const surface = recommendationAxisSurface(section.axisName);

  return (
    <section aria-labelledby="section-sectors-heading" className={overviewStack}>
      <OverviewBlockTitle
        id="section-sectors-heading"
        title="Setores responsáveis"
        description="Quais áreas estão com cada ação desta seção."
      />
      <div className="space-y-3">
        {groups.map((group) => (
          <OverviewCardShell key={group.sector} accentColor={surface.accent}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <p className={recommendationCardType.caption}>Setor</p>
                <h3 className={recommendationCardType.title}>{group.sector}</h3>
              </div>
              <span
                className="inline-flex w-fit shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-normal"
                style={{ backgroundColor: surface.soft, color: surface.accent }}
              >
                {countLabel(group.actions.length, "ação", "ações")}
              </span>
            </div>
            <ul className="space-y-3" aria-label={`Ações de ${group.sector}`}>
              {group.actions.map((action) => (
                <li
                  key={action.id}
                  className="flex items-center gap-3 border-t border-slate-100 pt-3"
                >
                  <span
                    className="inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-xs font-normal"
                    style={{ backgroundColor: surface.soft, color: surface.accent }}
                  >
                    {action.label}
                  </span>
                  <p className={`${recommendationCardType.content} min-w-0 flex-1`}>
                    <span className="sr-only">{action.label} · </span>
                    {action.text}
                  </p>
                  <div className="hidden w-24 shrink-0 sm:block">
                    <RespondentRecommendationProgress
                      value={action.progress}
                      size="sm"
                      ariaLabel={`Andamento de ${action.label}`}
                    />
                  </div>
                  <span className="w-10 shrink-0 text-right text-sm font-normal tabular-nums text-slate-800">
                    {action.progress}%
                  </span>
                </li>
              ))}
            </ul>
          </OverviewCardShell>
        ))}
      </div>
    </section>
  );
}
