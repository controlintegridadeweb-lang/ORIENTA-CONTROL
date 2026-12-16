"use client";

import { useId, useState } from "react";
import { Calendar } from "lucide-react";
import { recommendationCardType } from "@/features/improvement-management/recommendations/components/recommendation-card-typography";
import type { ActionPlanAction } from "@/features/improvement-management/action-plans/domain-model";
import {
  correctRespondentAction,
  type ActionPlanResponsibleMember,
} from "@/features/improvement-management/action-plans/client";
import type { SupervisionNoteEntry } from "@/features/improvement-management/action-plans/types";
import { RETURNED_ACTION_PROGRESS_RESET_HINT } from "@/features/improvement-management/action-plans/plan-progress";
import { formatMonitoringDateTime } from "@/features/improvement-management/action-plans/monitoring/format-monitoring-datetime";
import { ActionPlanEvidenceManager } from "@/features/improvement-management/recommendations/components/hub/action-plan-evidence-manager";
import { formSurface } from "@/shared/layout/form-surface";
import { LoadingButton } from "@/shared/ui/components/loading";
import { describeError, notify } from "@/infrastructure/notifications/notify";
import { formatLocalDate } from "@/shared/datetime/business-date";

export type CorrectionGuidance = {
  state: "loading" | "ready" | "error";
  notes: SupervisionNoteEntry[];
};

type Props = {
  plan: ActionPlanAction;
  recommendationId: string;
  /** Rótulo da ação no plano, por exemplo "Ação A1". */
  actionLabel: string;
  guidance: CorrectionGuidance;
  responsibleMembers: ActionPlanResponsibleMember[];
  responsibleMembersLoading?: boolean;
  responsibleMembersError?: string | null;
  onRetryResponsibleMembers?: () => void;
  onSaved: () => Promise<void>;
  onCancel: () => void;
  onEvidenceChanged?: () => Promise<void>;
};

function correctionTitle(actionLabel: string): string {
  const code = actionLabel.replace(/^Ação\s+/i, "").trim();
  return code && code !== actionLabel ? `Corrigir ação ${code}` : "Corrigir ação";
}

function responsibleOptionLabel(member: ActionPlanResponsibleMember): string {
  if (!member.email || member.email === member.name) return member.name;
  return `${member.name} — ${member.email}`;
}

function guidanceAttribution(note: SupervisionNoteEntry, actionId: string): string {
  const when = note.createdAt ? formatMonitoringDateTime(note.createdAt) : "";
  const stamp = [note.authorName, when].filter(Boolean).join(" · ");
  const foreign =
    note.actionPlanId && note.actionPlanId !== actionId && note.actionLabel
      ? ` · ${note.actionLabel}`
      : "";
  return `${stamp}${foreign}`;
}

export function CorrectActionForm({
  plan,
  recommendationId,
  actionLabel,
  guidance,
  responsibleMembers,
  responsibleMembersLoading = false,
  responsibleMembersError = null,
  onRetryResponsibleMembers,
  onSaved,
  onCancel,
  onEvidenceChanged,
}: Props) {
  const matchedResponsible =
    plan.responsibleUserId &&
    responsibleMembers.some((member) => member.userId === plan.responsibleUserId)
      ? plan.responsibleUserId
      : "";
  const [responsibleChoice, setResponsibleChoice] = useState<string | null>(null);
  const responsibleUserId = responsibleChoice ?? matchedResponsible;
  const [progressPercentage, setProgressPercentage] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const guidanceTitleId = useId();
  const progressLabelId = useId();
  const formId = `correct-action-${useId().replace(/:/g, "")}`;
  const responsibleUnavailable =
    responsibleMembersLoading || Boolean(responsibleMembersError) || responsibleMembers.length === 0;
  const supervisionReady =
    guidance.state === "ready" &&
    guidance.notes.some(
      (note) =>
        note.lifecycleStatus === "open" &&
        (note.noteType === "adjustment_request" || note.noteType === "pending"),
    );

  function applyProgress(next: number) {
    setProgressPercentage(Math.max(0, Math.min(100, next)));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const actionText = String(form.get("actionText") ?? "").trim();
    if (actionText.length < 5) {
      setError("Descreva a ação com mais detalhe.");
      return;
    }
    const responsibleSector = String(form.get("responsibleSector") ?? "").trim();
    if (responsibleSector.length < 2) {
      setError("Informe a área responsável.");
      return;
    }
    const selectedResponsibleUserId = String(form.get("responsibleUserId") ?? "").trim();
    if (!selectedResponsibleUserId) {
      setError("Selecione o respondente responsável pela ação.");
      return;
    }
    const correctionDescription = String(form.get("correctionDescription") ?? "").trim();
    if (correctionDescription.length < 5) {
      setError("Descreva o que foi corrigido.");
      return;
    }
    const supervisionNoteIds = guidance.notes
      .filter(
        (note) =>
          note.lifecycleStatus === "open" &&
          (note.noteType === "adjustment_request" || note.noteType === "pending"),
      )
      .map((note) => note.id);
    if (guidance.state !== "ready" || supervisionNoteIds.length === 0) {
      setError("A orientação da supervisão não está disponível para envio.");
      return;
    }

    setPending(true);
    try {
      await correctRespondentAction({
        intent: "correct_action",
        planId: plan.id,
        recommendationId,
        expectedRevision: plan.revision,
        actionText,
        responsibleSector,
        responsibleUserId: selectedResponsibleUserId,
        progressPercentage,
        correctionDescription,
        supervisionNoteIds,
      });
      notify.success("Correção enviada. A supervisão foi informada.");
      await onSaved();
    } catch (caught) {
      setError(describeError(caught, "Falha ao enviar a correção."));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id={titleId} className={recommendationCardType.title}>
          {correctionTitle(actionLabel)}
        </h3>
        <span className={`${formSurface.badge.base} ${formSurface.badge.orange}`}>Ajuste pendente</span>
      </div>

      <section aria-labelledby={guidanceTitleId} className="space-y-2">
        <h4 id={guidanceTitleId} className={recommendationCardType.title}>
          Orientação da supervisão
        </h4>
        {guidance.state === "loading" ? (
          <p className={recommendationCardType.metaSecondary}>Carregando o comentário da supervisão…</p>
        ) : null}
        {guidance.state === "error" ? (
          <p role="alert" className={formSurface.messageError}>
            Não foi possível carregar o comentário da supervisão.
          </p>
        ) : null}
        {guidance.state === "ready" && guidance.notes.length === 0 ? (
          <p className={recommendationCardType.metaSecondary}>
            O comentário da supervisão não foi encontrado.
          </p>
        ) : null}
        {guidance.notes.length > 0 ? (
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-slate-800">
            {guidance.notes.map((note) => (
              <div
                key={note.id}
                className="space-y-2 border-t border-slate-200 pt-3 first:border-t-0 first:pt-0"
              >
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{note.body}</p>
                <p className="text-xs text-slate-500">{guidanceAttribution(note, plan.id)}</p>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <form id={formId} onSubmit={handleSubmit} className="space-y-5">
        {error ? (
          <p role="alert" className={formSurface.messageError}>
            {error}
          </p>
        ) : null}
        {responsibleMembersError ? (
          <div
            role="alert"
            className={`${formSurface.messageError} flex flex-wrap items-center justify-between gap-2`}
          >
            <span>{responsibleMembersError}</span>
            {onRetryResponsibleMembers ? (
              <button
                type="button"
                className={formSurface.secondaryButtonSm}
                onClick={onRetryResponsibleMembers}
                disabled={responsibleMembersLoading}
              >
                Tentar novamente
              </button>
            ) : null}
          </div>
        ) : null}

        <label className={formSurface.fieldGroup}>
          <span className={recommendationCardType.title}>Ação ou compromisso</span>
          <textarea
            name="actionText"
            rows={3}
            className={formSurface.inputTextarea}
            defaultValue={plan.actionText}
            required
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className={formSurface.fieldGroup}>
            <span className={recommendationCardType.title}>Área responsável</span>
            <input
              name="responsibleSector"
              className={formSurface.input}
              defaultValue={plan.responsibleSector}
              required
            />
          </label>
          <label className={formSurface.fieldGroup}>
            <span className={recommendationCardType.title}>Respondente responsável</span>
            <select
              name="responsibleUserId"
              className={formSurface.inputSelect}
              value={responsibleUserId}
              onChange={(event) => setResponsibleChoice(event.target.value)}
              disabled={responsibleUnavailable}
              required
            >
              <option value="">Selecione um respondente</option>
              {responsibleMembers.map((member) => (
                <option key={member.userId} value={member.userId}>
                  {responsibleOptionLabel(member)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className={formSurface.fieldGroup}>
          <span className={recommendationCardType.title}>Prazo</span>
          <div className={`${formSurface.readOnlyField} gap-2 sm:max-w-xs`}>
            <Calendar className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
            <span>{formatLocalDate(plan.dueDate)}</span>
          </div>
          <p className={formSurface.fieldHint}>
            Para alterar este prazo, use a opção <strong>Solicitar final</strong>. A mudança só entra em vigor após decisão da supervisão.
          </p>
        </div>

        <div className={formSurface.fieldGroup}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={recommendationCardType.title} id={progressLabelId}>
              Andamento da ação
            </span>
            <span className="min-w-10 text-right text-sm font-semibold tabular-nums text-slate-900">
              {progressPercentage}%
            </span>
          </div>
          <div className="relative flex h-11 w-full items-center rounded-lg focus-within:ring-2 focus-within:ring-brand/30 focus-within:ring-offset-2">
            <div className={formSurface.formWorkspace.sectionProgressTrack} aria-hidden>
              <div
                className={formSurface.formWorkspace.sectionProgressFill}
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 size-4 rounded-full border-2 border-white bg-brand shadow-sm"
              style={{
                left: `calc(${progressPercentage} / 100 * (100% - 1rem))`,
                transform: "translateY(-50%)",
              }}
            />
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              className="absolute inset-0 h-11 w-full cursor-pointer appearance-none bg-transparent opacity-0"
              value={progressPercentage}
              aria-labelledby={progressLabelId}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuetext={`${progressPercentage}%`}
              onChange={(event) => applyProgress(Number(event.target.value))}
            />
          </div>
          <p className={formSurface.fieldHint}>{RETURNED_ACTION_PROGRESS_RESET_HINT}</p>
        </div>

        <label className={formSurface.fieldGroup}>
          <span className={recommendationCardType.title}>
            O que foi corrigido? <span aria-hidden="true">*</span>
          </span>
          <textarea
            name="correctionDescription"
            rows={4}
            className={formSurface.inputTextarea}
            placeholder="Descreva as correções realizadas em atendimento à orientação da supervisão."
            required
            minLength={5}
            maxLength={4000}
          />
          <span className={formSurface.fieldHint}>
            Esse texto fica no andamento da ação e é enviado à supervisão.
          </span>
        </label>
      </form>

      <ActionPlanEvidenceManager
        embedded
        plan={plan}
        intro="Anexe os documentos que comprovam a correção."
        onChanged={onEvidenceChanged ?? onSaved}
      />

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className={`${formSurface.secondaryButton} w-full sm:w-auto`} onClick={onCancel}>
          Cancelar
        </button>
        <LoadingButton
          type="submit"
          form={formId}
          pending={pending}
          pendingLabel="Enviando..."
          disabled={responsibleUnavailable || !supervisionReady}
          className={`${formSurface.primaryButton} w-full justify-center sm:w-auto sm:min-w-40`}
        >
          Enviar correção
        </LoadingButton>
      </div>
    </div>
  );
}
