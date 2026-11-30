import {
  actionNumberInSection,
  SECTION_PLAN_EMPTY,
} from "@/features/improvement-management/action-plans/section-action-plan-copy";
import type { SectionActionPlanGroup } from "@/features/improvement-management/action-plans/section-action-plan-model";
import { ActionPlanMonitoringDashboard } from "@/features/improvement-management/action-plans/components/monitoring/action-plan-monitoring-dashboard";
import { SectionActionMonitoring } from "@/features/improvement-management/action-plans/components/section/section-action-monitoring";
import type { SectionActionPlanWorkspaceRole } from "@/features/improvement-management/action-plans/components/section/section-workspace-navigation";
import { EmptyState } from "@/shared/ui/components/empty-state";

type Props = {
  role: SectionActionPlanWorkspaceRole;
  section: SectionActionPlanGroup;
  parentReturnTo?: string | null;
};

export function SectionWorkspaceMonitoring({ role, section }: Props) {
  return (
    <div className="space-y-8">
      {role === "admin" ? (
        <ActionPlanMonitoringDashboard
          items={section.recommendations.flatMap((recommendation, recommendationIndex) =>
            recommendation.actions.map((action, actionIndex) => ({
              action,
              label: `A${actionNumberInSection(section, recommendationIndex, actionIndex)}`,
            })),
          )}
          description="Leitura gráfica da seção: situação, execução média e progresso de cada ação."
        />
      ) : null}

      {section.actions.length === 0 ? (
        <EmptyState
          title={SECTION_PLAN_EMPTY.monitoringTitle}
          description={SECTION_PLAN_EMPTY.monitoringDescription}
        />
      ) : (
        <SectionActionMonitoring role={role} section={section} />
      )}
    </div>
  );
}
