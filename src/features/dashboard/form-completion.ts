/**
 * Órgãos que já realizaram um formulário.
 *
 * "Realizar" aqui é ter um ciclo com o formulário completo, submetido ou em
 * complementação. Órgão entra uma vez, mesmo com vários ciclos.
 * A fonte é `form_answer_cycle_read_model`, a mesma da aba Respostas.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/infrastructure/supabase/database.types";

type Client = SupabaseClient<Database>;

export const COMPLETED_FORM_RESPONDENT_STATUSES = [
  "completa",
  "submetida",
  "em_complementacao",
] as const;

export type DashboardFilterChoice = {
  id: string;
  label: string;
};

export type FormCompletionScope = {
  formId?: string | null;
  organizationId?: string | null;
};

const FORM_PAGE_SIZE = 100;
const ORGANIZATION_PAGE_SIZE = 200;
const MAX_PAGES = 50;

function requireCount(count: number | null, context: string): number {
  if (count == null) {
    throw new Error(`${context}: contagem ausente na resposta do banco.`);
  }
  return count;
}

function selectedId(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

async function collectRpcPages<T extends { total_count: number | string }>(
  pageSize: number,
  load: (offset: number, limit: number) => Promise<T[]>,
): Promise<T[]> {
  const collected: T[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const offset = page * pageSize;
    const rows = await load(offset, pageSize);
    collected.push(...rows);
    const total = Number(rows[0]?.total_count ?? collected.length);
    if (!Number.isFinite(total)) {
      throw new Error("Listagem do dashboard sem total válido.");
    }
    if (rows.length < pageSize || collected.length >= total) return collected;
  }
  throw new Error("Listagem do dashboard excedeu o limite de páginas.");
}

function labelForms(
  rows: Array<{ id: string; name: string; version: number }>,
): DashboardFilterChoice[] {
  const nameCount = new Map<string, number>();
  for (const row of rows) {
    nameCount.set(row.name, (nameCount.get(row.name) ?? 0) + 1);
  }
  return [...rows]
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR") || a.version - b.version)
    .map((row) => ({
      id: row.id,
      label:
        (nameCount.get(row.name) ?? 0) > 1
          ? `${row.name} (versão ${row.version})`
          : row.name,
    }));
}

export async function listDashboardFormChoices(
  client: Client,
  pageSize = FORM_PAGE_SIZE,
): Promise<DashboardFilterChoice[]> {
  const rows = await collectRpcPages(pageSize, async (offset, limit) => {
    const { data, error } = await client.rpc("list_forms_page", {
      p_state: undefined,
      p_search: undefined,
      p_limit: limit,
      p_offset: offset,
    });
    if (error) throw error;
    return data ?? [];
  });
  return labelForms(rows);
}

export async function listDashboardOrganizationChoices(
  client: Client,
  pageSize = ORGANIZATION_PAGE_SIZE,
): Promise<DashboardFilterChoice[]> {
  const rows = await collectRpcPages(pageSize, async (offset, limit) => {
    const { data, error } = await client.rpc("list_organizations_page", {
      p_search: undefined,
      p_limit: limit,
      p_offset: offset,
    });
    if (error) throw error;
    return data ?? [];
  });
  return rows
    .map((row) => ({ id: row.id, label: row.name }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

async function countSelectedOrganization(
  client: Client,
  formId: string | null,
  organizationId: string,
): Promise<number> {
  let query = client
    .from("form_answer_cycle_read_model")
    .select("organization_id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .in("respondent_status", [...COMPLETED_FORM_RESPONDENT_STATUSES]);
  if (formId) query = query.eq("form_id", formId);
  const { count, error } = await query;
  if (error) throw error;
  const cycles = requireCount(count, "countOrganizationsThatCompletedForm");
  return cycles > 0 ? 1 : 0;
}

async function countDistinctOrganizations(
  client: Client,
  formId: string | null,
  pageSize: number,
): Promise<number> {
  const ids = new Set<string>();
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const offset = page * pageSize;
    let query = client
      .from("form_answer_cycle_read_model")
      .select("organization_id, cycle_id")
      .in("respondent_status", [...COMPLETED_FORM_RESPONDENT_STATUSES])
      .order("organization_id", { ascending: true })
      .order("cycle_id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (formId) query = query.eq("form_id", formId);
    const { data, error } = await query;
    if (error) throw error;
    const rows = data ?? [];
    for (const row of rows) {
      if (row.organization_id) ids.add(row.organization_id);
    }
    if (rows.length < pageSize) return ids.size;
  }
  throw new Error(
    "countOrganizationsThatCompletedForm: a leitura de órgãos não terminou dentro do limite.",
  );
}

export async function countOrganizationsThatCompletedForm(
  client: Client,
  scope: FormCompletionScope = {},
  pageSize = 1000,
): Promise<number> {
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new Error("countOrganizationsThatCompletedForm: página inválida.");
  }
  const formId = selectedId(scope.formId);
  const organizationId = selectedId(scope.organizationId);
  if (organizationId) {
    return countSelectedOrganization(client, formId, organizationId);
  }
  return countDistinctOrganizations(client, formId, pageSize);
}

export function formCompletionSummary(input: {
  count: number;
  formLabel: string | null;
  organizationLabel: string | null;
}): string {
  const { count, formLabel, organizationLabel } = input;
  if (organizationLabel && formLabel) {
    return count > 0
      ? "Este órgão concluiu o formulário selecionado."
      : "Este órgão ainda não concluiu o formulário selecionado.";
  }
  if (organizationLabel) {
    return count > 0
      ? "Este órgão concluiu ao menos um formulário."
      : "Este órgão ainda não concluiu um formulário.";
  }
  if (count === 0) {
    return formLabel
      ? "Nenhum órgão concluiu este formulário."
      : "Nenhum órgão concluiu um formulário.";
  }
  return formLabel
    ? "Com este formulário completo, submetido ou em complementação."
    : "Com ao menos um formulário completo, submetido ou em complementação.";
}
