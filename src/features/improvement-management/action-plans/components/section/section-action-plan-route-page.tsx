import { redirect } from "next/navigation";
import { SectionActionPlanWorkspace, type SectionActionPlanWorkspaceRole, type SectionActionPlanWorkspaceTab } from "./section-action-plan-workspace";
import { parseUuidParam } from "@/shared/validation/uuid";
import { respondentReturnPathOrFallback } from "@/shared/navigation/respondent-navigation-context";
import { adminReturnPathOrFallback } from "@/shared/navigation/admin-navigation-context";
import { RESPONDENT_ACTION_PLAN_LIST_PATH } from "@/shared/navigation/respondent-portfolio-paths";

export type SectionActionPlanRouteProps = {
  params: Promise<{ sectionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

/** A Visão geral e as Ações do administrador passaram para o Monitoramento da seção. */
export function redirectAdminSectionToMonitoring(
  rawSectionId: string,
  searchParams: Record<string, string | string[] | undefined>,
): never {
  const sectionId = parseUuidParam(rawSectionId);
  const cycleId = parseUuidParam(first(searchParams.cycleId));
  if (!sectionId || !cycleId) redirect("/admin/plano-acao");
  const query = new URLSearchParams({ cycleId });
  const returnTo = adminReturnPathOrFallback(first(searchParams.returnTo), "");
  if (returnTo) query.set("returnTo", returnTo);
  const action = first(searchParams.action);
  const panel = first(searchParams.panel);
  if (action) query.set("action", action);
  if (panel) query.set("panel", panel);
  redirect(`/admin/plano-acao/secao/${sectionId}/monitoramento?${query.toString()}`);
}

export async function SectionActionPlanRoutePage({
  role,
  activeTab,
  params,
  searchParams,
}: SectionActionPlanRouteProps & {
  role: SectionActionPlanWorkspaceRole;
  activeTab: SectionActionPlanWorkspaceTab;
}) {
  const [{ sectionId: rawSectionId }, sp] = await Promise.all([params, searchParams]);
  const sectionId = parseUuidParam(rawSectionId);
  const cycleId = parseUuidParam(first(sp.cycleId));
  const listFallback = role === "admin"
    ? "/admin/plano-acao"
    : RESPONDENT_ACTION_PLAN_LIST_PATH;
  if (!sectionId || !cycleId) redirect(listFallback);

  const rawReturnTo = first(sp.returnTo);
  const returnTo = role === "admin"
    ? adminReturnPathOrFallback(rawReturnTo, listFallback)
    : respondentReturnPathOrFallback(rawReturnTo, listFallback);

  return (
    <SectionActionPlanWorkspace
      role={role}
      sectionId={sectionId}
      cycleId={cycleId}
      activeTab={activeTab}
      returnTo={returnTo}
    />
  );
}
