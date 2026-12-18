import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(
    process.cwd(),
    "supabase/migrations/20261218150000_attended_adjustment_drops_unrecorded_progress.sql",
  ),
  "utf8",
);

describe("ajuste atendido sem gravação nova", () => {
  it("tira a ação de concluída antes de encerrar o pedido", () => {
    const decision = migration.slice(
      migration.indexOf("create or replace function public.decide_action_plan_supervision_request"),
      migration.indexOf("comment on function public.decide_action_plan_supervision_request"),
    );
    const clearAt = decision.indexOf("progress.created_at > v_note.created_at");
    const closeAt = decision.indexOf("set lifecycle_status = p_decision");

    expect(clearAt).toBeGreaterThan(0);
    expect(closeAt).toBeGreaterThan(clearAt);
    expect(decision).toContain("progress_percentage = 0");
    expect(decision).toContain("status = 'todo'::public.action_plan_status");
    expect(decision).toContain("completed_at = null");
    expect(decision).toContain(
      "O percentual anterior deixa de valer porque o ajuste foi atendido sem nova gravação.",
    );
    expect(decision).toContain("p_decision = 'cancelled'::public.supervision_note_lifecycle_status");
    expect(decision).toContain("'adjustment_request'");
  });

  it("só trata como gravação nova o percentual que mudou", () => {
    const later = readFileSync(
      join(
        process.cwd(),
        "supabase/migrations/20261218170000_attended_adjustment_ignores_unchanged_progress.sql",
      ),
      "utf8",
    );
    const decision = later.slice(
      later.indexOf("create or replace function public.decide_action_plan_supervision_request"),
      later.indexOf("comment on function public.decide_action_plan_supervision_request"),
    );
    const changedAt = decision.indexOf(
      "progress.new_percentage is distinct from progress.previous_percentage",
    );
    const closeAt = decision.indexOf("set lifecycle_status = p_decision");

    expect(changedAt).toBeGreaterThan(0);
    expect(closeAt).toBeGreaterThan(changedAt);
    expect(later).toContain(
      "progress.new_percentage is distinct from progress.previous_percentage",
    );
  });

  it("corrige o histórico já encerrado sem disparar aviso de atualização da organização", () => {
    const repair = migration.slice(
      migration.indexOf("alter table public.action_plans disable trigger"),
    );

    expect(repair).toContain(
      "disable trigger action_plans_guard_progress_monotonic",
    );
    expect(repair).toContain("disable trigger action_plans_notify_admin");
    expect(repair).toContain("note.lifecycle_status = 'resolved'::public.supervision_note_lifecycle_status");
    expect(repair).toContain("progress.created_at > note.created_at");
    expect(repair).toContain("enable trigger action_plans_guard_progress_monotonic");
    expect(repair).toContain("enable trigger action_plans_notify_admin");
  });
});
