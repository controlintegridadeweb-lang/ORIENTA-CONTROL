/** Situações da recomendação no filtro administrativo. Execução e supervisão ficam no plano. */
export const ADMIN_RECOMMENDATION_SITUATIONS = [
  "generated",
  "exception_requested",
  "dismissed",
] as const;

export type AdminRecommendationSituation = (typeof ADMIN_RECOMMENDATION_SITUATIONS)[number];

export function isAdminRecommendationSituation(
  value: string | null | undefined,
): value is AdminRecommendationSituation {
  return (
    value === "generated"
    || value === "exception_requested"
    || value === "dismissed"
  );
}
