"use client";

import type { PlanStatus } from "@/features/improvement-management/action-plans/schemas";
import { formSurface } from "@/shared/layout/form-surface";
import { ACTION_PLAN_REGISTRY } from "@/shared/ui/status-registry";
import { WorkflowStatusBadge } from "@/shared/ui/components/workflow-status-badge";

export const PLAN_STATUS_LABELS: Record<PlanStatus, string> = Object.fromEntries(
  (Object.keys(ACTION_PLAN_REGISTRY) as PlanStatus[]).map((k) => [
    k,
    ACTION_PLAN_REGISTRY[k].label,
  ]),
) as Record<PlanStatus, string>;

/** A execução chegou a 100%, mas a supervisão ainda não aceitou o resultado. */
export const COMPLETION_PENDING_ADJUSTMENT_LABEL = "Conclusão pendente de ajuste";

export function completionPendingAdjustment(status: PlanStatus, adjustmentRequested: boolean): boolean {
  return adjustmentRequested && status === "completed";
}

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  return (
    <WorkflowStatusBadge domain="action_plan" status={status} />
  );
}

export function CompletionPendingAdjustmentTag() {
  return (
    <span className={`${formSurface.badge.base} ${formSurface.badge.warning}`}>
      {COMPLETION_PENDING_ADJUSTMENT_LABEL}
    </span>
  );
}

export function ActionSituationBadge({
  status,
  adjustmentRequested = false,
  awaitingAcceptance = false,
}: {
  status: PlanStatus;
  adjustmentRequested?: boolean;
  /** A execução foi concluída e a supervisão ainda não respondeu o aceite. */
  awaitingAcceptance?: boolean;
}) {
  if (completionPendingAdjustment(status, adjustmentRequested)) {
    return <CompletionPendingAdjustmentTag />;
  }
  if (awaitingAcceptance && status === "completed") {
    return <WorkflowStatusBadge domain="recommendation" status="awaiting_approval" />;
  }
  return <PlanStatusBadge status={status} />;
}