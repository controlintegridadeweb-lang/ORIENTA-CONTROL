import { SECTION_PLAN_EMPTY } from "@/features/improvement-management/action-plans/section-action-plan-copy";
import type { SectionActionPlanGroup } from "@/features/improvement-management/action-plans/section-action-plan-model";
import { AdminSectionMonitoring } from "@/features/improvement-management/action-plans/components/section/admin-section-monitoring";
import { SectionActionMonitoring } from "@/features/improvement-management/action-plans/components/section/section-action-monitoring";
import type { SectionActionPlanWorkspaceRole } from "@/features/improvement-management/action-plans/components/section/section-workspace-navigation";
import { EmptyState } from "@/shared/ui/components/empty-state";

type Props = {
  role: SectionActionPlanWorkspaceRole;
  section: SectionActionPlanGroup;
  parentReturnTo?: string | null;
};

export function SectionWorkspaceMonitoring({ role, section, parentReturnTo }: Props) {
  if (role === "admin") {
    return <AdminSectionMonitoring section={section} parentReturnTo={parentReturnTo} />;
  }

  if (section.actions.length === 0) {
    return (
      <EmptyState
        title={SECTION_PLAN_EMPTY.monitoringTitle}
        description={SECTION_PLAN_EMPTY.monitoringDescription}
      />
    );
  }

  return <SectionActionMonitoring role={role} section={section} />;
}
