/**
 * Indicadores da Visão geral do painel admin.
 *
 * Cada contagem reutiliza a mesma fonte da página de destino do card,
 * para o número do KPI coincidir com a listagem aberta pelo link.
 *
 * Escopo atual: administrador global da plataforma (service role no server).
 * Não há filtro por organização/ciclo/período nestes cards.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServiceRoleClient } from "@/infrastructure/supabase/server";
import { getCachedEvidenceMetricsGlobal } from "@/features/dashboard/evidence-metrics";
import {
  isDbActionPlanStatus,
  planStatusFromDb,
  type DbActionPlanStatus,
} from "@/features/improvement-management";
import type { PlanStatus } from "@/features/improvement-management";

type Client = SupabaseClient;

function getClient(): Client {
  return createSupabaseServiceRoleClient();
}

function requireCount(count: number | null, context: string): number {
  if (count == null) {
    throw new Error(`${context}: contagem ausente na resposta do banco.`);
  }
  return count;
}

/**
 * Organizações cadastradas (mesmo total de `/admin/organizacoes`, sem busca).
 * `list_organizations_page` devolve `total_count` na primeira linha.
 */
export async function countOrganizationsForOverview(
  client: Client = getClient(),
): Promise<number> {
  const { data, error } = await client.rpc("list_organizations_page", {
    p_search: undefined,
    p_limit: 1,
    p_offset: 0,
  });
  if (error) throw error;
  return Number(data?.[0]?.total_count ?? 0);
}

/**
 * Relatórios de monitoramento visíveis no histórico de `/admin/relatorios`.
 * A view `report_history_entries` já guarda só a emissão mais recente de cada
 * relatório anual e de cada bimestre.
 */
export async function countMonitoringReportsForOverview(
  client: Client = getClient(),
): Promise<number> {
  const { count, error } = await client
    .from("report_history_entries")
    .select("id", { count: "exact", head: true });
  if (error) throw error;
  return requireCount(count, "countMonitoringReportsForOverview");
}

/** Formulários cuja versão corrente está `published` (mesmo critério de `/admin/formularios?state=published`). */
export async function countPublishedFormsForOverview(
  client: Client = getClient(),
): Promise<number> {
  const { data, error } = await client.rpc("list_forms_page", {
    p_state: "published",
    p_search: undefined,
    p_limit: 1,
    p_offset: 0,
  });
  if (error) throw error;
  return Number(data?.[0]?.total_count ?? 0);
}

/**
 * Evidências (arquivos/links) com status UI `submitted` = aguardando validação.
 * Unidade: linha em `evidence_operational_view` (mesmo de `/admin/evidencias?status=submitted`).
 */
export async function countEvidencesAwaitingValidationForOverview(): Promise<number> {
  const metrics = await getCachedEvidenceMetricsGlobal();
  return metrics.pendingCount;
}

/**
 * Recomendações do processamento oficial corrente
 * (`current_recommendation_read_model` — mesma base de `/admin/recomendacoes`).
 */
export async function countOfficialRecommendationsForOverview(
  client: Client = getClient(),
): Promise<number> {
  const { count, error } = await client
    .from("current_recommendation_read_model")
    .select("recommendation_id", { count: "exact", head: true });
  if (error) throw error;
  return requireCount(count, "countOfficialRecommendationsForOverview");
}

/**
 * Órgãos com pelo menos uma ação cadastrada (qualquer situação).
 * Alinha com `/admin/plano-acao?layout=organization`: `paginationTotal`
 * é o número de organizações distintas na mesma consulta do monitoramento.
 *
 * `total` dessa RPC conta ações, não órgãos. O card usa só `paginationTotal`.
 */
export async function countOrganizationsWithRegisteredActionsForOverview(
  client: Client = getClient(),
): Promise<number> {
  const { data, error } = await client.rpc(
    "get_admin_action_plan_monitoring_page",
    {
      p_organization_id: null,
      p_form_id: null,
      p_cycle_id: null,
      p_view: null,
      p_search: null,
      p_from: null,
      p_to: null,
      p_card_filter: null,
      p_layout: "organization",
      p_page: 1,
      p_page_size: 1,
    },
  );
  if (error) throw error;
  if (data == null || typeof data !== "object") {
    throw new Error(
      "countOrganizationsWithRegisteredActionsForOverview: resposta inválida do monitoramento de planos.",
    );
  }
  const total = (data as { paginationTotal?: unknown }).paginationTotal;
  if (typeof total !== "number" || !Number.isFinite(total) || total < 0) {
    throw new Error(
      "countOrganizationsWithRegisteredActionsForOverview: total de órgãos ausente ou inválido.",
    );
  }
  return total;
}

/** Converte o mapa bruto da RPC `get_action_plan_status_metrics` para chaves da UI. */
export function mapActionPlanStatusMetrics(
  rows: ReadonlyArray<{ status: string; total: number | string }>,
): Record<PlanStatus, number> {
  const breakdown: Record<PlanStatus, number> = {
    not_started: 0,
    in_progress: 0,
    completed: 0,
    cancelled: 0,
  };
  for (const row of rows) {
    if (!isDbActionPlanStatus(row.status)) continue;
    const ui = planStatusFromDb(row.status as DbActionPlanStatus);
    breakdown[ui] = Number(row.total);
  }
  return breakdown;
}
