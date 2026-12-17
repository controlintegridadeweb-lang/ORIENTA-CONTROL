import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(process.cwd(), "supabase/migrations/20261217100000_admin_situation_filter_split.sql"),
  "utf8",
).replace(/\s+/g, " ");

describe("separação da situação entre recomendações e plano", () => {
  it("recorta os indicadores da recomendação em gerada, exceção e dispensa", () => {
    expect(migration).toContain("p_card_filter = 'without_plan'");
    expect(migration).toContain("p_card_filter = 'exception_requested'");
    expect(migration).toContain("p_card_filter = 'dismissed'");
    expect(migration).toContain("'exceptionRequested', summary.exception_requested");
    expect(migration).toContain("'dismissed', summary.dismissed");
    expect(migration).not.toContain("p_card_filter = 'executing'");
  });

  it("filtra o plano por ajuste, aceite e execução aceita", () => {
    expect(migration).toContain("p_view = 'adjustment_requested'");
    expect(migration).toContain("s.recommendation_status = 'adjustment_requested'");
    expect(migration).toContain("p_view = 'awaiting_approval'");
    expect(migration).toContain("s.recommendation_status = 'awaiting_approval'");
    expect(migration).toContain("p_view = 'execution_accepted'");
    expect(migration).toContain("s.recommendation_status = 'completed'");
    expect(migration).toContain("s.plan_view = p_view");
  });
});
