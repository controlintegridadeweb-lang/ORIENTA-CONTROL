// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminRecommendationItem } from "@/features/improvement-management/recommendations/admin-presentation";
import { AdminRecommendationHierarchyItem } from "./admin-recommendation-hierarchy-item";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/recomendacoes",
  useSearchParams: () => new URLSearchParams(),
}));

function item(over: Partial<AdminRecommendationItem> = {}): AdminRecommendationItem {
  return {
    recommendationId: "11111111-1111-4111-8111-111111111111",
    questionId: "22222222-2222-4222-8222-222222222222",
    plans: [],
    planId: null,
    organizationId: "org-1",
    organizationName: "Secretaria do Meio Ambiente e dos Recursos Hídricos",
    formId: "form-1",
    cycleId: "cycle-1",
    cycleState: "validated",
    canCreateActionPlan: true,
    periodLabel: "2026.1",
    formName: "Diagnóstico de Integridade",
    formVersion: 1,
    axisId: "axis-1",
    axisName: "Governança",
    sectionId: "section-1",
    sectionName: "Estrutura de Integridade",
    sectionOrder: 1,
    questionOrder: 1,
    questionPrompt: "O órgão ou entidade possui Unidade de Controle Interno formalmente instituída?",
    recommendationText:
      "Instituir formalmente a Unidade de Controle Interno por meio de ato normativo específico.",
    recommendationType: "nao_implementacao",
    recommendationStatus: "generated",
    planStatus: null,
    hasPlan: false,
    isOverdue: false,
    isDueSoon: false,
    progress: 0,
    startDate: null,
    dueDate: null,
    responsibleName: null,
    responsibleSector: null,
    updatedAt: null,
    recommendationCreatedAt: null,
    ...over,
  };
}

describe("AdminRecommendationHierarchyItem", () => {
  afterEach(() => {
    cleanup();
  });

  it("segue a mesma ordem e os mesmos rótulos do card do respondente", () => {
    const { container } = render(
      <AdminRecommendationHierarchyItem item={item()} recommendationDisplayCode="1.1" />,
    );

    const html = container.textContent ?? "";
    const formIndex = html.indexOf("Formulário");
    const organizationIndex = html.indexOf("Órgão");
    const questionIndex = html.indexOf("Pergunta que motivou a recomendação");
    const recommendationIndex = html.indexOf("Recomendação 1.1");
    const textIndex = html.indexOf("Instituir formalmente");
    const actionIndex = html.indexOf("Consultar recomendação");

    expect(formIndex).toBeGreaterThan(-1);
    expect(organizationIndex).toBeGreaterThan(formIndex);
    expect(questionIndex).toBeGreaterThan(organizationIndex);
    expect(recommendationIndex).toBeGreaterThan(questionIndex);
    expect(textIndex).toBeGreaterThan(recommendationIndex);
    expect(actionIndex).toBeGreaterThan(textIndex);
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Detalhe" })).toBeNull();
    expect(screen.queryByRole("link", { name: /Plano de integridade e compliance/i })).toBeNull();
    expect(html).toContain("Diagnóstico de Integridade 2026.1 - Versão 1");
    expect(html).toContain("Gerada");
    expect(screen.queryByText("Pergunta de origem")).toBeNull();
    expect(screen.queryByText("Situação")).toBeNull();
    expect(screen.queryByText("Progresso")).toBeNull();
    expect(screen.queryByText("Sem ações vinculadas")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("mostra ações, andamento e observações quando há plano", () => {
    render(
      <AdminRecommendationHierarchyItem
        item={item({
          recommendationStatus: "in_action_plan",
          hasPlan: true,
          progress: 20,
          planId: "plan-1",
          updatedAt: "2026-03-10T12:00:00.000Z",
          plans: [
            {
              id: "plan-1",
              actionText: "Publicar a portaria",
              startDate: "2026-03-01",
              dueDate: "2026-06-01",
              responsibleSector: "Controle interno",
              responsibleUserId: null,
              responsibleName: "Ana",
              progressPercentage: 20,
              status: "in_progress",
              observations: "Minuta em revisão",
              updatedAt: "2026-03-10T12:00:00.000Z",
              revision: 1,
              documents: [],
              slaLabel: "ok",
            },
          ],
        })}
        recommendationDisplayCode="1.1"
      />,
    );

    expect(screen.getByRole("link", { name: /Acompanhar ações/i })).toBeTruthy();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByText("Em plano de integridade e compliance")).toBeTruthy();
    expect(screen.getByText("Ações")).toBeTruthy();
    expect(screen.getByText("1")).toBeTruthy();
    expect(screen.getByText("Andamento")).toBeTruthy();
    expect(screen.getByText("20%")).toBeTruthy();
    expect(screen.getByText("Minuta em revisão")).toBeTruthy();
    expect(screen.getByRole("progressbar")).toBeTruthy();
  });

  it("mostra o progresso gravado quando a recomendação foi devolvida para ajuste", () => {
    render(
      <AdminRecommendationHierarchyItem
        item={item({
          recommendationStatus: "adjustment_requested",
          hasPlan: true,
          progress: 100,
          planId: "plan-1",
          updatedAt: "2026-11-13T12:00:00.000Z",
          plans: [
            {
              id: "plan-1",
              actionText: "Instituir o plano estratégico",
              startDate: "2026-03-01",
              dueDate: "2026-06-01",
              responsibleSector: "Planejamento",
              responsibleUserId: null,
              responsibleName: "",
              progressPercentage: 100,
              status: "completed",
              observations: null,
              updatedAt: "2026-11-13T12:00:00.000Z",
              revision: 1,
              documents: [],
              slaLabel: "ok",
            },
          ],
        })}
        recommendationDisplayCode="1.1"
      />,
    );

    expect(screen.getByText("Solicitação de ajuste")).toBeTruthy();
    expect(screen.getByText("100%")).toBeTruthy();
    expect(screen.queryByText("0%")).toBeNull();
    expect(screen.getByRole("progressbar")).toBeTruthy();
  });

  it("omite o órgão quando a lista já está agrupada por organização", () => {
    render(
      <AdminRecommendationHierarchyItem
        item={item()}
        recommendationDisplayCode="1.1"
        showOrganization={false}
      />,
    );

    expect(screen.queryByText("Órgão")).toBeNull();
    expect(screen.queryByText("Secretaria do Meio Ambiente e dos Recursos Hídricos")).toBeNull();
  });
});
