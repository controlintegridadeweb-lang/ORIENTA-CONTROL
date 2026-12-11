import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  applyPendingDeadlineChangeFlags,
  loadAllPendingDueDatePlanIds,
  loadPendingDeadlineChangePlanIds,
} from "./pending-deadline-change";

function clientReturning(rows: Array<{ action_plan_id: string }>, error: { message: string } | null = null) {
  const filters: Array<[string, string]> = [];
  const queriedIds: string[][] = [];
  const from = vi.fn((table: string) => {
    if (table !== "action_plan_deadline_change_requests") {
      throw new Error(`Tabela inesperada: ${table}`);
    }
    return {
      select() {
        return {
          eq(column: string, value: string) {
            filters.push([column, value]);
            return this;
          },
          in(column: string, ids: string[]) {
            if (column !== "action_plan_id") throw new Error(column);
            queriedIds.push(ids);
            return Promise.resolve({ data: rows, error });
          },
        };
      },
    };
  });
  return { client: { from } as unknown as SupabaseClient, filters, queriedIds };
}

describe("solicitações de alteração de prazo pendentes", () => {
  it("consulta somente solicitações de prazo final ainda sem decisão", async () => {
    const { client, filters, queriedIds } = clientReturning([
      { action_plan_id: "plan-1" },
    ]);

    const pending = await loadPendingDeadlineChangePlanIds(client, ["plan-1", "plan-1", "plan-2"]);

    expect([...pending]).toEqual(["plan-1"]);
    expect(filters).toEqual([
      ["status", "pending"],
      ["change_target", "due_date"],
    ]);
    expect(queriedIds).toEqual([["plan-1", "plan-2"]]);
  });

  it("não consulta o banco quando não há ações", async () => {
    const from = vi.fn();
    const pending = await loadPendingDeadlineChangePlanIds({ from } as unknown as SupabaseClient, []);
    expect(pending.size).toBe(0);
    expect(from).not.toHaveBeenCalled();
  });

  it("propaga a falha da consulta em vez de tratar como ausência de solicitação", async () => {
    const { client } = clientReturning([], { message: "timeout" });
    await expect(loadPendingDeadlineChangePlanIds(client, ["plan-1"])).rejects.toThrow(/timeout/);
  });

  it("marca só a ação com solicitação pendente", async () => {
    const { client } = clientReturning([{ action_plan_id: "plan-2" }]);
    const [item] = await applyPendingDeadlineChangeFlags(client, [
      {
        plans: [
          { id: "plan-1" },
          { id: "plan-2" },
        ],
      },
    ]);

    expect(item?.plans?.map((plan) => plan.pendingDeadlineChangeRequest)).toEqual([false, true]);
  });

  it("lista todas as ações com pedido de prazo final pendente", async () => {
    const filters: Array<[string, string]> = [];
    const from = vi.fn(() => ({
      select() {
        return {
          eq(column: string, value: string) {
            filters.push([column, value]);
            return this;
          },
          range() {
            return Promise.resolve({
              data: [{ action_plan_id: "plan-9" }],
              error: null,
            });
          },
        };
      },
    }));

    const pending = await loadAllPendingDueDatePlanIds({ from } as unknown as SupabaseClient);

    expect([...pending]).toEqual(["plan-9"]);
    expect(filters).toEqual([
      ["status", "pending"],
      ["change_target", "due_date"],
    ]);
  });
});
