"use client";

import { useMemo, useState } from "react";
import {
  actionNumberInSection,
  SECTION_PLAN_EMPTY,
} from "@/features/improvement-management/action-plans/section-action-plan-copy";
import type { SectionActionPlanGroup } from "@/features/improvement-management/action-plans/section-action-plan-model";
import { ActionPlanMonitoringDashboard } from "@/features/improvement-management/action-plans/components/monitoring/action-plan-monitoring-dashboard";
import {
  MonitoringScopeSwitch,
  type MonitoringScope,
} from "@/features/improvement-management/action-plans/components/monitoring/monitoring-scope-switch";
import { SectionActionMonitoring } from "@/features/improvement-management/action-plans/components/section/section-action-monitoring";
import { SectionMonitoringSectors } from "@/features/improvement-management/action-plans/components/section/section-monitoring-sectors";
import { SectionWorkspaceActions } from "@/features/improvement-management/action-plans/components/section/section-workspace-actions";
import { SectionMonitoringContext } from "@/features/improvement-management/action-plans/components/section/section-workspace-overview";
import { EmptyState } from "@/shared/ui/components/empty-state";

type Props = {
  section: SectionActionPlanGroup;
  parentReturnTo?: string | null;
};

export function AdminSectionMonitoring({ section, parentReturnTo }: Props) {
  const [scope, setScope] = useState<MonitoringScope>("general");
  const items = useMemo(
    () =>
      section.recommendations.flatMap((recommendation, recommendationIndex) =>
        recommendation.actions.map((action, actionIndex) => ({
          action,
          label: `A${actionNumberInSection(section, recommendationIndex, actionIndex)}`,
        })),
      ),
    [section],
  );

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
      <MonitoringScopeSwitch value={scope} onChange={setScope} />
      {scope === "general" ? (
        <>
          <SectionMonitoringContext section={section} />
          <ActionPlanMonitoringDashboard
            items={items}
            axisName={section.axisName}
            showHeading={false}
            description="Situação das ações desta seção e o percentual de cada uma."
          />
          <SectionMonitoringSectors section={section} />
          <SectionWorkspaceActions
            role="admin"
            section={section}
            parentReturnTo={parentReturnTo}
          />
        </>
      ) : (
        <SectionActionMonitoring role="admin" section={section} />
      )}
    </div>
  );
}
