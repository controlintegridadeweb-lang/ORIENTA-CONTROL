"use client";

import { useMemo, useState } from "react";
import { actionNumberInSection } from "@/features/improvement-management/action-plans/section-action-plan-copy";
import type { SectionActionPlanGroup } from "@/features/improvement-management/action-plans/section-action-plan-model";
import { ActionPlanMonitoringDashboard } from "@/features/improvement-management/action-plans/components/monitoring/action-plan-monitoring-dashboard";
import {
  MonitoringScopeSwitch,
  type MonitoringScope,
} from "@/features/improvement-management/action-plans/components/monitoring/monitoring-scope-switch";
import { SectionActionMonitoring } from "@/features/improvement-management/action-plans/components/section/section-action-monitoring";

type Props = {
  section: SectionActionPlanGroup;
};

export function AdminSectionMonitoring({ section }: Props) {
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

  return (
    <div className="space-y-8">
      <MonitoringScopeSwitch value={scope} onChange={setScope} />
      {scope === "general" ? (
        <ActionPlanMonitoringDashboard
          items={items}
          axisName={section.axisName}
          showHeading={false}
          description="Situação das ações desta seção e o percentual de cada uma."
        />
      ) : (
        <SectionActionMonitoring role="admin" section={section} />
      )}
    </div>
  );
}
