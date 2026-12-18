"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  listRespondentSupervisionNotes,
  listSupervisionNotes,
} from "@/features/improvement-management/action-plans/client";
import { isPendingSupervisionNote } from "@/features/improvement-management/action-plans/monitoring/build-monitoring-history";
import {
  completionAwaitsAcceptance,
  displayedActionProgress,
} from "@/features/improvement-management/action-plans/plan-progress";
import {
  sectionMetricsWithDisplayedProgress,
  type SectionActionPlanGroup,
  type SectionActionPlanMetrics,
} from "@/features/improvement-management/action-plans/section-action-plan-model";
import type { SectionActionPlanWorkspaceRole } from "@/features/improvement-management/action-plans/components/section/section-workspace-navigation";
import type { SupervisionNoteEntry } from "@/features/improvement-management/action-plans/types";

export type AdjustmentNotesLoad = {
  state: "loading" | "ready" | "error";
  notes: SupervisionNoteEntry[];
};

type AdjustmentTarget = {
  recommendationId: string;
  actionIds: string[];
};

type AdjustmentProgressValue = {
  provisionByActionId: ReadonlyMap<string, boolean | null>;
  notesByRecommendationId: ReadonlyMap<string, AdjustmentNotesLoad>;
};

const EMPTY_MAP = new Map<string, boolean | null>();
const EMPTY_NOTES = new Map<string, AdjustmentNotesLoad>();

const AdjustmentProgressContext = createContext<AdjustmentProgressValue | null>(null);

export function notesForAction(
  notes: SupervisionNoteEntry[],
  actionId: string,
  actionIds: readonly string[],
): SupervisionNoteEntry[] {
  const knownIds = new Set(actionIds);
  const carriesUnassigned = actionId === actionIds[0];
  return notes.filter((note) => {
    if (note.actionPlanId === actionId) return true;
    if (!carriesUnassigned) return false;
    return !note.actionPlanId || !knownIds.has(note.actionPlanId);
  });
}

function provisionFromNotes(notes: SupervisionNoteEntry[]): boolean {
  return notes.length > 0 && notes.every((note) => note.lifecycleStatus === "acknowledged");
}

function targetsOf(section: SectionActionPlanGroup): AdjustmentTarget[] {
  const targets: AdjustmentTarget[] = [];
  for (const recommendation of section.recommendations) {
    if (recommendation.recommendationStatus !== "adjustment_requested") continue;
    targets.push({
      recommendationId: recommendation.recommendationId,
      actionIds: recommendation.actions.map((action) => action.id),
    });
  }
  return targets;
}

export function AdjustmentProgressProvider({
  role,
  section,
  children,
}: {
  role: SectionActionPlanWorkspaceRole;
  section: SectionActionPlanGroup;
  children: ReactNode;
}) {
  const targets = useMemo(() => targetsOf(section), [section]);
  const targetKey = targets.map((target) => target.recommendationId).join("\u0000");
  const [loaded, setLoaded] = useState<{
    key: string;
    notesByRecommendationId: ReadonlyMap<string, AdjustmentNotesLoad>;
  } | null>(null);

  useEffect(() => {
    if (targets.length === 0) return;
    let cancelled = false;
    const loader = role === "admin" ? listSupervisionNotes : listRespondentSupervisionNotes;
    void Promise.all(
      targets.map(async (target) => {
        try {
          const page = await loader(target.recommendationId, {
            lifecycleStatuses: ["open", "acknowledged"],
            limit: 25,
          });
          return [
            target.recommendationId,
            {
              state: "ready" as const,
              notes: page.items.filter(isPendingSupervisionNote),
            },
          ] as const;
        } catch {
          return [
            target.recommendationId,
            { state: "error" as const, notes: [] },
          ] as const;
        }
      }),
    ).then((entries) => {
      if (cancelled) return;
      setLoaded({ key: targetKey, notesByRecommendationId: new Map(entries) });
    });
    return () => {
      cancelled = true;
    };
  }, [role, targetKey, targets]);

  const value = useMemo<AdjustmentProgressValue>(() => {
    if (targets.length === 0) {
      return { provisionByActionId: EMPTY_MAP, notesByRecommendationId: EMPTY_NOTES };
    }
    const notesByRecommendationId =
      loaded?.key === targetKey ? loaded.notesByRecommendationId : new Map(
        targets.map((target) => [target.recommendationId, { state: "loading" as const, notes: [] }]),
      );
    const provisionByActionId = new Map<string, boolean | null>();
    for (const target of targets) {
      const load = notesByRecommendationId.get(target.recommendationId);
      for (const actionId of target.actionIds) {
        if (!load || load.state !== "ready") {
          provisionByActionId.set(actionId, null);
          continue;
        }
        provisionByActionId.set(
          actionId,
          provisionFromNotes(notesForAction(load.notes, actionId, target.actionIds)),
        );
      }
    }
    return { provisionByActionId, notesByRecommendationId };
  }, [loaded, targetKey, targets]);

  return (
    <AdjustmentProgressContext.Provider value={value}>
      {children}
    </AdjustmentProgressContext.Provider>
  );
}

export function useAdjustmentProgress(): AdjustmentProgressValue | null {
  return useContext(AdjustmentProgressContext);
}

export function useDisplayedSectionMetrics(
  section: SectionActionPlanGroup,
): SectionActionPlanMetrics {
  const progress = useAdjustmentProgress();
  return useMemo(() => {
    if (!progress) return section.metrics;
    return sectionMetricsWithDisplayedProgress(section.recommendations, (action, recommendation) => {
      const informed = progress.provisionByActionId.get(action.id);
      return displayedActionProgress(action.progressPercentage, {
        cancelled: action.status === "cancelled",
        adjustmentRequested: recommendation.recommendationStatus === "adjustment_requested",
        provisionInformed: informed === undefined ? true : informed,
        awaitingAcceptance: completionAwaitsAcceptance(
          recommendation.recommendationStatus,
          action.status,
        ),
      });
    });
  }, [progress, section]);
}

export function useRecommendationAdjustmentLoad(
  recommendationId: string,
): AdjustmentNotesLoad | null {
  const progress = useAdjustmentProgress();
  if (!progress) return null;
  return progress.notesByRecommendationId.get(recommendationId) ?? null;
}
