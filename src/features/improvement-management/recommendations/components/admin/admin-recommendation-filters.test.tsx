// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { adminRecommendationMonitoringQuerySchema } from "@/features/improvement-management/monitoring/schemas";
import {
  AdminRecommendationFilters,
  initialAdminFilters,
} from "./admin-recommendation-filters";

afterEach(() => {
  cleanup();
});

describe("filtro de situação das recomendações administrativas", () => {
  it("oferece só as situações da recomendação", () => {
    render(
      <AdminRecommendationFilters
        value={initialAdminFilters}
        organizations={[]}
        forms={[]}
        axes={[]}
        onChange={() => undefined}
      />,
    );

    const situation = screen.getByRole("combobox", { name: "Situação" });
    expect(situation.textContent).toContain("Todos");
    expect(situation.textContent).toContain("Gerada");
    expect(situation.textContent).toContain("Exceção em análise");
    expect(situation.textContent).toContain("Dispensada");
    expect(situation.textContent).not.toContain("Em plano de integridade e compliance");
    expect(situation.textContent).not.toContain("Solicitação de ajuste");
    expect(situation.textContent).not.toContain("Aguardando aceite");
    expect(situation.textContent).not.toContain("Execução aceita");
  });

  it("mantém gerada, exceção e dispensa e ignora situação de execução", () => {
    expect(adminRecommendationMonitoringQuerySchema.parse({ status: "generated" }).status)
      .toBe("generated");
    expect(adminRecommendationMonitoringQuerySchema.parse({ status: "exception_requested" }).status)
      .toBe("exception_requested");
    expect(adminRecommendationMonitoringQuerySchema.parse({ status: "dismissed" }).status)
      .toBe("dismissed");
    expect(adminRecommendationMonitoringQuerySchema.parse({ status: "in_action_plan" }).status)
      .toBeUndefined();
    expect(adminRecommendationMonitoringQuerySchema.parse({ status: "awaiting_approval" }).status)
      .toBeUndefined();
  });
});
