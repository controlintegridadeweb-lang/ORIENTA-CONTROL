import { redirect } from "next/navigation";
import { ActionPlansQueryService } from "@/features/improvement-management/action-plans/query-service";
import { getCurrentUser } from "@/infrastructure/auth/current-user";
import {
  adminRecommendationDocumentHref,
  adminSectionFocusedPlanHref,
} from "@/shared/navigation/admin-paths";

type LegacyAdminRecommendationPlanDestination = "document" | "section";
type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(searchParams: SearchParams, key: string): string | undefined {
  const value = searchParams[key];
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Links antigos de `/admin/plano-acao/{recomendação}` não abrem mais um workspace próprio.
 * A consulta vai para o documento. Ações e monitoramento vão para o plano da seção.
 */
export async function redirectLegacyAdminRecommendationPlan(
  recommendationId: string,
  destination: LegacyAdminRecommendationPlanDestination,
  searchParams: SearchParams,
): Promise<never> {
  const returnTo = firstParam(searchParams, "returnTo");
  if (destination === "document") {
    redirect(adminRecommendationDocumentHref(recommendationId, returnTo));
  }

  const user = await getCurrentUser();
  if (!user) redirect("/admin/plano-acao");

  let sectionId = "";
  let cycleId = "";
  let fallbackActionId: string | null = null;
  try {
    const item = await new ActionPlansQueryService().getByRecommendation(recommendationId, {
      role: user.role,
      organizationId: user.organizationId,
    });
    sectionId = item?.sectionId ?? "";
    cycleId = item?.cycleId ?? "";
    fallbackActionId = item?.plans[0]?.id ?? null;
  } catch {
    redirect("/admin/plano-acao");
  }

  const href = adminSectionFocusedPlanHref(sectionId, cycleId, {
    returnTo,
    actionId: firstParam(searchParams, "action") || fallbackActionId,
    panel: firstParam(searchParams, "panel"),
  });
  redirect(href ?? adminRecommendationDocumentHref(recommendationId, returnTo));
}
