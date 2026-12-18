import { redirect } from "next/navigation";
import { redirectLegacyAdminRecommendationPlan } from "@/features/improvement-management/action-plans/admin-recommendation-plan-redirect";
import { parseUuidParam } from "@/shared/validation/uuid";

type Props = {
  params: Promise<{ recommendationId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminPlanoAcaoMonitoramentoPage({ params, searchParams }: Props) {
  const { recommendationId: rawId } = await params;
  const recommendationId = parseUuidParam(rawId);
  if (!recommendationId) redirect("/admin/plano-acao");
  await redirectLegacyAdminRecommendationPlan(recommendationId, "section", await searchParams);
}
