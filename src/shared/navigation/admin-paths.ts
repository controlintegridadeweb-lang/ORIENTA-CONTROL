import { parseUuidParam } from "@/shared/validation/uuid";
import { withAdminReturnPath } from "./admin-navigation-context";
import type { SectionActionWorkspaceTab } from "./section-action-workspace";

export type AdminPlanoAcaoDetailSection = "visao-geral" | "acoes" | "monitoramento";

const ADMIN_BASE_PATH = "/admin";

/**
 * Endereço antigo do workspace por recomendação.
 * As páginas só redirecionam: a consulta vai para o documento e a execução, para a seção.
 */
export function adminPlanoAcaoDetailHref(
  recommendationId: string,
  section: AdminPlanoAcaoDetailSection = "visao-geral",
): string {
  return `${ADMIN_BASE_PATH}/plano-acao/${recommendationId}/${section}`;
}

export function adminRecomendacoesHref(recommendationId: string): string {
  return `${ADMIN_BASE_PATH}/recomendacoes/${recommendationId}/visao-geral`;
}

/** Documento da recomendação, com o retorno da lista quando ele é seguro. */
export function adminRecommendationDocumentHref(
  recommendationId: string,
  returnTo?: string | null,
): string {
  return withAdminReturnPath(adminRecomendacoesHref(recommendationId), returnTo);
}

export type AdminSectionActionWorkspaceTab = SectionActionWorkspaceTab;

export function adminSectionActionWorkspaceHref(
  sectionId: string,
  cycleId: string,
  tab: AdminSectionActionWorkspaceTab = "visao-geral",
): string {
  const safeSectionId = parseUuidParam(sectionId);
  const safeCycleId = parseUuidParam(cycleId);
  if (!safeSectionId || !safeCycleId) {
    throw new Error("sectionId/cycleId inválidos para o Plano de integridade e compliance da seção.");
  }
  const params = new URLSearchParams({ cycleId: safeCycleId });
  return `${ADMIN_BASE_PATH}/plano-acao/secao/${safeSectionId}/${tab}?${params.toString()}`;
}

/** Entrada canônica do plano da seção — abre no Monitoramento, com o panorama e as ações. */
export function adminSectionPlanEntryHref(
  sectionId: string,
  cycleId: string,
  fallbackPath: string,
): string {
  if (!parseUuidParam(sectionId) || !parseUuidParam(cycleId)) {
    return fallbackPath;
  }
  return adminSectionActionWorkspaceHref(sectionId, cycleId, "monitoramento");
}

/**
 * Plano da seção, com a ação destacada quando o identificador existe.
 * Identificadores inválidos devolvem null para o chamador escolher o documento.
 */
export function adminSectionFocusedPlanHref(
  sectionId: string,
  cycleId: string,
  options?: { returnTo?: string | null; actionId?: string | null; panel?: string | null },
): string | null {
  const entry = adminSectionPlanEntryHref(sectionId, cycleId, "");
  if (!entry) return null;
  const href = withAdminReturnPath(entry, options?.returnTo);
  const actionId = options?.actionId?.trim();
  if (!actionId) return href;
  const url = new URL(href, "http://orienta.local");
  url.searchParams.set("action", actionId);
  if (options?.panel === "evidence" || options?.panel === "progress") {
    url.searchParams.set("panel", options.panel);
  }
  const query = url.searchParams.toString();
  return query ? `${url.pathname}?${query}` : url.pathname;
}
