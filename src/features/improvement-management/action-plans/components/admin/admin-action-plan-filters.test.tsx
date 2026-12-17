// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { adminActionPlanMonitoringQuerySchema } from "@/features/improvement-management/monitoring/schemas";
import {
  AdminActionPlanFilters,
  initialAdminPlanFilters,
} from "./admin-action-plan-filters";

afterEach(() => {
  cleanup();
});

describe("filtro de situação do plano administrativo", () => {
  it("oferece solicitação de alteração de prazo na situação", () => {
    render(
      <AdminActionPlanFilters
        value={initialAdminPlanFilters}
        organizations={[]}
        forms={[]}
        onChange={() => undefined}
      />,
    );

    const situation = screen.getByRole("combobox", { name: "Situação" });
    expect(situation.textContent).toContain("Solicitação de alteração de prazo");
    expect(situation.textContent).toContain("Solicitação de ajuste");
    expect(situation.textContent).toContain("Aguardando aceite");
    expect(situation.textContent).toContain("Execução aceita");
    expect(situation.textContent).toContain("Concluída");
  });

  it("aceita a situação de solicitação de alteração de prazo na consulta", () => {
    const parsed = adminActionPlanMonitoringQuerySchema.parse({
      view: "deadline_change",
    });
    expect(parsed.view).toBe("deadline_change");
  });

  it("aceita ajuste, aceite e execução aceita na consulta", () => {
    expect(adminActionPlanMonitoringQuerySchema.parse({ view: "adjustment_requested" }).view)
      .toBe("adjustment_requested");
    expect(adminActionPlanMonitoringQuerySchema.parse({ view: "awaiting_approval" }).view)
      .toBe("awaiting_approval");
    expect(adminActionPlanMonitoringQuerySchema.parse({ view: "execution_accepted" }).view)
      .toBe("execution_accepted");
  });
});
