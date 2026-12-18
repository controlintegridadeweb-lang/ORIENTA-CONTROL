"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Ban, CalendarClock, CalendarPlus, FileText, Pencil, Trash2 } from "lucide-react";
import type { ActionPlanAction } from "@/features/improvement-management/action-plans/domain-model";
import type { ActionPanelMode } from "@/features/improvement-management/action-plans/components/execution/action-plan-action-list";
import { UpdateActionProgressForm } from "@/features/improvement-management/action-plans/components/execution/update-action-progress-form";
import { EditActionDetailsForm } from "@/features/improvement-management/action-plans/components/execution/edit-action-details-form";
import {
  CorrectActionForm,
  type CorrectionGuidance,
} from "@/features/improvement-management/action-plans/components/execution/correct-action-form";
import { RequestDeadlineChangeForm } from "@/features/improvement-management/action-plans/components/execution/request-deadline-change-form";
import { CancelActionDialog } from "@/features/improvement-management/action-plans/components/execution/cancel-action-dialog";
import { useActionPlanResponsibleMembers } from "@/features/improvement-management/action-plans/components/execution/use-action-plan-responsible-members";
import {
  ActionPlanRowOptionsMenu,
  type ActionPlanRowMenuItem,
} from "@/features/improvement-management/action-plans/components/execution/action-plan-row-options-menu";
import { ActionPlanEvidenceManager } from "@/features/improvement-management/recommendations/components/hub/action-plan-evidence-manager";
import type { SectionActionPlanWorkspaceRole } from "@/features/improvement-management/action-plans/components/section/section-workspace-navigation";
import { deleteRespondentActionPlan } from "@/features/improvement-management/action-plans/client";
import { invalidateRespondentOverviewCache } from "@/features/improvement-management/action-plans/respondent-overview/cache";
import { recommendationCardType } from "@/features/improvement-management/recommendations/components/recommendation-card-typography";
import { formSurface } from "@/shared/layout/form-surface";
import { useConfirm } from "@/shared/ui/components/confirm-dialog";
import { describeError, notify } from "@/infrastructure/notifications/notify";

type Tool = Exclude<ActionPanelMode, { kind: "none" } | { kind: "create" }>["kind"];

type Props = {
  role: SectionActionPlanWorkspaceRole;
  action: ActionPlanAction;
  recommendationId: string;
  /** A supervisão devolveu a recomendação e o respondente precisa alterar a ação. */
  adjustmentRequested?: boolean;
  /** A execução foi concluída e a ação fica travada até a supervisão responder o aceite. */
  awaitingAcceptance?: boolean;
  /** A providência já foi enviada e a decisão da supervisão ainda não chegou. */
  waitingSupervision?: boolean;
  /** Rótulo da ação no plano, por exemplo "Ação A1". */
  actionLabel: string;
  /** Comentário aberto da supervisão, exibido dentro do formulário de correção. */
  correctionGuidance?: CorrectionGuidance | null;
  /** O cartão esconde o aviso externo enquanto o formulário de correção está aberto. */
  onCorrectionOpenChange?: (open: boolean) => void;
};

function initialTool(
  actionId: string,
  searchParams: { get: (key: string) => string | null },
  adjustmentRequested: boolean,
): Tool | null {
  if (searchParams.get("action") !== actionId) return null;
  if (searchParams.get("panel") !== "progress") return null;
  return adjustmentRequested ? "edit" : "progress";
}

export function SectionActionControls({
  role,
  action,
  recommendationId,
  adjustmentRequested = false,
  awaitingAcceptance = false,
  waitingSupervision = false,
  actionLabel,
  correctionGuidance = null,
  onCorrectionOpenChange,
}: Props) {
  const searchParams = useSearchParams();
  const confirm = useConfirm();
  const [tool, setTool] = useState<Tool | null>(() =>
    initialTool(action.id, searchParams, adjustmentRequested),
  );
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const needsMembers = role === "respondent" && tool === "edit";
  const responsible = useActionPlanResponsibleMembers(needsMembers);
  const cancelled = action.status === "cancelled";
  const showAdjustmentActions = role === "respondent" && !cancelled && adjustmentRequested;
  const heldForSupervision = waitingSupervision || awaitingAcceptance;

  useEffect(() => {
    onCorrectionOpenChange?.(showAdjustmentActions && tool === "edit");
  }, [onCorrectionOpenChange, showAdjustmentActions, tool]);

  function toggle(next: Tool) {
    setTool((current) => (current === next ? null : next));
  }

  async function refresh() {
    invalidateRespondentOverviewCache();
  }

  async function removeAction() {
    const accepted = await confirm({
      title: "Remover esta ação?",
      description: "A ação será excluída do plano. Essa operação não pode ser desfeita.",
      confirmLabel: "Remover",
      cancelLabel: "Manter",
      tone: "danger",
    });
    if (!accepted) return;
    setDeleting(true);
    try {
      await deleteRespondentActionPlan({
        planId: action.id,
        recommendationId,
        expectedRevision: action.revision,
      });
      notify.success("Ação removida.");
      setTool(null);
      await refresh();
    } catch (caught) {
      notify.error(describeError(caught, "Falha ao remover a ação."));
    } finally {
      setDeleting(false);
    }
  }

  const menuItems: ActionPlanRowMenuItem[] = [
    ...(role === "respondent" && !cancelled
      ? [
          ...(showAdjustmentActions || heldForSupervision
            ? []
            : [
                {
                  key: "edit",
                  label: "Dados",
                  icon: Pencil,
                  onSelect: () => toggle("edit"),
                },
              ]),
          {
            key: "start",
            label: "Solicitar início",
            icon: CalendarPlus,
            onSelect: () => toggle("start"),
          },
          {
            key: "deadline",
            label: "Solicitar final",
            icon: CalendarClock,
            onSelect: () => toggle("deadline"),
          },
        ]
      : []),
    ...(role === "respondent"
      ? [
          {
            key: "evidence",
            label: "Comprovantes",
            icon: FileText,
            onSelect: () => toggle("evidence"),
          },
        ]
      : []),
    ...(role === "respondent" && !cancelled
      ? [
          {
            key: "cancel",
            label: "Cancelar",
            icon: Ban,
            onSelect: () => setCancelOpen(true),
          },
          {
            key: "delete",
            label: "Remover",
            icon: Trash2,
            tone: "danger" as const,
            disabled: deleting,
            onSelect: () => void removeAction(),
          },
        ]
      : []),
  ];

  return (
    <>
      <div className="flex w-full flex-wrap justify-end gap-2 sm:w-auto sm:shrink-0">
        {showAdjustmentActions ? (
          <button
            type="button"
            className={`${formSurface.primaryButtonSm} w-full sm:w-auto`}
            aria-expanded={tool === "edit"}
            onClick={() => toggle("edit")}
          >
            {tool === "edit" ? "Fechar correção" : "Corrigir ação"}
          </button>
        ) : heldForSupervision ? null : role === "respondent" && !cancelled ? (
          <button
            type="button"
            className={`${formSurface.primaryButtonSm} w-full sm:w-auto`}
            aria-expanded={tool === "progress"}
            onClick={() => toggle("progress")}
          >
            {tool === "progress" ? "Fechar andamento" : "Atualizar andamento"}
          </button>
        ) : null}
        {menuItems.length > 0 ? (
          <ActionPlanRowOptionsMenu
            actionLabel={action.actionText}
            triggerLabel="Gerenciar ação"
            disabled={deleting}
            items={menuItems}
          />
        ) : null}
      </div>

      {tool ? (
        <div className="w-full min-w-0 shrink-0 basis-full border-t border-slate-100 pt-4">
          {tool === "progress" && role === "respondent" ? (
            <UpdateActionProgressForm
              embedded
              plan={action}
              recommendationId={recommendationId}
              onCancel={() => setTool(null)}
              onEvidenceChanged={refresh}
              onSaved={async () => {
                setTool(null);
                await refresh();
              }}
            />
          ) : null}
          {tool === "edit" && role === "respondent" && showAdjustmentActions ? (
            <CorrectActionForm
              plan={action}
              recommendationId={recommendationId}
              actionLabel={actionLabel}
              guidance={correctionGuidance ?? { state: "ready", notes: [] }}
              responsibleMembers={responsible.members}
              responsibleMembersLoading={responsible.loading}
              responsibleMembersError={responsible.error}
              onRetryResponsibleMembers={() => void responsible.reload()}
              onCancel={() => setTool(null)}
              onEvidenceChanged={refresh}
              onSaved={async () => {
                setTool(null);
                await refresh();
              }}
            />
          ) : null}
          {tool === "edit" && role === "respondent" && !showAdjustmentActions ? (
            <EditActionDetailsForm
              plan={action}
              recommendationId={recommendationId}
              responsibleMembers={responsible.members}
              responsibleMembersLoading={responsible.loading}
              responsibleMembersError={responsible.error}
              onRetryResponsibleMembers={() => void responsible.reload()}
              onCancel={() => setTool(null)}
              onSaved={async () => {
                setTool(null);
                await refresh();
              }}
            />
          ) : null}
          {tool === "start" || tool === "deadline" ? (
            <RequestDeadlineChangeForm
              plan={action}
              recommendationId={recommendationId}
              target={tool === "start" ? "start_date" : "due_date"}
              onCancel={() => setTool(null)}
              onSaved={async () => {
                setTool(null);
                await refresh();
              }}
            />
          ) : null}
          {tool === "evidence" && role === "respondent" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className={recommendationCardType.title}>Comprovantes</h3>
                <button type="button" className={formSurface.secondaryButtonSm} onClick={() => setTool(null)}>
                  Fechar
                </button>
              </div>
              <ActionPlanEvidenceManager embedded plan={action} onChanged={refresh} />
            </div>
          ) : null}
        </div>
      ) : null}

      <CancelActionDialog
        open={cancelOpen}
        plan={action}
        recommendationId={recommendationId}
        onClose={() => setCancelOpen(false)}
        onCancelled={async () => {
          setCancelOpen(false);
          setTool(null);
          await refresh();
        }}
      />
    </>
  );
}
