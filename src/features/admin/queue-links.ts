/** Links das filas operacionais administrativas com escopo opcional. */
import { adminRecomendacoesHref } from "@/shared/navigation/admin-paths";

export type AdminQueueSegment =
  | "evidencias"
  | "recomendacoes"
  | "plano-acao"
  | "formularios"
  | "maturidade";

export function adminQueueSegmentHref(
  segment: AdminQueueSegment,
  opts: { globalView: boolean; organizationId: string },
  params: Record<string, string>,
): string {
  const search = new URLSearchParams();
  if (!opts.globalView && opts.organizationId) {
    search.set("organizationId", opts.organizationId);
  }
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const path = `/admin/${segment}`;
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

/** Recomendação ainda sem plano abre o documento, não um workspace de execução. */
export function adminPlanPendencyHref(recommendationId: string): string {
  return adminRecomendacoesHref(recommendationId);
}
