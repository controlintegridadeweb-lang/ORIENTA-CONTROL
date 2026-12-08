import { createSupabaseServiceRoleClient } from "@/infrastructure/supabase/server";
import {
  countEvidencesAwaitingValidationForOverview,
  countMonitoringReportsForOverview,
  countOfficialRecommendationsForOverview,
  countOrganizationsForOverview,
  countOrganizationsWithRegisteredActionsForOverview,
  countPublishedFormsForOverview,
  mapActionPlanStatusMetrics,
} from "@/features/dashboard/admin-overview-kpis";
import {
  getCachedEvidenceMetricsForOrganization,
  getCachedEvidenceMetricsGlobal,
} from "@/features/dashboard/evidence-metrics";
import {
  getAvailableFamiYearsForCycle,
  resolveLatestFamiContextForOrganization,
} from "@/features/fami/server";
import { adminPlanPendencyHref } from "@/features/admin";
import { listOrganizationFilterOptions } from "@/features/admin/server";
import {
  buildDashboardMaturityIndex,
  buildOrganizationMaturityComparison,
  mapOfficialAxisFamiRows,
  mapOfficialGlobalFamiRows,
  type DashboardMaturityIndex,
  type OrganizationMaturityComparison,
} from "@/features/dashboard/maturity-by-organization";
import { loadOpenRecommendationsWithoutPlan } from "@/features/improvement-management/server";
import type { EvidenceStatusBreakdown } from "@/features/dashboard/types";
import type { PlanStatus } from "@/features/improvement-management";
import {
  countOrganizationsThatCompletedForm,
  listDashboardFormChoices,
  listDashboardOrganizationChoices,
  type DashboardFilterChoice,
} from "@/features/dashboard/form-completion";

const PENDENCY_AWAITING_ACTION_TITLE = "Aguardando ação da organização";

function recommendationPendencyDescription(text: string): string {
  const line = text.split(/\n+/)[0]?.trim() ?? "";
  if (!line) {
    return "A organização ainda não cadastrou ações para esta recomendação.";
  }
  return line.length > 160 ? `${line.slice(0, 157)}…` : line;
}
export type RecentActivity = {
  id: string;
  eventType: string;
  tableName: string | null;
  createdAt: string;
  actorEmail: string | null;
};

export type PendencyItem = {
  id: string;
  title: string;
  description: string;
  href?: string;
};

type Client = ReturnType<typeof createSupabaseServiceRoleClient>;

function getClient(): Client {
  return createSupabaseServiceRoleClient();
}

/**
 * Formulários ativos na Visão geral = formulários com versão corrente publicada.
 * Fonte alinhada a `/admin/formularios?state=published`.
 */
export async function countActiveForms(): Promise<number> {
  return countPublishedFormsForOverview(getClient());
}

export type DashboardFormCompletionSnapshot = {
  forms: DashboardFilterChoice[];
  organizations: DashboardFilterChoice[];
  organizationCount: number;
};

/** Recorte inicial do card: todos os formulários e todos os órgãos. */
export async function loadDashboardFormCompletion(): Promise<DashboardFormCompletionSnapshot> {
  const client = getClient();
  const [forms, organizations, organizationCount] = await Promise.all([
    listDashboardFormChoices(client),
    listDashboardOrganizationChoices(client),
    countOrganizationsThatCompletedForm(client, {}),
  ]);
  return { forms, organizations, organizationCount };
}

/** Total de órgãos cadastrados (`/admin/organizacoes`, sem filtro de busca). */
export async function countOrganizationsGlobal(): Promise<number> {
  return countOrganizationsForOverview(getClient());
}

/** Total de perfis com acesso à plataforma (dashboard admin / sistema). */
export async function countProfiles(): Promise<number> {
  const { count, error } = await getClient()
    .from("profiles")
    .select("user_id", { count: "exact", head: true });
  if (error) throw error;
  if (count == null) {
    throw new Error("countProfiles: contagem ausente na resposta do banco.");
  }
  return count;
}

/** Relatórios de monitoramento do catálogo visível em `/admin/relatorios`. */
export async function countMonitoringReportsGenerated(): Promise<number> {
  return countMonitoringReportsForOverview(getClient());
}

export async function countPendingEvidencesGlobal(): Promise<number> {
  return countEvidencesAwaitingValidationForOverview();
}

/** Recomendações oficiais do read model (não a tabela bruta `recommendations`). */
export async function countRecommendationsGlobal(): Promise<number> {
  return countOfficialRecommendationsForOverview(getClient());
}

/** Órgãos com ao menos uma ação cadastrada (`/admin/plano-acao?layout=organization`). */
export async function countOrganizationsWithRegisteredActionsGlobal(): Promise<number> {
  return countOrganizationsWithRegisteredActionsForOverview(getClient());
}

export async function countActionPlansByStatusGlobal(): Promise<
  Record<PlanStatus, number>
> {
  const client = getClient();
  const { data, error } = await client.rpc("get_action_plan_status_metrics", {});
  if (error) throw error;
  return mapActionPlanStatusMetrics(data ?? []);
}

export async function evidenceStatusBreakdownGlobal(): Promise<EvidenceStatusBreakdown> {
  const metrics = await getCachedEvidenceMetricsGlobal();
  return metrics.breakdown;
}

export type AdminPendenciesResult = {
  items: PendencyItem[];
  total: number;
};

export async function adminPendenciesGlobal(
  limit = 8,
): Promise<AdminPendenciesResult> {
  const client = getClient();
  const open = await loadOpenRecommendationsWithoutPlan(client, undefined, limit);

  return {
    total: open.total,
    items: open.items.map((r) => ({
      id: r.id,
      title: PENDENCY_AWAITING_ACTION_TITLE,
      description: recommendationPendencyDescription(r.text),
      href: adminPlanPendencyHref(r.id),
    })),
  };
}

/** Anos com processamentos globais (para filtro na UI do dashboard da mesma forma base). */
export async function maturityDashboardAvailableYearsForOrganization(
  organizationId: string,
): Promise<number[]> {
  const baseline =
    await resolveLatestFamiContextForOrganization(organizationId);
  if (!baseline) return [];
  return getAvailableFamiYearsForCycle(baseline.cycleId);
}

const MATURITY_PAGE_SIZE = 1000;
const MATURITY_MAX_PAGES = 50;
const OFFICIAL_GLOBAL_FAMI_SELECT =
  "created_at, percentage, maturity_level, cycle_id, cycle_processing_id, cycle_processings!inner(status, cycles!inner(organization_id, organizations!inner(id, name, acronym)))" as const;
const OFFICIAL_AXIS_FAMI_SELECT =
  "cycle_processing_id, scope_id, percentage, maturity_level" as const;
const ID_CHUNK_SIZE = 80;

export type DashboardOrganizationMaturity = OrganizationMaturityComparison & DashboardMaturityIndex;

/**
 * Resultado FAMI oficial mais recente de cada organização,
 * com o índice geral e o índice por eixo desse conjunto.
 */
export async function listDashboardMaturityByOrganization(
  year: number | null,
): Promise<DashboardOrganizationMaturity> {
  const client = getClient();
  const [organizations, results] = await Promise.all([
    listOrganizationFilterOptions(client),
    loadOfficialGlobalFamiResults(client),
  ]);
  const comparison = buildOrganizationMaturityComparison({ organizations, results, year });
  const axes = await loadNamedAxisResults(client, comparison.processingIds);
  const index = buildDashboardMaturityIndex({
    processingIds: comparison.processingIds,
    scores: comparison.organizations.flatMap((row) =>
      row.percentage != null && row.maturityLevel != null
        ? [{ percentage: row.percentage, maturityLevel: row.maturityLevel }]
        : [],
    ),
    axes,
  });
  return { ...comparison, ...index };
}

function chunkIds(ids: string[], size: number): string[][] {
  const chunks: string[][] = [];
  for (let index = 0; index < ids.length; index += size) {
    chunks.push(ids.slice(index, index + size));
  }
  return chunks;
}

async function loadNamedAxisResults(client: Client, processingIds: string[]) {
  if (processingIds.length === 0) return [];
  const raw: unknown[] = [];
  for (const ids of chunkIds(processingIds, ID_CHUNK_SIZE)) {
    for (let page = 0; page < MATURITY_MAX_PAGES; page += 1) {
      const offset = page * MATURITY_PAGE_SIZE;
      const { data, error } = await client
        .from("fami_results")
        .select(OFFICIAL_AXIS_FAMI_SELECT)
        .eq("scope_type", "axis")
        .in("cycle_processing_id", ids)
        .order("id", { ascending: true })
        .range(offset, offset + MATURITY_PAGE_SIZE - 1);
      if (error) throw error;
      const rows = data ?? [];
      raw.push(...rows);
      if (rows.length < MATURITY_PAGE_SIZE) break;
      if (page === MATURITY_MAX_PAGES - 1) {
        throw new Error(
          "listDashboardMaturityByOrganization: a leitura dos eixos FAMI não terminou dentro do limite.",
        );
      }
    }
  }

  const axes = mapOfficialAxisFamiRows(raw);
  const names = await loadFrozenAxisNames(
    client,
    [...new Set(axes.map((axis) => axis.axisId))],
  );
  return axes.map((axis) => {
    const axisName = names.get(axis.axisId);
    if (!axisName) {
      throw new Error(`O eixo ${axis.axisId} não foi encontrado no histórico do formulário.`);
    }
    return { ...axis, axisName };
  });
}

async function loadFrozenAxisNames(client: Client, axisIds: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  for (const ids of chunkIds(axisIds, ID_CHUNK_SIZE)) {
    for (let page = 0; page < MATURITY_MAX_PAGES; page += 1) {
      const offset = page * MATURITY_PAGE_SIZE;
      const { data, error } = await client
        .from("question_versions")
        .select("axis_id, axis_name")
        .in("axis_id", ids)
        .order("id", { ascending: true })
        .range(offset, offset + MATURITY_PAGE_SIZE - 1);
      if (error) throw error;
      const rows = data ?? [];
      for (const row of rows) {
        const axisName = row.axis_name.trim();
        if (!axisName) {
          throw new Error(`O eixo ${row.axis_id} está sem nome no histórico do formulário.`);
        }
        const current = names.get(row.axis_id);
        if (current != null && current !== axisName) {
          throw new Error(`O eixo ${row.axis_id} possui nomes diferentes no histórico do formulário.`);
        }
        names.set(row.axis_id, axisName);
      }
      if (rows.length < MATURITY_PAGE_SIZE) break;
      if (page === MATURITY_MAX_PAGES - 1) {
        throw new Error(
          "listDashboardMaturityByOrganization: a leitura dos nomes de eixo não terminou dentro do limite.",
        );
      }
    }
  }
  return names;
}

async function loadOfficialGlobalFamiResults(client: Client) {
  const raw: unknown[] = [];
  for (let page = 0; page < MATURITY_MAX_PAGES; page += 1) {
    const offset = page * MATURITY_PAGE_SIZE;
    const { data, error } = await client
      .from("fami_results")
      .select(OFFICIAL_GLOBAL_FAMI_SELECT)
      .eq("scope_type", "global")
      .eq("cycle_processings.status", "completed")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + MATURITY_PAGE_SIZE - 1);
    if (error) throw error;
    const rows = data ?? [];
    raw.push(...rows);
    if (rows.length < MATURITY_PAGE_SIZE) return mapOfficialGlobalFamiRows(raw);
  }
  throw new Error(
    "listDashboardMaturityByOrganization: a leitura dos resultados FAMI não terminou dentro do limite.",
  );
}

export async function evidenceStatusBreakdown(
  organizationId: string,
): Promise<EvidenceStatusBreakdown> {
  const metrics = await getCachedEvidenceMetricsForOrganization(organizationId);
  return metrics.breakdown;
}

export async function recentActivities(limit = 8): Promise<RecentActivity[]> {
  const client = getClient();
  const { data: logs } = await client
    .from("audit_logs")
    .select("id,event_type,entity_type,created_at,actor_user_id")
    .order("created_at", { ascending: false })
    .limit(limit);

  const actorIds = [
    ...new Set(
      (logs ?? [])
        .map((l) => l.actor_user_id as string | null)
        .filter((id): id is string => typeof id === "string"),
    ),
  ];
  const displayByActor = new Map<string, string>();
  if (actorIds.length > 0) {
    const { data: profiles } = await client
      .from("profiles")
      .select("user_id, full_name")
      .in("user_id", actorIds);
    for (const p of profiles ?? []) {
      const userId = p.user_id as string;
      const name = (p.full_name as string | null)?.trim();
      if (name) displayByActor.set(userId, name);
    }
  }

  return (logs ?? []).map((log) => ({
    id: log.id as string,
    eventType: log.event_type as string,
    tableName: (log.entity_type as string | null) ?? null,
    createdAt: log.created_at as string,
    actorEmail: log.actor_user_id
      ? (displayByActor.get(log.actor_user_id as string) ?? null)
      : null,
  }));
}

export type AutomationQueueHealth = {
  pendingJobs: number;
  processingJobs: number;
  failedJobs: number;
  oldestPendingJobAt: string | null;
  pendingNotifications: number;
  processingNotifications: number;
  failedNotifications: number;
  oldestPendingNotificationAt: string | null;
  averageJobDurationMs: number | null;
};

export async function getAutomationQueueHealth(): Promise<AutomationQueueHealth> {
  const { data, error } = await getClient().rpc("get_automation_queue_metrics");
  if (error) throw error;
  const row = data?.[0];
  return {
    pendingJobs: Number(row?.pending_jobs ?? 0),
    processingJobs: Number(row?.processing_jobs ?? 0),
    failedJobs: Number(row?.failed_jobs ?? 0),
    oldestPendingJobAt: row?.oldest_pending_job_at ?? null,
    pendingNotifications: Number(row?.pending_notifications ?? 0),
    processingNotifications: Number(row?.processing_notifications ?? 0),
    failedNotifications: Number(row?.failed_notifications ?? 0),
    oldestPendingNotificationAt: row?.oldest_pending_notification_at ?? null,
    averageJobDurationMs:
      row?.average_job_duration_ms === null || row?.average_job_duration_ms === undefined
        ? null
        : Number(row.average_job_duration_ms),
  };
}
