"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ListChecks, Plus } from "lucide-react";
import type { ActionPlanAction } from "@/features/improvement-management/action-plans/domain-model";
import type { SectionActionPlanGroup, SectionActionPlanRecommendation } from "@/features/improvement-management/action-plans/section-action-plan-model";
import {
  actionNumberInSection,
  SECTION_PLAN_EMPTY,
} from "@/features/improvement-management/action-plans/section-action-plan-copy";
import { AdminActionPlanProgress } from "@/features/improvement-management/action-plans/components/admin/admin-action-plan-progress";
import { ActionSituationBadge } from "@/features/improvement-management/action-plans/components/shared/plan-status-badge";
import { DeadlineChangeRequestTag } from "@/features/improvement-management/action-plans/components/shared/deadline-change-request-tag";
import { SectionActionControls } from "@/features/improvement-management/action-plans/components/section/section-action-controls";
import { CreateActionForm } from "@/features/improvement-management/action-plans/components/execution/create-action-form";
import { useActionPlanResponsibleMembers } from "@/features/improvement-management/action-plans/components/execution/use-action-plan-responsible-members";
import { listRespondentSupervisionNotes } from "@/features/improvement-management/action-plans/client";
import { isPendingSupervisionNote } from "@/features/improvement-management/action-plans/monitoring/build-monitoring-history";
import { formatMonitoringDateTime } from "@/features/improvement-management/action-plans/monitoring/format-monitoring-datetime";
import type { SupervisionNoteEntry } from "@/features/improvement-management/action-plans/types";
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
import { usePagination } from "@/shared/hooks/use-pagination";
import { EmptyState } from "@/shared/ui/components/empty-state";
import { Pagination } from "@/shared/ui/components/pagination";
import { formSurface } from "@/shared/layout/form-surface";
import { formatLocalDate } from "@/shared/datetime/business-date";
import {
  completionAwaitsAcceptance,
  displayedActionProgress,
  RETURNED_ACTION_PROGRESS_GUIDANCE,
} from "@/features/improvement-management/action-plans/plan-progress";
import {
  notesForAction,
  useRecommendationAdjustmentLoad,
} from "@/features/improvement-management/action-plans/components/section/adjustment-progress";

/** Cada cartão traz a recomendação inteira; cinco por página evita a rolagem contínua. */
export const SECTION_ACTION_PAGE_SIZE = 5;

type Props = {
  role: SectionActionPlanWorkspaceRole;
  section: SectionActionPlanGroup;
  parentReturnTo?: string | null;
  /**
   * Quando falso, `action` na URL só escolhe o acompanhamento.
   * A lista da seção permanece inteira.
   */
  pinFocusedAction?: boolean;
  /** Conteúdo da ação no monitoramento do administrador. */
  actionFollowUp?: (actionId: string) => ReactNode;
};

function actionGuidance(action: ActionPlanAction, awaitingAcceptance: boolean): string {
  if (action.status === "cancelled") return "Nada mais deve ser executado nesta ação.";
  if (action.status === "completed" && awaitingAcceptance) {
    return "A execução foi enviada e aguarda o aceite. A ação fica travada até a supervisão responder.";
  }
  if (action.status === "completed") return "O registro fica disponível para consulta.";
  if (action.slaLabel === "overdue") return "O prazo venceu. Registre em que ponto a execução está.";
  if (action.status === "not_started" || action.progressPercentage <= 0) {
    return "Registre o ponto de partida para a execução começar a contar.";
  }
  return "O percentual precisa acompanhar o que já foi executado.";
}

function showActionProgress(progress: number, force: boolean): boolean {
  return force || progress > 0;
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
  adjustmentRequested,
  returnedForAdjustment,
  awaitingAcceptance,
  adjustmentReturn,
  provisionInformed,
  followUp = null,
}: {
  role: SectionActionPlanWorkspaceRole;
  recommendationId: string;
  action: ActionPlanAction;
  actionLabel: string;
  adjustmentRequested: boolean;
  /** A recomendação está devolvida para ajuste, para respondente e supervisão. */
  returnedForAdjustment: boolean;
  /** A execução foi concluída e a supervisão ainda não respondeu o aceite. */
  awaitingAcceptance: boolean;
  adjustmentReturn: AdjustmentReturn | null;
  /** null enquanto as orientações do ajuste ainda não foram lidas. */
  provisionInformed: boolean | null;
  followUp?: ReactNode;
}) {
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const progressSuspended =
    returnedForAdjustment && action.status !== "cancelled" && provisionInformed !== true;
  const awaitsAcceptance = completionAwaitsAcceptance(
    awaitingAcceptance ? "awaiting_approval" : "",
    action.status,
  );
  const progress = displayedActionProgress(action.progressPercentage, {
    cancelled: action.status === "cancelled",
    adjustmentRequested: returnedForAdjustment,
    provisionInformed,
    awaitingAcceptance: awaitsAcceptance,
  });
  const sector = actionSector(action);
  const dueLabel = actionDueLabel(action);
  const awaitingAdjustment = adjustmentRequested && action.status !== "cancelled" && !provisionInformed;

  return (
    <section className="space-y-3 py-4" aria-label={actionLabel}>
      <header className="flex items-start justify-between gap-3">
        <h3 className={recommendationCardType.title}>{actionLabel}</h3>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          {role === "admin" && action.pendingDeadlineChangeRequest ? (
            <DeadlineChangeRequestTag />
          ) : null}
          <ActionSituationBadge
            status={action.status}
            adjustmentRequested={returnedForAdjustment}
            awaitingAcceptance={awaitingAcceptance}
          />
        </div>
      </header>
      <p className={`${recommendationCardType.content} whitespace-pre-wrap`}>{action.actionText}</p>
      {adjustmentReturn && !correctionOpen ? (
        <AdjustmentReturnNotice actionId={action.id} notice={adjustmentReturn} />
      ) : null}

      <div className="space-y-4 border-t border-slate-100 pt-4">
        {returnedForAdjustment && provisionInformed === true ? (
          <p className={recommendationCardType.meta}>
            Providência informada. Aguardando a decisão da supervisão.
          </p>
        ) : null}
        {awaitingAdjustment || (returnedForAdjustment && provisionInformed === true) ? null : (
          <>
            {role === "respondent" && !returnedForAdjustment && !awaitingAcceptance && action.status !== "cancelled" ? (
              <p className={recommendationCardType.meta}>Não há ajuste para fazer nesta ação.</p>
            ) : null}
            {role === "respondent" ? (
              <p className={recommendationCardType.content}>{actionGuidance(action, awaitingAcceptance)}</p>
            ) : null}
          </>
        )}
        {sector || dueLabel || showActionProgress(progress, progressSuspended || awaitsAcceptance) ? (
          <dl className="grid grid-cols-1 gap-y-4 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,0.9fr)_minmax(16rem,1.5fr)] sm:items-start sm:gap-x-8">
            <ActionFact label="Responsável">{sector}</ActionFact>
            <ActionFact label="Prazo">{dueLabel}</ActionFact>
            {showActionProgress(progress, progressSuspended || awaitsAcceptance) ? (
              <div className="min-w-0 sm:col-start-3">
                <dt className={recommendationCardType.caption}>
                  {RECOMMENDATION_CARD_LABELS.progressState}
                </dt>
                <dd className="mt-1 space-y-2">
                  <div className="flex max-w-[9rem] items-center gap-2">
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
                  </div>
                  {progressSuspended ? (
                    <p className={recommendationCardType.meta}>{RETURNED_ACTION_PROGRESS_GUIDANCE}</p>
                  ) : null}
                </dd>
              </div>
            ) : null}
          </dl>
        ) : null}
        {role === "respondent" ? (
          <div className="flex w-full flex-wrap justify-end gap-2">
            <SectionActionControls
              role={role}
              action={action}
              recommendationId={recommendationId}
              actionLabel={actionLabel}
              adjustmentRequested={awaitingAdjustment}
              awaitingAcceptance={awaitingAcceptance}
              waitingSupervision={returnedForAdjustment && provisionInformed === true}
              correctionGuidance={
                adjustmentReturn
                  ? { state: adjustmentReturn.state, notes: adjustmentReturn.notes }
                  : null
              }
              onCorrectionOpenChange={setCorrectionOpen}
            />
          </div>
        ) : null}
        {followUp ? <div className="space-y-4 border-t border-slate-100 pt-4">{followUp}</div> : null}
      </div>
    </section>
  );
}

type AdjustmentNotesLoad = {
  state: "loading" | "ready" | "error";
  notes: SupervisionNoteEntry[];
};

type AdjustmentReturn = AdjustmentNotesLoad & {
  /** Estado do carregamento fica na primeira ação, para não repetir em cada uma. */
  showStatus: boolean;
};

function useAdjustmentReturnNotes(recommendationId: string, enabled: boolean): AdjustmentNotesLoad {
  const [loaded, setLoaded] = useState<{
    recommendationId: string;
    state: "ready" | "error";
    notes: SupervisionNoteEntry[];
  } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    listRespondentSupervisionNotes(recommendationId, {
      lifecycleStatuses: ["open", "acknowledged"],
      limit: 25,
    })
      .then((page) => {
        if (cancelled) return;
        setLoaded({
          recommendationId,
          state: "ready",
          notes: page.items.filter(isPendingSupervisionNote),
        });
      })
      .catch(() => {
        if (cancelled) return;
        setLoaded({ recommendationId, state: "error", notes: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [recommendationId, enabled]);

  if (!enabled) return { state: "ready", notes: [] };
  if (!loaded || loaded.recommendationId !== recommendationId) {
    return { state: "loading", notes: [] };
  }
  return { state: loaded.state, notes: loaded.notes };
}

function supervisionCommentAttribution(note: SupervisionNoteEntry, actionId: string): string {
  const foreignLabel =
    note.actionPlanId && note.actionPlanId !== actionId && note.actionLabel
      ? ` · ${note.actionLabel}`
      : "";
  const when = note.createdAt ? ` · ${formatMonitoringDateTime(note.createdAt)}` : "";
  return `Comentário de ${note.authorName}${foreignLabel}${when}`;
}

function AdjustmentReturnNotice({
  actionId,
  notice,
}: {
  actionId: string;
  notice: AdjustmentReturn;
}) {
  const titleId = useId();
  const visibleNotes = notice.notes;
  const attributionBesideTitle = visibleNotes.length === 1 ? visibleNotes[0] : null;
  return (
    <section aria-labelledby={titleId} className="space-y-2">
      <h4 id={titleId} className={recommendationCardType.caption}>
        A supervisão devolveu esta recomendação para ajuste
        {attributionBesideTitle ? (
          <span className={recommendationCardType.quietLabel}>
            {" "}({supervisionCommentAttribution(attributionBesideTitle, actionId)})
          </span>
        ) : null}
      </h4>
      {notice.showStatus && notice.state === "loading" ? (
        <p className={recommendationCardType.metaSecondary}>Carregando o comentário da supervisão…</p>
      ) : null}
      {notice.showStatus && notice.state === "error" ? (
        <p className={recommendationCardType.metaSecondary}>
          Não foi possível carregar o comentário da supervisão.
        </p>
      ) : null}
      {notice.showStatus && notice.state === "ready" && visibleNotes.length === 0 ? (
        <p className={recommendationCardType.metaSecondary}>
          O comentário da supervisão não foi encontrado.
        </p>
      ) : null}
      {visibleNotes.map((note) => (
        <p key={note.id} className={`whitespace-pre-wrap ${recommendationCardType.content}`}>
          {attributionBesideTitle ? null : (
            <span className={`mr-1.5 ${recommendationCardType.quietLabel}`}>
              ({supervisionCommentAttribution(note, actionId)})
            </span>
          )}
          {note.body}
        </p>
      ))}
    </section>
  );
}

function RecommendationExecutionCard({
  role,
  section,
  recommendation,
  recommendationIndex,
  returnPath,
  focusedActionId = null,
  actionFollowUp,
}: {
  role: SectionActionPlanWorkspaceRole;
  section: SectionActionPlanGroup;
  recommendation: SectionActionPlanRecommendation;
  recommendationIndex: number;
  returnPath: string;
  focusedActionId?: string | null;
  actionFollowUp?: (actionId: string) => ReactNode;
}) {
  const baseId = useId();
  const questionId = `${baseId}-question`;
  const titleId = `${baseId}-title`;
  const code = `Recomendação ${section.sectionDisplayNumber}.${recommendationIndex + 1}`;
  const surface = recommendationAxisSurface(section.axisName);
  const [creating, setCreating] = useState(false);
  const canCreateAnother =
    role === "respondent" && !focusedActionId && recommendation.actions.length > 0;
  const responsible = useActionPlanResponsibleMembers(canCreateAnother && creating);
  const returnedForAdjustment = recommendation.recommendationStatus === "adjustment_requested";
  const adjustmentRequested = role === "respondent" && returnedForAdjustment;
  const sharedNotes = useRecommendationAdjustmentLoad(recommendation.recommendationId);
  const localNotes = useAdjustmentReturnNotes(
    recommendation.recommendationId,
    returnedForAdjustment && sharedNotes === null,
  );
  const adjustmentNotes = sharedNotes ?? localNotes;
  const actionIds = recommendation.actions.map((action) => action.id);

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
            <section aria-labelledby={titleId} className="space-y-3">
              <div className="space-y-2">
                <h3 id={titleId} className={recommendationCardType.title}>
                  {code}
                </h3>
                <p className={`${recommendationCardType.content} whitespace-pre-wrap`}>
                  {recommendation.recommendationText}
                </p>
              </div>
              {canCreateAnother ? (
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
              ) : null}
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
            recommendation.actions.map((action, actionIndex) => {
              if (focusedActionId && action.id !== focusedActionId) return null;
              const notes = notesForAction(adjustmentNotes.notes, action.id, actionIds);
              const showStatus =
                adjustmentRequested &&
                actionIndex === 0 &&
                (adjustmentNotes.state !== "ready" || adjustmentNotes.notes.length === 0);
              const provisionInformed =
                !returnedForAdjustment || action.status === "cancelled"
                  ? true
                  : adjustmentNotes.state === "ready"
                    ? notes.length > 0 &&
                      notes.every((note) => note.lifecycleStatus === "acknowledged")
                    : null;
              return (
                <ActionExecution
                  key={action.id}
                  role={role}
                  recommendationId={recommendation.recommendationId}
                  action={action}
                  actionLabel={`Ação A${actionNumberInSection(section, recommendationIndex, actionIndex)}`}
                  adjustmentRequested={adjustmentRequested}
                  returnedForAdjustment={returnedForAdjustment}
                  awaitingAcceptance={recommendation.recommendationStatus === "awaiting_approval"}
                  adjustmentReturn={
                    adjustmentRequested
                      ? { state: adjustmentNotes.state, notes, showStatus }
                      : null
                  }
                  provisionInformed={provisionInformed}
                  followUp={actionFollowUp?.(action.id)}
                />
              );
            })
          )}
        </div>
      </div>
    </article>
  );
}

function focusedActionInSection(
  section: SectionActionPlanGroup,
  actionId: string | null,
): string | null {
  if (!actionId) return null;
  const known = section.recommendations.some((recommendation) =>
    recommendation.actions.some((action) => action.id === actionId),
  );
  return known ? actionId : null;
}

export function SectionWorkspaceActions({
  role,
  section,
  parentReturnTo,
  pinFocusedAction = true,
  actionFollowUp,
}: Props) {
  const searchParams = useSearchParams();
  const focusedActionId = pinFocusedAction
    ? focusedActionInSection(section, searchParams.get("action"))
    : null;
  const returnPath = currentSectionWorkspacePath(
    role,
    section,
    role === "admin" ? "monitoramento" : "acoes",
    parentReturnTo,
  );
  const entries = useMemo(
    () =>
      section.recommendations
        .map((recommendation, recommendationIndex) => ({ recommendation, recommendationIndex }))
        .filter(
          (entry) =>
            !focusedActionId ||
            entry.recommendation.actions.some((action) => action.id === focusedActionId),
        ),
    [focusedActionId, section.recommendations],
  );
  const requestedActionId = focusedActionId ? null : searchParams.get("action");
  const initialPage = (() => {
    if (!requestedActionId) return 1;
    const index = entries.findIndex((entry) =>
      entry.recommendation.actions.some((action) => action.id === requestedActionId),
    );
    if (index < 0) return 1;
    return Math.floor(index / SECTION_ACTION_PAGE_SIZE) + 1;
  })();
  const pagination = usePagination({
    totalItems: entries.length,
    pageSize: SECTION_ACTION_PAGE_SIZE,
    initialPage,
    resetKey: entries.map((entry) => entry.recommendation.recommendationId).join("|"),
  });
  const locatedActionId = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const previousPage = useRef(pagination.page);

  useEffect(() => {
    if (!requestedActionId || locatedActionId.current === requestedActionId) return;
    locatedActionId.current = requestedActionId;
    const index = entries.findIndex((entry) =>
      entry.recommendation.actions.some((action) => action.id === requestedActionId),
    );
    if (index < 0) return;
    const targetPage = Math.floor(index / SECTION_ACTION_PAGE_SIZE) + 1;
    if (targetPage !== pagination.page) pagination.setPage(targetPage);
  }, [entries, pagination, requestedActionId]);

  useEffect(() => {
    if (previousPage.current === pagination.page) return;
    previousPage.current = pagination.page;
    listRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [pagination.page]);

  const pageEntries = pagination.pageItems(entries);

  return (
    <div ref={listRef} className="space-y-4">
      {focusedActionId ? (
        <div className="flex justify-end">
          <Link
            href={returnPath}
            className={`${formSurface.secondaryButtonSm} w-full justify-center sm:w-auto`}
          >
            Abrir plano da seção
          </Link>
        </div>
      ) : null}
      {section.actions.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title={SECTION_PLAN_EMPTY.actionsTitle}
          description={SECTION_PLAN_EMPTY.actionsDescription}
        />
      ) : null}

      {pageEntries.map(({ recommendation, recommendationIndex }) => (
        <RecommendationExecutionCard
          key={recommendation.recommendationId}
          role={role}
          section={section}
          recommendation={recommendation}
          recommendationIndex={recommendationIndex}
          returnPath={returnPath}
          focusedActionId={focusedActionId}
          actionFollowUp={actionFollowUp}
        />
      ))}
      <Pagination
        pagination={pagination}
        variant="panel"
        resultLabel={{ singular: "recomendação", plural: "recomendações" }}
        aria-label="Paginação das recomendações"
      />
    </div>
  );
}
