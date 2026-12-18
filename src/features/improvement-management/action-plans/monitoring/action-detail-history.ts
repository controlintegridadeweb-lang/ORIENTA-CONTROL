import type {
  ActionPlanAuditEntry,
  ActionPlanDeadlineChangeRequest,
  ActionPlanProgressUpdate,
  SupervisionNoteEntry,
} from "@/features/improvement-management/action-plans/types";
import { progressUpdateHistoryText } from "@/features/improvement-management/action-plans/progress-update-presentation";
import {
  SUPERVISION_NOTE_META,
} from "@/features/improvement-management/action-plans/supervision-presentation";
import { formatLocalDate } from "@/shared/datetime/business-date";
import { isDbActionPlanStatus, planStatusFromDb } from "@/features/improvement-management/action-plans/plan-status-map";
import type { PlanStatus, SupervisionNoteType } from "@/features/improvement-management/action-plans/schemas";
import { ACTION_PLAN_REGISTRY } from "@/shared/ui/status-registry";

export type ActionHistoryEntry = {
  id: string;
  occurredAt: string;
  situation: string;
  /** Percentual da ação nesta etapa. Transição quando o andamento mudou. */
  progress: string;
  update: string;
  authorName: string;
};

const HISTORY_AUDIT_LIMIT = 100;

export { HISTORY_AUDIT_LIMIT };

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function textField(value: Record<string, unknown> | null, key: string): string | null {
  if (!value || !(key in value) || value[key] == null) return null;
  const field = value[key];
  return typeof field === "string" ? field : String(field);
}

function sameField(
  previous: Record<string, unknown> | null,
  next: Record<string, unknown> | null,
  key: string,
): boolean {
  return textField(previous, key) === textField(next, key);
}

function statusOf(value: Record<string, unknown> | null): PlanStatus | null {
  const status = textField(value, "status");
  if (!status || !isDbActionPlanStatus(status)) return null;
  return planStatusFromDb(status);
}

function percentageOf(value: Record<string, unknown> | null): number {
  const raw = value?.progress_percentage;
  return typeof raw === "number" && Number.isInteger(raw) ? raw : 0;
}

const DETAIL_SITUATION = {
  text: "Descrição atualizada",
  responsible: "Responsável atualizado",
  start: "Data de início atualizada",
  due: "Prazo atualizado",
  notes: "Observações atualizadas",
} as const;

type DetailChange = keyof typeof DETAIL_SITUATION;

function detailChanges(
  previous: Record<string, unknown> | null,
  next: Record<string, unknown> | null,
): DetailChange[] {
  const changes: DetailChange[] = [];
  if (!sameField(previous, next, "action_text") && textField(next, "action_text")) {
    changes.push("text");
  }
  if (!sameField(previous, next, "responsible_label") && textField(next, "responsible_label")) {
    changes.push("responsible");
  }
  if (!sameField(previous, next, "start_date") && textField(next, "start_date")) {
    changes.push("start");
  }
  if (!sameField(previous, next, "due_date") && textField(next, "due_date")) {
    changes.push("due");
  }
  if (!sameField(previous, next, "execution_notes")) changes.push("notes");
  return changes;
}

function detailSituation(changes: DetailChange[]): string {
  if (changes.length === 1) return DETAIL_SITUATION[changes[0]];
  return "Dados da ação atualizados";
}

function detailChangeText(
  previous: Record<string, unknown> | null,
  next: Record<string, unknown> | null,
  changes: DetailChange[],
): string | null {
  const lines: string[] = [];
  if (changes.includes("text")) {
    const nextText = textField(next, "action_text");
    if (nextText) lines.push(`Descrição atualizada para: ${nextText}`);
  }
  if (changes.includes("responsible")) {
    const nextResponsible = textField(next, "responsible_label");
    if (nextResponsible) lines.push(`Responsável atualizado para: ${nextResponsible}`);
  }
  if (changes.includes("start")) {
    const nextStart = textField(next, "start_date");
    if (nextStart) lines.push(`Data de início atualizada para: ${formatLocalDate(nextStart)}`);
  }
  if (changes.includes("due")) {
    const nextDue = textField(next, "due_date");
    if (nextDue) lines.push(`Prazo atualizado para: ${formatLocalDate(nextDue)}`);
  }
  if (changes.includes("notes")) {
    const nextNotes = textField(next, "execution_notes");
    lines.push(
      nextNotes
        ? `Observações da execução atualizadas para: ${nextNotes}`
        : "Observações da execução removidas.",
    );
  }
  return lines.length > 0 ? lines.join("\n") : null;
}

/**
 * Alteração de texto, responsável, final ou observação que não muda progresso
 * nem situação. Essas edições ficam na auditoria e não geram linha em
 * `action_plan_progress_updates`.
 */
export function detailUpdatesMissingFromProgressHistory(
  entries: ActionPlanAuditEntry[],
): Array<ActionPlanProgressUpdate & { situation: string }> {
  const items: Array<ActionPlanProgressUpdate & { situation: string }> = [];
  for (const entry of entries) {
    if (entry.eventType.toLowerCase() !== "update") continue;
    const previous = record(entry.oldValue);
    const next = record(entry.newValue);
    if (!previous || !next) continue;
    if (!sameField(previous, next, "progress_percentage")) continue;
    if (!sameField(previous, next, "status")) continue;
    const changes = detailChanges(previous, next);
    const description = detailChangeText(previous, next, changes);
    const status = statusOf(next) ?? statusOf(previous);
    if (!description || !status || changes.length === 0) continue;
    const percentage = percentageOf(next);
    items.push({
      id: entry.id,
      previousPercentage: percentage,
      newPercentage: percentage,
      previousStatus: status,
      newStatus: status,
      description,
      situation: detailSituation(changes),
      createdAt: entry.createdAt,
      createdByName: entry.actorName?.trim() || "",
    });
  }
  return items;
}

function isNoteType(value: string): value is SupervisionNoteType {
  return Object.prototype.hasOwnProperty.call(SUPERVISION_NOTE_META, value);
}

function isAdjustmentNote(noteType: string): boolean {
  return noteType === "adjustment_request";
}

function noteLabel(noteType: string): string {
  if (isAdjustmentNote(noteType)) return "Ajuste solicitado";
  return isNoteType(noteType) ? SUPERVISION_NOTE_META[noteType].label : "Acompanhamento";
}

function resolutionSituation(note: SupervisionNoteEntry): string {
  if (!isAdjustmentNote(note.noteType)) {
    return note.lifecycleStatus === "cancelled" ? "Cancelado" : "Resolvido";
  }
  return note.lifecycleStatus === "cancelled" ? "Novo ajuste solicitado" : "Ajuste atendido";
}

function resolutionFallback(note: SupervisionNoteEntry): string {
  if (note.lifecycleStatus === "cancelled") {
    return isAdjustmentNote(note.noteType)
      ? "Solicitação encerrada para um novo ajuste."
      : "Solicitação cancelada.";
  }
  return isAdjustmentNote(note.noteType) ? "Ajuste considerado atendido." : "Solicitação resolvida.";
}

function progressLabel(previous: number, next: number): string {
  if (previous === next) return `${next}%`;
  return `${previous}% → ${next}%`;
}

export function progressUpdateToHistoryEntry(
  item: ActionPlanProgressUpdate & { situation?: string },
): ActionHistoryEntry {
  return {
    id: item.id,
    occurredAt: item.createdAt,
    situation: item.situation ?? ACTION_PLAN_REGISTRY[item.newStatus].label,
    progress: progressLabel(item.previousPercentage, item.newPercentage),
    update: progressUpdateHistoryText(item),
    authorName: item.createdByName,
  };
}

function noteHistoryEntries(note: SupervisionNoteEntry): ActionHistoryEntry[] {
  const label = noteLabel(note.noteType);
  const entries: ActionHistoryEntry[] = [
    {
      id: note.id,
      occurredAt: note.createdAt,
      situation: label,
      progress: "",
      update: note.body.trim(),
      authorName: note.authorName,
    },
  ];
  const response = note.responseBody?.trim();
  if (note.respondedAt && response) {
    entries.push({
      id: `${note.id}:response`,
      occurredAt: note.respondedAt,
      situation: "Resposta do órgão",
      progress: "",
      update: response,
      authorName: note.respondedByName?.trim() || "",
    });
  }
  if (note.resolvedAt) {
    const resolution = note.resolutionBody?.trim();
    entries.push({
      id: `${note.id}:resolution`,
      occurredAt: note.resolvedAt,
      situation: resolutionSituation(note),
      progress: "",
      update: resolution || resolutionFallback(note),
      authorName: note.resolvedByName?.trim() || "",
    });
  }
  return entries;
}

function deadlineHistoryEntries(
  request: ActionPlanDeadlineChangeRequest,
): ActionHistoryEntry[] {
  const isStart = request.changeTarget === "start_date";
  const requested = isStart ? request.requestedStartDate : request.requestedDueDate;
  const requestedLabel = requested ? formatLocalDate(requested) : "—";
  const entries: ActionHistoryEntry[] = [
    {
      id: request.id,
      occurredAt: request.requestedAt,
      situation: isStart ? "Alteração do início" : "Alteração do final",
      progress: "",
      update: `Solicitado ${requestedLabel}.\n${request.reason.trim()}`,
      authorName: request.requestedByName,
    },
  ];
  if (request.decidedAt && request.status !== "pending") {
    entries.push({
      id: `${request.id}:decision`,
      occurredAt: request.decidedAt,
      situation: request.status === "approved" ? "Alteração aprovada" : "Alteração recusada",
      progress: "",
      update: request.decisionReason?.trim() || "",
      authorName: request.decidedByName?.trim() || "",
    });
  }
  return entries;
}

function compareHistory(left: ActionHistoryEntry, right: ActionHistoryEntry): number {
  const byTime = left.occurredAt.localeCompare(right.occurredAt);
  if (byTime !== 0) return byTime;
  return left.id.localeCompare(right.id);
}

type AdjustmentWindow = {
  id: string;
  openedAt: string;
  closedAt: string | null;
  /** "Considerar atendida" mantém só o percentual gravado durante o ajuste. */
  restoresProgress: boolean;
};

/** Ajuste aberto ou reconhecido zera o andamento exibido até a decisão da supervisão. */
function adjustmentWindows(notes: SupervisionNoteEntry[]): AdjustmentWindow[] {
  const windows: AdjustmentWindow[] = [];
  for (const note of notes) {
    if (!note.actionPlanId || !isAdjustmentNote(note.noteType)) continue;
    if (note.lifecycleStatus === "superseded") continue;
    if (note.lifecycleStatus === "cancelled" && !note.resolvedAt) continue;
    const closed =
      note.lifecycleStatus === "resolved" || note.lifecycleStatus === "cancelled"
        ? note.resolvedAt
        : null;
    windows.push({
      id: note.id,
      openedAt: note.createdAt,
      closedAt: closed,
      restoresProgress: note.lifecycleStatus === "resolved",
    });
  }
  return windows;
}

function adjustmentOpenAt(
  occurredAt: string,
  windows: AdjustmentWindow[],
  exceptId?: string,
): boolean {
  return windows.some((window) => {
    if (exceptId && window.id === exceptId) return false;
    if (occurredAt < window.openedAt) return false;
    if (window.closedAt === null) return true;
    return occurredAt < window.closedAt;
  });
}

/**
 * O pedido de ajuste mostra a queda para 0% até o órgão gravar outro percentual.
 * Essa gravação passa a valer na hora, também nos eventos seguintes e nos relatórios.
 * "Ajuste atendido" não devolve o 100% anterior: sem gravação nova, permanece 0%.
 * Encerrar para um novo ajuste também volta a 0% até a próxima gravação.
 */
function withDisplayedProgress(
  entries: ActionHistoryEntry[],
  windows: AdjustmentWindow[],
  storedById: Map<string, number>,
  progressUpdateIds: ReadonlySet<string>,
  changedProgressIds: ReadonlySet<string>,
): ActionHistoryEntry[] {
  let stored: number | null = null;
  let displayed: number | null = null;
  let informedDuringAdjustment = false;
  return [...entries].sort(compareHistory).map((entry) => {
    const nextStored = storedById.get(entry.id);
    const opening = windows.find((window) => window.id === entry.id);
    const closing = windows.find((window) => entry.id === `${window.id}:resolution`);
    const suspended = adjustmentOpenAt(entry.occurredAt, windows, opening?.id);
    const informsProgress = progressUpdateIds.has(entry.id);
    const changesPercentage = changedProgressIds.has(entry.id);

    let progress: string;
    if (opening) {
      const from = displayed;
      displayed = 0;
      informedDuringAdjustment = false;
      progress = from === null || from === 0 ? "0%" : `${from}% → 0%`;
    } else if (informsProgress && !changesPercentage) {
      progress = displayed === null ? "0%" : `${displayed}%`;
    } else if (informsProgress && suspended && nextStored !== undefined) {
      const from = displayed ?? 0;
      displayed = nextStored;
      informedDuringAdjustment = true;
      progress = from === nextStored ? `${nextStored}%` : `${from}% → ${nextStored}%`;
    } else if (informsProgress && nextStored !== undefined) {
      displayed = nextStored;
      progress = entry.progress;
    } else if (suspended && !informedDuringAdjustment) {
      displayed = 0;
      progress = "0%";
    } else if (closing && !closing.restoresProgress && !informedDuringAdjustment) {
      displayed = 0;
      informedDuringAdjustment = false;
      progress = "0%";
    } else if (closing?.restoresProgress) {
      if (!informedDuringAdjustment) displayed = 0;
      informedDuringAdjustment = false;
      progress = `${displayed ?? 0}%`;
    } else if (displayed === 0 && !informedDuringAdjustment) {
      progress = "0%";
    } else if (nextStored !== undefined) {
      displayed = nextStored;
      progress = entry.progress;
    } else {
      progress = displayed === null ? "—" : `${displayed}%`;
    }

    if (nextStored !== undefined) stored = nextStored;
    return progress === entry.progress ? entry : { ...entry, progress };
  });
}

function latestClosedAdjustment(
  notes: SupervisionNoteEntry[],
): SupervisionNoteEntry | null {
  return notes
    .filter(
      (note) =>
        note.actionPlanId &&
        isAdjustmentNote(note.noteType) &&
        (note.lifecycleStatus === "cancelled" || note.lifecycleStatus === "resolved") &&
        note.resolvedAt,
    )
    .sort((left, right) => (left.resolvedAt ?? "").localeCompare(right.resolvedAt ?? ""))
    .at(-1) ?? null;
}

function progressRecordingChangesPercentage(
  update: Pick<ActionPlanProgressUpdate, "previousPercentage" | "newPercentage">,
): boolean {
  return update.newPercentage !== update.previousPercentage;
}

/** O percentual exibido segue em 0% depois de "Solicitar novo ajuste", até uma nova gravação. */
export function progressDisplayHeldAtZero(sources: {
  notes: SupervisionNoteEntry[];
  progressUpdates: ActionPlanProgressUpdate[];
}): boolean {
  const adjustments = sources.notes.filter(
    (note) => note.actionPlanId && isAdjustmentNote(note.noteType),
  );
  if (
    adjustments.some(
      (note) => note.lifecycleStatus === "open" || note.lifecycleStatus === "acknowledged",
    )
  ) {
    return false;
  }
  const latestClose = latestClosedAdjustment(adjustments);
  const closedAt = latestClose?.resolvedAt;
  if (!latestClose || latestClose.lifecycleStatus !== "cancelled" || !closedAt) {
    return false;
  }
  return !sources.progressUpdates.some(
    (update) => update.createdAt > closedAt && progressRecordingChangesPercentage(update),
  );
}

/**
 * "Ajuste atendido" não recoloca o 100% anterior.
 * O percentual gravado só volta a aparecer se o número mudou depois do pedido.
 * Resposta com o mesmo percentual não conta como gravação nova.
 */
export function progressNotRestoredAfterAttendance(sources: {
  notes: SupervisionNoteEntry[];
  progressUpdates: ActionPlanProgressUpdate[];
}): boolean {
  const adjustments = sources.notes.filter(
    (note) => note.actionPlanId && isAdjustmentNote(note.noteType),
  );
  if (
    adjustments.some(
      (note) => note.lifecycleStatus === "open" || note.lifecycleStatus === "acknowledged",
    )
  ) {
    return false;
  }
  const latestClose = latestClosedAdjustment(adjustments);
  if (!latestClose || latestClose.lifecycleStatus !== "resolved") return false;
  return !sources.progressUpdates.some(
    (update) =>
      update.createdAt > latestClose.createdAt && progressRecordingChangesPercentage(update),
  );
}

function sortHistory(entries: ActionHistoryEntry[]): ActionHistoryEntry[] {
  return entries.sort((left, right) => compareHistory(right, left));
}

/** O pedido reaberto usa o mesmo texto da linha "Novo ajuste solicitado". */
function successorAdjustmentIds(notes: SupervisionNoteEntry[]): Set<string> {
  const hidden = new Set<string>();
  for (const note of notes) {
    if (!isAdjustmentNote(note.noteType) || note.lifecycleStatus !== "cancelled") continue;
    const resolution = note.resolutionBody?.trim();
    if (!resolution || !note.resolvedAt || !note.actionPlanId) continue;
    for (const later of notes) {
      if (later.id === note.id || later.actionPlanId !== note.actionPlanId) continue;
      if (!isAdjustmentNote(later.noteType) || later.createdAt < note.resolvedAt) continue;
      if (
        (later.lifecycleStatus === "open" || later.lifecycleStatus === "acknowledged") &&
        later.body.trim() === resolution
      ) {
        hidden.add(later.id);
      }
    }
  }
  return hidden;
}

export function buildActionHistory(sources: {
  progressUpdates: ActionPlanProgressUpdate[];
  detailAuditEntries: ActionPlanAuditEntry[];
  notes: SupervisionNoteEntry[];
  deadlineRequests: ActionPlanDeadlineChangeRequest[];
}): ActionHistoryEntry[] {
  const updates = [
    ...sources.progressUpdates,
    ...detailUpdatesMissingFromProgressHistory(sources.detailAuditEntries),
  ];
  const progress = updates.map(progressUpdateToHistoryEntry);
  const reopened = successorAdjustmentIds(sources.notes);
  const notes = sources.notes
    .filter((note) => note.actionPlanId)
    .flatMap((note) => {
      const entries = noteHistoryEntries(note);
      if (!reopened.has(note.id)) return entries;
      return entries.filter((entry) => entry.id !== note.id);
    });
  const deadlines = sources.deadlineRequests.flatMap(deadlineHistoryEntries);
  return sortHistory(
    withDisplayedProgress(
      [...progress, ...notes, ...deadlines],
      adjustmentWindows(sources.notes),
      new Map(updates.map((item) => [item.id, item.newPercentage])),
      new Set(sources.progressUpdates.map((item) => item.id)),
      new Set(
        sources.progressUpdates
          .filter(progressRecordingChangesPercentage)
          .map((item) => item.id),
      ),
    ),
  );
}
