"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { actionNumberInSection } from "@/features/improvement-management/action-plans/section-action-plan-copy";
import type { ActionPlanAction } from "@/features/improvement-management/action-plans/domain-model";
import type {
  SectionActionPlanAxisGroup,
  SectionActionPlanGroup,
} from "@/features/improvement-management/action-plans/section-action-plan-model";
import {
  ActionSituationBadge,
  CompletionPendingAdjustmentTag,
} from "@/features/improvement-management/action-plans/components/shared/plan-status-badge";
import { DeadlineChangeRequestTag } from "@/features/improvement-management/action-plans/components/shared/deadline-change-request-tag";
import { recommendationCardType } from "@/features/improvement-management/recommendations/components/recommendation-card-typography";
import {
  recommendationAxisSurface,
  recommendationCardShell,
  recommendationHierarchySurface,
} from "@/features/improvement-management/recommendations/components/recommendation-list-surface";
import { RespondentRecommendationProgress } from "@/features/improvement-management/recommendations/components/respondent/respondent-recommendation-progress";
import { countLabel } from "@/shared/format/count-label";
import {
  completionAwaitsAcceptance,
  displayedActionProgress,
  RETURNED_ACTION_PROGRESS_GUIDANCE,
} from "@/features/improvement-management/action-plans/plan-progress";
import { usePagination } from "@/shared/hooks/use-pagination";
import { formSurface } from "@/shared/layout/form-surface";
import { typography } from "@/shared/layout/design-system";
import { Pagination } from "@/shared/ui/components/pagination";

type Props = {
  hierarchy: SectionActionPlanAxisGroup[];
  planHref: (section: SectionActionPlanGroup) => string;
  actionHref?: (section: SectionActionPlanGroup, recommendationId: string, actionId: string) => string;
  actionLinkLabel?: string;
  showOrganization?: boolean;
  showDeadlineChangeTag?: boolean;
  /** A página já veio do servidor; o resumo e a paginação ficam no bloco pai. */
  serverPaginated?: boolean;
};

type ActionRow = {
  axisKey: string;
  axisId: string;
  axisName: string;
  organizationName: string;
  formName: string;
  periodLabel: string;
  sectionKey: string;
  section: SectionActionPlanGroup;
  recommendationId: string;
  action: ActionPlanAction;
  actionLabel: string;
  returnedForAdjustment: boolean;
  awaitingAcceptance: boolean;
};

function flattenActions(hierarchy: readonly SectionActionPlanAxisGroup[]): ActionRow[] {
  const rows: ActionRow[] = [];
  for (const axis of hierarchy) {
    for (const section of axis.sections) {
      section.recommendations.forEach((recommendation, recommendationIndex) => {
        recommendation.actions.forEach((action, actionIndex) => {
          const number = action.sectionActionNumber ?? actionNumberInSection(section, recommendationIndex, actionIndex);
          rows.push({
            axisKey: axis.key,
            axisId: axis.axisId,
            axisName: axis.axisName,
            organizationName: axis.organizationName,
            formName: axis.formName,
            periodLabel: axis.periodLabel,
            sectionKey: section.key,
            section,
            recommendationId: recommendation.recommendationId,
            action,
            actionLabel: `Ação A${number}`,
            returnedForAdjustment:
              recommendation.recommendationStatus === "adjustment_requested" &&
              action.status !== "cancelled",
            awaitingAcceptance: recommendation.recommendationStatus === "awaiting_approval",
          });
        });
      });
    }
  }
  return rows;
}

type PageSection = {
  sectionKey: string;
  section: SectionActionPlanGroup;
  rows: ActionRow[];
};

type PageAxis = {
  axisKey: string;
  axisId: string;
  axisName: string;
  organizationName: string;
  formName: string;
  periodLabel: string;
  sections: PageSection[];
};

function groupPageRows(rows: readonly ActionRow[]): PageAxis[] {
  const axes: PageAxis[] = [];
  for (const row of rows) {
    let axis = axes[axes.length - 1];
    if (!axis || axis.axisKey !== row.axisKey) {
      axis = {
        axisKey: row.axisKey,
        axisId: row.axisId,
        axisName: row.axisName,
        organizationName: row.organizationName,
        formName: row.formName,
        periodLabel: row.periodLabel,
        sections: [],
      };
      axes.push(axis);
    }
    let section = axis.sections[axis.sections.length - 1];
    if (!section || section.sectionKey !== row.sectionKey) {
      section = { sectionKey: row.sectionKey, section: row.section, rows: [] };
      axis.sections.push(section);
    }
    section.rows.push(row);
  }
  return axes;
}

export function SectionActionPlanAllActions({
  hierarchy,
  planHref,
  actionHref,
  actionLinkLabel = "Abrir ação",
  showOrganization = false,
  showDeadlineChangeTag = false,
  serverPaginated = false,
}: Props) {
  const rows = useMemo(() => flattenActions(hierarchy), [hierarchy]);
  const pagination = usePagination({
    totalItems: rows.length,
    resetKey: rows.map((row) => row.action.id).join("|"),
  });
  const pageAxes = groupPageRows(serverPaginated ? rows : pagination.pageItems(rows));

  if (rows.length === 0) {
    return (
      <p className={typography.sectionDescription}>
        Nenhuma ação cadastrada nos eixos e seções deste plano.
      </p>
    );
  }

  return (
    <div className="space-y-6" aria-label="Todas as ações do plano">
      {serverPaginated ? null : (
        <p className={typography.sectionDescription}>
          {countLabel(rows.length, "ação", "ações")} de todos os eixos e seções.
        </p>
      )}
      <div className={recommendationHierarchySurface.stack}>
      {pageAxes.map((axis) => {
        const surface = recommendationAxisSurface(axis.axisName);
        const axisDomId = `all-actions-axis-${axis.axisId || axis.axisName}`;
        const context = [
          showOrganization ? axis.organizationName : null,
          axis.formName,
          axis.periodLabel,
        ]
          .filter(Boolean)
          .join(" · ");

        return (
          <section
            key={axis.axisKey}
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

            {axis.sections.map((group) => {
              const sectionLabel = `Seção ${group.section.sectionDisplayNumber}`;

              return (
                <div key={group.sectionKey} className="space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <h3 className={recommendationHierarchySurface.sectionTitle}>
                      {sectionLabel}. {group.section.sectionName}
                    </h3>
                    <Link
                      href={planHref(group.section)}
                      className={`${formSurface.secondaryButtonSm} w-full justify-center sm:w-auto`}
                    >
                      Abrir plano da seção
                      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                    </Link>
                  </div>

                  <ul className="flex flex-col gap-3" role="list">
                    {group.rows.map((row) => {
                      const sector = row.action.responsibleSector.trim() || "Não informado";

                      const progress = displayedActionProgress(row.action.progressPercentage, {
                        cancelled: row.action.status === "cancelled",
                        adjustmentRequested: row.returnedForAdjustment,
                        provisionInformed: row.returnedForAdjustment ? null : true,
                        awaitingAcceptance: completionAwaitsAcceptance(
                          row.awaitingAcceptance ? "awaiting_approval" : "",
                          row.action.status,
                        ),
                      });

                      return (
                        <li key={row.action.id} role="listitem">
                          <article
                            className={recommendationCardShell.article}
                            aria-label={row.actionLabel}
                          >
                            <span
                              aria-hidden
                              className={recommendationCardShell.accentRail}
                              style={{ backgroundColor: surface.accent }}
                            />
                            <div className={`${recommendationCardShell.body} pl-5 sm:pl-6`}>
                              <div className="divide-y divide-slate-100">
                                <section className="space-y-2 pb-4">
                                  <header className="flex items-start justify-between gap-3">
                                    <h4 className={recommendationCardType.title}>{row.actionLabel}</h4>
                                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                                      {showDeadlineChangeTag && row.action.pendingDeadlineChangeRequest ? (
                                        <DeadlineChangeRequestTag />
                                      ) : null}
                                      {row.returnedForAdjustment && row.action.status !== "completed" ? (
                                        <CompletionPendingAdjustmentTag />
                                      ) : null}
                                      <ActionSituationBadge
                                        status={row.action.status}
                                        adjustmentRequested={row.returnedForAdjustment}
                                        awaitingAcceptance={row.awaitingAcceptance}
                                      />
                                    </div>
                                  </header>
                                  <p className={`${recommendationCardType.content} whitespace-pre-wrap`}>
                                    {row.action.actionText}
                                  </p>
                                </section>
                                <div className="flex flex-col gap-4 pt-4 sm:flex-row sm:items-end sm:justify-between">
                                  <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-6 gap-y-3">
                                    <div>
                                      <dt className={recommendationCardType.caption}>Área responsável</dt>
                                      <dd className="mt-1 text-sm font-normal text-slate-800">{sector}</dd>
                                    </div>
                                    <div>
                                      <dt className={recommendationCardType.caption}>Progresso</dt>
                                      <dd className="mt-1 space-y-1">
                                        <div className="flex max-w-[9rem] items-center gap-2">
                                          <div className="min-w-0 flex-1">
                                            <RespondentRecommendationProgress
                                              value={progress}
                                              size="sm"
                                              ariaLabel="Progresso"
                                            />
                                          </div>
                                          <span className="shrink-0 text-sm font-normal tabular-nums text-slate-800">
                                            {progress}%
                                          </span>
                                        </div>
                                        {row.returnedForAdjustment ? (
                                          <p className={recommendationCardType.meta}>
                                            {RETURNED_ACTION_PROGRESS_GUIDANCE}
                                          </p>
                                        ) : null}
                                      </dd>
                                    </div>
                                  </dl>
                                  {actionHref ? (
                                    <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row">
                                      <Link
                                        href={actionHref(row.section, row.recommendationId, row.action.id)}
                                        className={`${formSurface.primaryButtonSm} w-full justify-center sm:w-auto`}
                                      >
                                        {actionLinkLabel}
                                        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                                      </Link>
                                    </div>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          </article>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </section>
        );
      })}
      </div>
      {serverPaginated ? null : (
        <Pagination
          pagination={pagination}
          variant="panel"
          resultLabel={{ singular: "ação", plural: "ações" }}
          aria-label="Paginação de ações"
        />
      )}
    </div>
  );
}
