"use client";

import { useMemo } from "react";
import { SECTION_PLAN_EMPTY } from "@/features/improvement-management/action-plans/section-action-plan-copy";
import type { SectionActionPlanGroup } from "@/features/improvement-management/action-plans/section-action-plan-model";
import { useMonitoredAction } from "@/features/improvement-management/action-plans/components/monitoring/use-monitored-action";
import { SectionActionOperations } from "@/features/improvement-management/action-plans/components/section/section-action-monitoring";
import { SectionWorkspaceActions } from "@/features/improvement-management/action-plans/components/section/section-workspace-actions";
import { SectionMonitoringContext } from "@/features/improvement-management/action-plans/components/section/section-workspace-overview";
import { formSurface } from "@/shared/layout/form-surface";
import { EmptyState } from "@/shared/ui/components/empty-state";

type Props = {
  section: SectionActionPlanGroup;
  parentReturnTo?: string | null;
};

export function AdminSectionMonitoring({ section, parentReturnTo }: Props) {
  const plans = useMemo(
    () => section.recommendations.flatMap((recommendation) => recommendation.actions),
    [section.recommendations],
  );
  const { selectedActionId, selectAction } = useMonitoredAction(plans);

  if (section.actions.length === 0) {
    return (
      <div className="space-y-8">
        <SectionMonitoringContext section={section} />
        {section.recommendations.length > 0 ? (
          <SectionWorkspaceActions
            role="admin"
            section={section}
            parentReturnTo={parentReturnTo}
          />
        ) : (
          <EmptyState
            title={SECTION_PLAN_EMPTY.monitoringTitle}
            description={SECTION_PLAN_EMPTY.monitoringDescription}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <SectionMonitoringContext section={section} />
      <SectionWorkspaceActions
        role="admin"
        section={section}
        parentReturnTo={parentReturnTo}
        pinFocusedAction={false}
        actionFollowUp={(actionId) =>
          actionId === selectedActionId ? (
            <SectionActionOperations
              role="admin"
              section={section}
              selectedActionId={actionId}
            />
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                className={formSurface.secondaryButtonSm}
                onClick={() => selectAction(actionId)}
              >
                Acompanhar esta ação
              </button>
            </div>
          )
        }
      />
    </div>
  );
}
