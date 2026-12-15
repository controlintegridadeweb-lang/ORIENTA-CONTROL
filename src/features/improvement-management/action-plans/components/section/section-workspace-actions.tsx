"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { ListChecks, Plus } from "lucide-react";
import type { ActionPlanAction } from "@/features/improvement-management/action-plans/domain-model";
import type { SectionActionPlanGroup, SectionActionPlanRecommendation } from "@/features/improvement-management/action-plans/section-action-plan-model";
import {
  actionNumberInSection,
  SECTION_PLAN_EMPTY,
} from "@/features/improvement-management/action-plans/section-action-plan-copy";
import { AdminActionPlanProgress } from "@/features/improvement-management/action-plans/components/admin/admin-action-plan-progress";
import { PlanStatusBadge } from "@/features/improvement-management/action-plans/components/shared/plan-status-badge";
import { DeadlineChangeRequestTag } from "@/features/improvement-management/action-plans/components/shared/deadline-change-request-tag";
import { SectionActionControls } from "@/features/improvement-management/action-plans/components/section/section-action-controls";
import { CreateActionForm } from "@/features/improvement-management/action-plans/components/execution/create-action-form";
import { useActionPlanResponsibleMembers } from "@/features/improvement-management/action-plans/components/execution/use-action-plan-responsible-members";
import { invalidateRespondentOverviewCache } from "@/features/improvement-management/action-plans/respondent-overview/cache";
import {
  currentSectionWorkspacePath,
  recommendationWorkspacePath,
  type SectionActionPlanWorkspaceRole,
} from "@/features/improvement-management/action-plans/components/section/section-workspace-navigation";
import { recommendationCardType } from "@/features/improvement-management/recommendations/components/recommendation-card-typography";
import {
  recommendationAxisSurface,
  recommendationCardShell,
} from "@/features/improvement-management/recommendations/components/recommendation-list-surface";
import { RECOMMENDATION_CARD_LABELS } from "@/features/improvement-management/recommendations/components/respondent/recommendation-card-view-model";
import { EmptyState } from "@/shared/ui/components/empty-state";
import { formSurface } from "@/shared/layout/form-surface";
import { formatLocalDate } from "@/shared/datetime/business-date";

type Props = {
  role: SectionActionPlanWorkspaceRole;
  section: SectionActionPlanGroup;
  parentReturnTo?: string | null;
};

function actionGuidance(action: ActionPlanAction): string {
  if (action.status === "cancelled") return "Nada mais deve ser executado nesta ação.";
  if (action.status === "completed") return "O registro fica disponível para consulta.";
  if (action.slaLabel === "overdue") return "O prazo venceu. Registre em que ponto a execução está.";
  if (action.status === "not_started" || action.progressPercentage <= 0) {
    return "Registre o ponto de partida para a execução começar a contar.";
  }
  return "O percentual precisa acompanhar o que já foi executado.";
}

function showActionProgress(action: ActionPlanAction): boolean {
  return action.status !== "cancelled" && action.progressPercentage > 0 && action.progressPercentage < 100;
}

function actionSector(action: ActionPlanAction): string {
  return action.responsibleSector.trim();
}

function actionDueLabel(action: ActionPlanAction): string {
  const due = action.dueDate ? formatLocalDate(action.dueDate) : "";
  return due && due !== "—" ? due : "";
}

function ActionFact({ label, children }: { label: string; children: string }) {
  if (!children) return null;
  return (
    <div>
      <dt className={recommendationCardType.caption}>{label}</dt>
      <dd className="mt-1 text-sm font-normal text-slate-800">{children}</dd>
    </div>
  );
}

function ActionExecution({
  role,
  recommendationId,
  action,
  actionLabel,
}: {
  role: SectionActionPlanWorkspaceRole;
  recommendationId: string;
  action: ActionPlanAction;
  actionLabel: string;
}) {
  const progress = action.progressPercentage;
  const sector = actionSector(action);
  const dueLabel = actionDueLabel(action);

  return (
    <section className="space-y-3 py-4" aria-label={actionLabel}>
      <header className="flex items-start justify-between gap-3">
        <h3 className={recommendationCardType.title}>{actionLabel}</h3>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          {role === "admin" && action.pendingDeadlineChangeRequest ? (
            <DeadlineChangeRequestTag />
          ) : null}
          <PlanStatusBadge status={action.status} />
        </div>
      </header>
      <p className={`${recommendationCardType.content} whitespace-pre-wrap`}>{action.actionText}</p>

      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="min-w-64 flex-1 space-y-3">
          <p className={recommendationCardType.content}>{actionGuidance(action)}</p>
          {sector || dueLabel || showActionProgress(action) ? (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
              <ActionFact label="Responsável">{sector}</ActionFact>
              <ActionFact label="Prazo">{dueLabel}</ActionFact>
              {showActionProgress(action) ? (
                <div>
                  <dt className={recommendationCardType.caption}>
                    {RECOMMENDATION_CARD_LABELS.progressState}
                  </dt>
                  <dd className="mt-1 flex max-w-[9rem] items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <AdminActionPlanProgress
                        value={progress}
                        overdue={action.slaLabel === "overdue"}
                        size="sm"
                        showLabel={false}
                      />
                    </div>
                    <span className="shrink-0 text-sm font-normal tabular-nums text-slate-800">
                      {progress}%
                    </span>
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}
        </div>
        <SectionActionControls role={role} action={action} recommendationId={recommendationId} />
      </div>
    </section>
  );
}

function RecommendationExecutionCard({
  role,
  section,
  recommendation,
  recommendationIndex,
  returnPath,
}: {
  role: SectionActionPlanWorkspaceRole;
  section: SectionActionPlanGroup;
  recommendation: SectionActionPlanRecommendation;
  recommendationIndex: number;
  returnPath: string;
}) {
  const baseId = useId();
  const questionId = `${baseId}-question`;
  const titleId = `${baseId}-title`;
  const code = `Recomendação ${section.sectionDisplayNumber}.${recommendationIndex + 1}`;
  const surface = recommendationAxisSurface(section.axisName);
  const [creating, setCreating] = useState(false);
  const canCreateAnother = role === "respondent" && recommendation.actions.length > 0;
  const responsible = useActionPlanResponsibleMembers(canCreateAnother && creating);

  return (
    <article className={recommendationCardShell.article} aria-labelledby={titleId}>
      <span
        aria-hidden
        className={recommendationCardShell.accentRail}
        style={{ backgroundColor: surface.accent }}
      />
      <div className={`${recommendationCardShell.body} pl-5 sm:pl-6`}>
        <div className="divide-y divide-slate-100">
          <div className="space-y-4 pb-4">
            <section aria-labelledby={questionId} className="space-y-1">
              <h4 id={questionId} className={recommendationCardType.caption}>
                {RECOMMENDATION_CARD_LABELS.motivatingQuestion}
              </h4>
              <p className={`${recommendationCardType.content} whitespace-pre-wrap`}>
                {recommendation.questionPrompt || "—"}
              </p>
            </section>
            <section aria-labelledby={titleId} className="space-y-2">
              <h3 id={titleId} className={recommendationCardType.title}>
                {code}
              </h3>
              <p className={`${recommendationCardType.content} whitespace-pre-wrap`}>
                {recommendation.recommendationText}
              </p>
            </section>
          </div>

          {recommendation.actions.length === 0 ? (
            <div className="flex flex-col gap-4 pt-4 sm:flex-row sm:items-end sm:justify-between">
              <p className={recommendationCardType.content}>
                Cadastre a ação que vai atender esta recomendação.
              </p>
              {role === "respondent" ? (
                <Link
                  className={`${formSurface.primaryButtonSm} w-full shrink-0 sm:w-auto`}
                  href={recommendationWorkspacePath(
                    role,
                    recommendation.recommendationId,
                    "acoes",
                    returnPath,
                  )}
                >
                  Cadastrar ação
                </Link>
              ) : null}
            </div>
          ) : (
            recommendation.actions.map((action, actionIndex) => (
              <ActionExecution
                key={action.id}
                role={role}
                recommendationId={recommendation.recommendationId}
                action={action}
                actionLabel={`Ação A${actionNumberInSection(section, recommendationIndex, actionIndex)}`}
              />
            ))
          )}

          {canCreateAnother ? (
            <div className="space-y-4 pt-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  className={`${formSurface.primaryButtonSm} inline-flex w-full items-center justify-center gap-2 sm:w-auto`}
                  aria-expanded={creating}
                  onClick={() => setCreating((current) => !current)}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  Nova ação
                </button>
              </div>
              {creating ? (
                <CreateActionForm
                  recommendationId={recommendation.recommendationId}
                  recommendationText={recommendation.recommendationText}
                  axisName={section.axisName}
                  responsibleMembers={responsible.members}
                  responsibleMembersLoading={responsible.loading}
                  responsibleMembersError={responsible.error}
                  onRetryResponsibleMembers={() => void responsible.reload()}
                  onCancel={() => setCreating(false)}
                  onCreated={async () => {
                    setCreating(false);
                    invalidateRespondentOverviewCache();
                  }}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function SectionWorkspaceActions({ role, section, parentReturnTo }: Props) {
  const returnPath = currentSectionWorkspacePath(role, section, "acoes", parentReturnTo);

  return (
    <div className="space-y-4">
      {section.actions.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title={SECTION_PLAN_EMPTY.actionsTitle}
          description={SECTION_PLAN_EMPTY.actionsDescription}
        />
      ) : null}

      {section.recommendations.map((recommendation, recommendationIndex) => (
        <RecommendationExecutionCard
          key={recommendation.recommendationId}
          role={role}
          section={section}
          recommendation={recommendation}
          recommendationIndex={recommendationIndex}
          returnPath={returnPath}
        />
      ))}
    </div>
  );
}
