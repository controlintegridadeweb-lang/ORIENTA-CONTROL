import type { SupabaseClient } from "@supabase/supabase-js";
import { chunkValues } from "@/infrastructure/supabase/pagination";
import type { ActionPlanAction } from "@/features/improvement-management/action-plans/domain-model";

type PlanCarrier = {
  plans?: Array<Pick<ActionPlanAction, "id"> & { pendingDeadlineChangeRequest?: boolean }>;
};

type WithDeadlineFlag<T extends PlanCarrier> = Omit<T, "plans"> & {
  plans: Array<NonNullable<T["plans"]>[number] & { pendingDeadlineChangeRequest: boolean }>;
};

/**
 * Ações com solicitação de alteração de prazo ainda sem decisão.
 * Alteração de início fica de fora: o selo é só do prazo final.
 */
export async function loadPendingDeadlineChangePlanIds(
  client: SupabaseClient,
  planIds: readonly string[],
): Promise<Set<string>> {
  const ids = [...new Set(planIds.filter(Boolean))];
  const pending = new Set<string>();
  if (ids.length === 0) return pending;

  for (const chunk of chunkValues(ids)) {
    const { data, error } = await client
      .from("action_plan_deadline_change_requests")
      .select("action_plan_id")
      .eq("status", "pending")
      .eq("change_target", "due_date")
      .in("action_plan_id", chunk);
    if (error) {
      throw new Error(
        `Falha ao consultar solicitações de alteração de prazo: ${error.message}`,
      );
    }
    for (const row of data ?? []) {
      pending.add(String(row.action_plan_id));
    }
  }

  return pending;
}

/** Todas as ações com pedido de prazo final ainda sem decisão. */
export async function loadAllPendingDueDatePlanIds(
  client: SupabaseClient,
): Promise<Set<string>> {
  const pending = new Set<string>();
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await client
      .from("action_plan_deadline_change_requests")
      .select("action_plan_id")
      .eq("status", "pending")
      .eq("change_target", "due_date")
      .range(from, from + pageSize - 1);
    if (error) {
      throw new Error(
        `Falha ao consultar solicitações de alteração de prazo: ${error.message}`,
      );
    }
    const rows = data ?? [];
    for (const row of rows) pending.add(String(row.action_plan_id));
    if (rows.length < pageSize) break;
  }
  return pending;
}

export async function applyPendingDeadlineChangeFlags<T extends PlanCarrier>(
  client: SupabaseClient,
  items: T[],
): Promise<Array<WithDeadlineFlag<T>>> {
  const planIds = items.flatMap((item) => (item.plans ?? []).map((plan) => plan.id));
  if (planIds.length === 0) return items as Array<WithDeadlineFlag<T>>;
  const pending = await loadPendingDeadlineChangePlanIds(client, planIds);
  return items.map((item) => ({
    ...item,
    plans: (item.plans ?? []).map((plan) => ({
      ...plan,
      pendingDeadlineChangeRequest: pending.has(plan.id),
    })),
  }));
}
