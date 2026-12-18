"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SectionActionPlanAllActions } from "@/features/improvement-management/action-plans/components/section/section-action-plan-all-actions";
import {
  sectionMetricsWhileAdjustmentUnconfirmed,
  sectionOriginQuestions,
  type SectionActionPlanAxisGroup,
  type SectionActionPlanGroup,
} from "@/features/improvement-management/action-plans/section-action-plan-model";
import { sectionRecommendationSituationParts } from "@/features/improvement-management/action-plans/section-action-plan-copy";
import {
  SectionPlanStatusBadge,
  sectionPlanStatusFromSection,
} from "@/features/improvement-management/action-plans/components/section/section-plan-status-badge";
import { DeadlineChangeRequestTag } from "@/features/improvement-management/action-plans/components/shared/deadline-change-request-tag";
import { CompletionPendingAdjustmentTag } from "@/features/improvement-management/action-plans/components/shared/plan-status-badge";
import { formSurface } from "@/shared/layout/form-surface";
import { typography } from "@/shared/layout/design-system";
import { recommendationCardType } from "@/features/improvement-management/recommendations/components/recommendation-card-typography";
import {
  recommendationAxisSurface,
  recommendationCardShell,
  recommendationHierarchySurface,
} from "@/features/improvement-management/recommendations/components/recommendation-list-surface";
import { OriginQuestionList } from "@/features/improvement-management/recommendations/components/origin-question-list";
import {
  originQuestionsHeading,
  RECOMMENDATION_CARD_LABELS,
} from "@/features/improvement-management/recommendations/components/respondent/recommendation-card-view-model";
import { RespondentRecommendationProgress } from "@/features/improvement-management/recommendations/components/respondent/respondent-recommendation-progress";
import { SegmentedTabs } from "@/shared/ui/components/segmented-tabs";

export type SectionPlanContentView = "sections" | "actions";

type Props = {
  hierarchy: SectionActionPlanAxisGroup[];
  planHref: (section: SectionActionPlanGroup) => string;
  actionHref?: (section: SectionActionPlanGroup, recommendationId: string, actionId: string) => string;
  actionLinkLabel?: string;
  showOrganization?: boolean;
  listLabel?: string;
  /** Quando definido, a lista obedece a essa vista e não desenha o seletor interno. */
  contentView?: SectionPlanContentView;
  showDeadlineChangeTag?: boolean;
  serverPaginated?: boolean;
};

function sectionHasPendingDeadlineChange(section: SectionActionPlanGroup): boolean {
  return section.recommendations.some((recommendation) =>
    recommendation.actions.some((action) => action.pendingDeadlineChangeRequest === true),
  );
}

function sectionHasReturnedAction(section: SectionActionPlanGroup): boolean {
  return section.recommendations.some(
    (recommendation) =>
      recommendation.recommendationStatus === "adjustment_requested" &&
      recommendation.actions.some((action) => action.status !== "cancelled"),
  );
}

export function SectionActionPlanHierarchyList({
  hierarchy,
  planHref,
  actionHref,
  actionLinkLabel,
  showOrganization = false,
  listLabel = "Planos de integridade e compliance por eixo e seção",
  contentView,
  showDeadlineChangeTag = false,
  serverPaginated = false,
}: Props) {
  const [organization, setOrganization] = useState<SectionPlanContentView>("sections");
  const activeView = contentView ?? organization;

  if (hierarchy.length === 0) return null;

  return (
    <div className="space-y-6">
      {contentView ? null : (
        <SegmentedTabs
          aria-label="Organização do plano"
          value={activeView}
          onChange={setOrganization}
          items={[
            { id: "sections", label: "Por seção" },
            { id: "actions", label: "Todas as ações" },
          ]}
        />
      )}
      {activeView === "actions" ? (
        <SectionActionPlanAllActions
          hierarchy={hierarchy}
          planHref={planHref}
          actionHref={actionHref}
          actionLinkLabel={actionLinkLabel}
          showOrganization={showOrganization}
          showDeadlineChangeTag={showDeadlineChangeTag}
          serverPaginated={serverPaginated}
        />
      ) : (
    <div className={recommendationHierarchySurface.stack} aria-label={listLabel}>
      {hierarchy.map((axis) => {
        const surface = recommendationAxisSurface(axis.axisName);
        const axisDomId = `axis-${axis.axisId || axis.axisName}`;
        const context = [
          showOrganization ? axis.organizationName : null,
          axis.formName,
          axis.periodLabel,
        ]
          .filter(Boolean)
          .join(" · ");

        return (
          <section
            key={axis.key}
            className={recommendationHierarchySurface.axisBlock}
            aria-labelledby={axisDomId}
          >
            <header
              className={recommendationHierarchySurface.axisHeader}
              style={{
                borderLeftColor: surface.accent,
                backgroundColor: surface.soft,
              }}
            >
              <p
                className={recommendationHierarchySurface.axisEyebrow}
                style={{ color: surface.accent }}
              >
                Eixo
              </p>
              <h2 id={axisDomId} className={recommendationHierarchySurface.axisTitle}>
                {axis.axisName || "Eixo sem nome"}
              </h2>
              {context ? <p className={typography.sectionDescription}>{context}</p> : null}
            </header>

            <ul className={recommendationHierarchySurface.cards} role="list">
              {axis.sections.map((section) => {
                const href = planHref(section);
                const metrics = sectionMetricsWhileAdjustmentUnconfirmed(section);
                const status = sectionPlanStatusFromSection({ ...section, metrics });
                const sectionLabel = `Seção ${section.sectionDisplayNumber}`;
                const originQuestions = sectionOriginQuestions(section);

                const headingId = `section-plan-${section.cycleId}-${section.sectionId}`;
                const questionsId = `${headingId}-questions`;

                return (
                  <li key={section.key} role="listitem">
                    <article
                      className={recommendationCardShell.article}
                      aria-labelledby={headingId}
                    >
                      <span
                        aria-hidden
                        className={recommendationCardShell.accentRail}
                        style={{ backgroundColor: surface.accent }}
                      />
                      <div className={`${recommendationCardShell.body} pl-5 sm:pl-6`}>
                        <div className="divide-y divide-slate-100">
                          <div className="space-y-4 pb-4">
                            <section className="space-y-2">
                              <header className="flex items-start justify-between gap-3">
                                <h3 id={headingId} className={recommendationCardType.title}>
                                  {sectionLabel}
                                </h3>
                                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                                  {showDeadlineChangeTag && sectionHasPendingDeadlineChange(section) ? (
                                    <DeadlineChangeRequestTag />
                                  ) : null}
                                  {sectionHasReturnedAction(section) ? (
                                    <CompletionPendingAdjustmentTag />
                                  ) : null}
                                  <SectionPlanStatusBadge status={status} />
                                </div>
                              </header>
                              <p className={`${recommendationCardType.content} whitespace-pre-wrap`}>
                                {section.sectionName}
                              </p>
                            </section>

                            <section aria-labelledby={questionsId} className="space-y-1">
                              <h4 id={questionsId} className={recommendationCardType.caption}>
                                {originQuestionsHeading(originQuestions.length)}
                              </h4>
                              <OriginQuestionList questions={originQuestions} />
                            </section>
                          </div>

                          <div className="flex flex-col gap-4 pt-4 sm:flex-row sm:items-end sm:justify-between">
                            <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-6 gap-y-3">
                              <div>
                                <dt className={recommendationCardType.caption}>
                                  {RECOMMENDATION_CARD_LABELS.situation}
                                </dt>
                                <dd className="mt-1">
                                  <ul className="inline-grid max-w-full grid-cols-[auto_auto] gap-x-2 gap-y-1">
                                    {sectionRecommendationSituationParts(section.recommendations).map((part) => (
                                      <li
                                        key={part.status}
                                        className="col-span-2 grid grid-cols-subgrid items-baseline text-sm font-normal leading-snug"
                                      >
                                        <span className="text-right tabular-nums text-slate-800">{part.count}</span>
                                        <span className="text-slate-600">{part.label}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </dd>
                              </div>
                              <div>
                                <dt className={recommendationCardType.caption}>
                                  {RECOMMENDATION_CARD_LABELS.progress}
                                </dt>
                                <dd className="mt-1 flex max-w-[9rem] items-center gap-2">
                                  <div className="min-w-0 flex-1">
                                    <RespondentRecommendationProgress
                                      value={metrics.progressPercentage}
                                      size="sm"
                                      ariaLabel={RECOMMENDATION_CARD_LABELS.progress}
                                    />
                                  </div>
                                  <span className="shrink-0 text-sm font-normal tabular-nums text-slate-800">
                                    {metrics.progressPercentage}%
                                  </span>
                                </dd>
                              </div>
                            </dl>
                            <Link
                              href={href}
                              className={`${formSurface.primaryButtonSm} w-full shrink-0 sm:w-auto`}
                            >
                              Abrir plano da seção
                              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                            </Link>
                          </div>
                        </div>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
      )}
    </div>
  );
}
