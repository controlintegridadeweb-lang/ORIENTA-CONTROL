"use client";

import { useCallback, useEffect, useMemo } from "react";
import { usePatchState } from "@/shared/hooks/use-patch-state";
import { describeError } from "@/infrastructure/notifications/notify";
import {
  listActionPlanAudit,
  listActionPlanDocuments,
  listActionPlanProgressUpdates,
  listAdminDeadlineChangeRequests,
  listRespondentActionPlanAudit,
  listRespondentActionPlanDocuments,
  listRespondentActionPlanProgressUpdates,
  listRespondentDeadlineChangeRequests,
  listRespondentSupervisionNotes,
  listSupervisionNotes,
  type SupervisionHistoryPageInput,
} from "@/features/improvement-management/action-plans/client";
import type { ActionPlanDocument } from "@/features/improvement-management/action-plans/domain-model";
import type {
  ActionPlanAuditEntry,
  ActionPlanDeadlineChangeRequest,
  ActionPlanProgressUpdate,
  SupervisionNoteEntry,
} from "@/features/improvement-management/action-plans/types";
import type { AuditFeedItem } from "@/features/improvement-management/recommendations/components/hub/action-plan-audit-feed";
import {
  buildPendingDecisions,
  isPendingSupervisionNote,
} from "@/features/improvement-management/action-plans/monitoring/build-monitoring-history";
import {
  buildActionHistory,
  HISTORY_AUDIT_LIMIT,
  progressDisplayHeldAtZero,
  progressNotRestoredAfterAttendance,
} from "@/features/improvement-management/action-plans/monitoring/action-detail-history";

const SUPERVISION_PAGE_SIZE = 100;
const DEADLINE_LIMIT = 50;
const AUDIT_PAGE_SIZE = 20;

type Role = "admin" | "respondent";

type Args = {
  role: Role;
  recommendationId: string | undefined;
  selectedActionId: string | null;
};

type NotesLoader = (
  recommendationId: string,
  page: SupervisionHistoryPageInput,
) => Promise<{ items: SupervisionNoteEntry[]; hasMore: boolean }>;

async function loadActionSupervisionNotes(
  loader: NotesLoader,
  recommendationId: string,
  actionPlanId: string,
): Promise<SupervisionNoteEntry[]> {
  const items: SupervisionNoteEntry[] = [];
  let offset = 0;
  while (true) {
    const page = await loader(recommendationId, {
      actionPlanId,
      limit: SUPERVISION_PAGE_SIZE,
      offset,
    });
    items.push(...page.items);
    if (!page.hasMore || page.items.length === 0) return items;
    offset += page.items.length;
  }
}

function withCreatedNote(
  notes: SupervisionNoteEntry[],
  created: SupervisionNoteEntry,
): SupervisionNoteEntry[] {
  const supersedesApproval =
    created.noteType === "approval" || created.noteType === "adjustment_request";
  const next = notes
    .filter((note) => note.id !== created.id)
    .map((note) => {
      if (
        supersedesApproval
        && note.actionPlanId === created.actionPlanId
        && note.noteType === "approval"
        && note.lifecycleStatus === "effective"
      ) {
        return { ...note, lifecycleStatus: "superseded" };
      }
      return note;
    });
  return [created, ...next];
}

function openRequestActionIdsFromNotes(notes: SupervisionNoteEntry[]): Set<string> {
  return new Set(
    notes
      .filter(isPendingSupervisionNote)
      .map((note) => note.actionPlanId)
      .filter((actionPlanId): actionPlanId is string => Boolean(actionPlanId)),
  );
}

export function useActionMonitoringWorkspace({
  role,
  recommendationId,
  selectedActionId,
}: Args) {
  const [state, patchState] = usePatchState({
    notes: [] as SupervisionNoteEntry[],
    notesError: null as string | null,
    notesLoading: false,
    notesRetry: 0,
    openRequestActionIds: new Set<string>(),
    deadlineRequests: [] as ActionPlanDeadlineChangeRequest[],
    deadlineError: null as string | null,
    deadlineLoading: false,
    deadlineRetry: 0,
    progressUpdates: [] as ActionPlanProgressUpdate[],
    detailAuditEntries: [] as ActionPlanAuditEntry[],
    progressError: null as string | null,
    progressLoading: false,
    documents: [] as ActionPlanDocument[],
    documentsLoading: true,
    progressRetry: 0,
    auditEntries: [] as ActionPlanAuditEntry[],
    auditOffset: 0,
    auditTotal: 0,
    auditHasMore: false,
    auditLoading: false,
    auditError: null as string | null,
    auditRetry: 0,
  });

  useEffect(() => {
    patchState({ auditOffset: 0 });
  }, [recommendationId, selectedActionId, patchState]);

  useEffect(() => {
    if (!recommendationId || !selectedActionId) {
      patchState({
        notes: [],
        notesError: null,
        notesLoading: false,
        openRequestActionIds: new Set(),
      });
      return;
    }

    let cancelled = false;
    patchState({
      notes: [],
      notesLoading: true,
      notesError: null,
      openRequestActionIds: new Set(),
    });
    const notesLoader =
      role === "admin" ? listSupervisionNotes : listRespondentSupervisionNotes;

    void loadActionSupervisionNotes(
      notesLoader,
      recommendationId,
      selectedActionId,
    )
      .then((notes) => {
        if (cancelled) return;
        patchState({
          notes,
          openRequestActionIds: openRequestActionIdsFromNotes(notes),
        });
      })
      .catch((caught) => {
        if (cancelled) return;
        patchState({
          notes: [],
          openRequestActionIds: new Set(),
          notesError: describeError(caught, "Falha ao carregar as pendências da supervisão."),
        });
      })
      .finally(() => {
        if (!cancelled) patchState({ notesLoading: false });
      });

    return () => {
      cancelled = true;
    };
  }, [recommendationId, selectedActionId, role, state.notesRetry, patchState]);

  useEffect(() => {
    if (!selectedActionId) {
      patchState({
        deadlineRequests: [],
        deadlineError: null,
        deadlineLoading: false,
        progressUpdates: [],
        detailAuditEntries: [],
        progressError: null,
        progressLoading: false,
        documents: [],
        documentsLoading: false,
      });
      return;
    }

    let cancelled = false;
    patchState({
      deadlineLoading: true,
      deadlineError: null,
      progressLoading: true,
      progressError: null,
      documentsLoading: true,
    });

    const deadlineLoader =
      role === "admin"
        ? listAdminDeadlineChangeRequests
        : listRespondentDeadlineChangeRequests;
    const progressLoader =
      role === "admin"
        ? listActionPlanProgressUpdates
        : listRespondentActionPlanProgressUpdates;
    const documentLoader =
      role === "admin" ? listActionPlanDocuments : listRespondentActionPlanDocuments;
    const auditLoader = role === "admin" ? listActionPlanAudit : listRespondentActionPlanAudit;

    void Promise.all([
      deadlineLoader({ planId: selectedActionId, limit: DEADLINE_LIMIT, offset: 0 }),
      progressLoader(selectedActionId),
      documentLoader(selectedActionId),
      auditLoader(selectedActionId, { limit: HISTORY_AUDIT_LIMIT, offset: 0 }).catch(
        () => ({ items: [] as ActionPlanAuditEntry[] }),
      ),
    ])
      .then(([deadlinePage, progressItems, documentItems, auditPage]) => {
        if (cancelled) return;
        patchState({
          deadlineRequests: deadlinePage.items,
          progressUpdates: progressItems,
          detailAuditEntries: auditPage.items,
          documents: documentItems,
        });
      })
      .catch((caught) => {
        if (cancelled) return;
        const message = describeError(caught, "Falha ao carregar o acompanhamento.");
        patchState({
          deadlineError: message,
          progressError: message,
        });
      })
      .finally(() => {
        if (!cancelled) {
          patchState({
            deadlineLoading: false,
            progressLoading: false,
            documentsLoading: false,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    selectedActionId,
    role,
    state.deadlineRetry,
    state.progressRetry,
    patchState,
  ]);

  useEffect(() => {
    if (!selectedActionId) {
      patchState({
        auditEntries: [],
        auditTotal: 0,
        auditHasMore: false,
        auditError: null,
        auditLoading: false,
      });
      return;
    }
    let cancelled = false;
    patchState({ auditLoading: true, auditError: null });
    const loader = role === "admin" ? listActionPlanAudit : listRespondentActionPlanAudit;
    void loader(selectedActionId, {
      limit: AUDIT_PAGE_SIZE,
      offset: state.auditOffset,
    })
      .then((page) => {
        if (cancelled) return;
        patchState({
          auditEntries: page.items,
          auditTotal: page.total,
          auditHasMore: page.hasMore,
        });
      })
      .catch((caught) => {
        if (!cancelled) {
          patchState({
            auditError: describeError(caught, "Falha ao carregar a auditoria da ação."),
          });
        }
      })
      .finally(() => {
        if (!cancelled) patchState({ auditLoading: false });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedActionId, role, state.auditOffset, state.auditRetry, patchState]);

  const actionNotes = state.notes;

  const pendingItems = useMemo(
    () =>
      buildPendingDecisions({
        notes: actionNotes,
        deadlineRequests: state.deadlineRequests,
      }),
    [actionNotes, state.deadlineRequests],
  );

  const progressHeldAtZero = useMemo(
    () =>
      progressDisplayHeldAtZero({
        notes: actionNotes,
        progressUpdates: state.progressUpdates,
      }),
    [actionNotes, state.progressUpdates],
  );
  const progressNotRestored = useMemo(
    () =>
      progressNotRestoredAfterAttendance({
        notes: actionNotes,
        progressUpdates: state.progressUpdates,
      }),
    [actionNotes, state.progressUpdates],
  );

  const historyItems = useMemo(
    () =>
      buildActionHistory({
        progressUpdates: state.progressUpdates,
        detailAuditEntries: state.detailAuditEntries,
        notes: actionNotes,
        deadlineRequests: state.deadlineRequests,
      }),
    [state.progressUpdates, state.detailAuditEntries, actionNotes, state.deadlineRequests],
  );

  const auditFeedItems = useMemo<AuditFeedItem[]>(
    () =>
      state.auditEntries.map((entry) => ({
        id: entry.id,
        entry,
      })),
    [state.auditEntries],
  );

  const operationalLoading =
    (state.notesLoading && state.notes.length === 0)
    || (state.deadlineLoading && state.deadlineRequests.length === 0)
    || (state.progressLoading && state.progressUpdates.length === 0);
  const operationalError = state.notesError ?? state.deadlineError ?? state.progressError;

  const retryOperational = useCallback(() => {
    patchState((current) => ({
      notesRetry: current.notesRetry + 1,
      deadlineRetry: current.deadlineRetry + 1,
      progressRetry: current.progressRetry + 1,
    }));
  }, [patchState]);

  return {
    openRequestActionIds: state.openRequestActionIds,
    supervisionLoading: state.notesLoading,
    supervisionError: state.notesError,
    pendingItems,
    progressHeldAtZero,
    progressNotRestored,
    progressUpdates: historyItems,
    documents: state.documents,
    documentsLoading: state.documentsLoading,
    operationalLoading,
    operationalError,
    retryOperational,
    auditFeedItems,
    auditLoading: state.auditLoading,
    auditError: state.auditError,
    auditTotal: state.auditTotal,
    auditOffset: state.auditOffset,
    auditHasMore: state.auditHasMore,
    auditPageSize: AUDIT_PAGE_SIZE,
    retryAudit: () => patchState((current) => ({ auditRetry: current.auditRetry + 1 })),
    previousAuditPage: () =>
      patchState((current) => ({
        auditOffset: Math.max(0, current.auditOffset - AUDIT_PAGE_SIZE),
      })),
    nextAuditPage: () =>
      patchState((current) => ({
        auditOffset: current.auditOffset + AUDIT_PAGE_SIZE,
      })),
    replaceNote: (updated: SupervisionNoteEntry) => {
      patchState((current) => {
        const exists = current.notes.some((note) => note.id === updated.id);
        const notes = exists
          ? current.notes.map((note) => (note.id === updated.id ? updated : note))
          : [updated, ...current.notes];
        return {
          notes,
          openRequestActionIds: openRequestActionIdsFromNotes(notes),
        };
      });
    },
    prependNote: (created: SupervisionNoteEntry) => {
      patchState((current) => {
        const notes = withCreatedNote(current.notes, created);
        return {
          notes,
          openRequestActionIds: openRequestActionIdsFromNotes(notes),
        };
      });
    },
    replaceDeadline: (updated: ActionPlanDeadlineChangeRequest) => {
      patchState((current) => ({
        deadlineRequests: current.deadlineRequests.map((item) =>
          item.id === updated.id ? updated : item,
        ),
      }));
    },
    refreshOpenRequests: async () => {
      if (!recommendationId || !selectedActionId) return;
      const notesLoader =
        role === "admin" ? listSupervisionNotes : listRespondentSupervisionNotes;
      const notes = await loadActionSupervisionNotes(
        notesLoader,
        recommendationId,
        selectedActionId,
      );
      patchState({
        notes,
        openRequestActionIds: openRequestActionIdsFromNotes(notes),
      });
    },
  };
}
