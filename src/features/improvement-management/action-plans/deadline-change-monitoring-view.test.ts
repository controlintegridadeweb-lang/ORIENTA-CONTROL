import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(
    process.cwd(),
    "supabase/migrations/20261211121000_action_plan_monitoring_deadline_change_view.sql",
  ),
  "utf8",
).replace(/\s+/g, " ");

describe("situação de solicitação de alteração de prazo no monitoramento", () => {
  it("filtra ações com pedido de prazo final ainda pendente", () => {
    expect(migration).toContain("p_view = 'deadline_change'");
    expect(migration).toContain("action_plan_deadline_change_requests");
    expect(migration).toContain("request.status = 'pending'");
    expect(migration).toContain("request.change_target = 'due_date'");
    expect(migration).toContain("coalesce(p_view, '') <> 'deadline_change'");
    expect(migration).toContain("s.plan_view = p_view");
  });
});
