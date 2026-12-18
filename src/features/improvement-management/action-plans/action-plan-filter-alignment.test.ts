import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(
    process.cwd(),
    "supabase/migrations/20261218160000_action_plan_filter_matches_section_and_action.sql",
  ),
  "utf8",
).replace(/\s+/g, " ");

describe("filtro do plano alinhado à ação e à seção", () => {
  it("trata Em andamento do select como o card, sem o prazo vencido", () => {
    expect(migration).toContain(
      "p_view = 'in_progress' and s.plan_view in ('in_progress', 'not_started')",
    );
    expect(migration).toContain(
      "p_card_filter = 'in_progress' and n.plan_view in ('in_progress', 'not_started')",
    );
  });

  it("tira de Concluída a ação que ainda aguarda aceite", () => {
    expect(migration).toContain(
      "p_view = 'completed' and s.plan_status = 'done' and s.recommendation_status is distinct from 'awaiting_approval'",
    );
    expect(migration).toContain(
      "p_card_filter = 'completed' and n.plan_status = 'done' and n.recommendation_status is distinct from 'awaiting_approval'",
    );
    expect(migration).toContain(
      "where plan_status = 'done' and recommendation_status is distinct from 'awaiting_approval'",
    );
  });

  it("restringe ajuste, aceite e execução aceita à própria ação", () => {
    expect(migration).toContain("p_view = 'adjustment_requested'");
    expect(migration).toContain("s.plan_status is distinct from 'cancelled'");
    expect(migration).toContain("note.note_type = 'adjustment_request'");
    expect(migration).toContain("note.lifecycle_status in ('open', 'acknowledged')");
    expect(migration).toContain(
      "p_view = 'awaiting_approval' and s.recommendation_status = 'awaiting_approval' and s.plan_status = 'done'",
    );
    expect(migration).toContain(
      "p_view = 'execution_accepted' and s.recommendation_status = 'completed' and s.plan_status = 'done'",
    );
    expect(migration).not.toContain("s.recommendation_status = 'adjustment_requested'");
  });

  it("devolve a seção inteira nas visões por seção e por organização", () => {
    expect(migration).toContain("from scoped s");
    expect(migration).toContain(
      "where coalesce(p_layout, 'list') in ('organization', 'section')",
    );
    expect(migration).toContain(
      "where coalesce(p_layout, 'list') not in ('organization', 'section')",
    );
  });
});
