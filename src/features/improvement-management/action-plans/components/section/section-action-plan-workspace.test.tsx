// @vitest-environment jsdom

import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionPlanAction } from "@/features/improvement-management/action-plans/domain-model";
import type { ActionPlanListItem } from "@/features/improvement-management/action-plans/types";
import * as overviewCache from "@/features/improvement-management/action-plans/respondent-overview/cache";
import { SectionActionPlanWorkspace } from "./section-action-plan-workspace";
import { SectionWorkspaceOverview } from "./section-workspace-overview";
import { SectionWorkspaceActions } from "./section-workspace-actions";
import { SectionWorkspaceMonitoring } from "./section-workspace-monitoring";
import {
  buildSectionActionPlanHierarchy,
  findSectionActionPlan,
  sectionActionPlanSourcesFromListItems,
} from "@/features/improvement-management/action-plans/section-action-plan-model";

const listAllActionPlansForCycle = vi.fn();
const createRespondentActionPlan = vi.fn();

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
  usePathname: () =>
    "/respondente/plano-acao/secao/44444444-4444-4444-8444-444444444444/visao-geral",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () =>
    new URLSearchParams(
      "cycleId=33333333-3333-4333-8333-333333333333&returnTo=%2Frespondente%2Fportfolio-recomendacoes%3Fview%3Daction-plan",
    ),
}));

vi.mock("@/shared/ui/components/confirm-dialog", () => ({
  useConfirm: () => async () => false,
}));

vi.mock("@/features/improvement-management/action-plans/client", () => ({
  listAllActionPlansForCycle: (...args: unknown[]) => listAllActionPlansForCycle(...args),
  listSupervisionNotes: async () => ({ items: [], hasMore: false }),
  listRespondentSupervisionNotes: async () => ({ items: [], hasMore: false }),
  listAdminDeadlineChangeRequests: async () => ({ items: [], hasMore: false }),
  listRespondentDeadlineChangeRequests: async () => ({ items: [], hasMore: false }),
  listActionPlanProgressUpdates: async () => [],
  listRespondentActionPlanProgressUpdates: async () => [],
  listActionPlanAudit: async () => ({ items: [], total: 0, hasMore: false }),
  listRespondentActionPlanAudit: async () => ({ items: [], total: 0, hasMore: false }),
  listActionPlanDocuments: async () => [],
  listRespondentActionPlanDocuments: async () => [],
  listActionPlanResponsibleMembers: async () => [
    { userId: "user-1", name: "Ana Respondente", email: "ana@org.test" },
  ],
  createRespondentActionPlan: (...args: unknown[]) => createRespondentActionPlan(...args),
}));

afterEach(() => {
  cleanup();
});

const SECTION_ID = "44444444-4444-4444-8444-444444444444";
const OTHER_SECTION_ID = "77777777-7777-4777-8777-777777777777";
const CYCLE_ID = "33333333-3333-4333-8333-333333333333";
const REC_1 = "11111111-1111-4111-8111-111111111111";
const REC_2 = "55555555-5555-4555-8555-555555555555";
const RETURN_TO = "/respondente/portfolio-recomendacoes?view=action-plan";

function action(over: Partial<ActionPlanAction> = {}): ActionPlanAction {
  return {
    id: "plan-1",
    actionText: "Criar página institucional da UCI",
    startDate: "2026-04-01",
    dueDate: "2026-09-30",
    responsibleSector: "UCI",
    responsibleUserId: "user-1",
    responsibleName: "Unidade X",
    progressPercentage: 40,
    status: "in_progress",
    observations: null,
    updatedAt: "2026-08-12T12:00:00.000Z",
    revision: 1,
    documents: [],
    slaLabel: "ok",
    ...over,
  };
}

function listItem(over: Partial<ActionPlanListItem> = {}): ActionPlanListItem {
  return {
    recommendationId: REC_1,
    questionId: "22222222-2222-4222-8222-222222222222",
    cycleId: CYCLE_ID,
    cycleState: "validated",
    periodLabel: "2026",
    formId: "form-1",
    formName: "Diagnóstico de Integridade",
    formVersion: 1,
    organizationId: "org-1",
    organizationName: "Órgão Demo",
    questionPrompt: "As informações relativas à UCI estão devidamente divulgadas?",
    sectionId: SECTION_ID,
    sectionName: "Gestão da Transparência",
    sectionOrder: 1,
    questionOrder: 1,
    axisId: "axis-1",
    axisName: "Governança e Estrutura de Integridade",
    recommendationType: "nao_implementacao",
    recommendationText: "Promover a divulgação das informações relativas à UCI.",
    recommendationStatus: "in_action_plan",
    plans: [action()],
    slaLabel: "ok",
    ...over,
  };
}

function sectionFrom(items: ActionPlanListItem[]) {
  const hierarchy = buildSectionActionPlanHierarchy(sectionActionPlanSourcesFromListItems(items));
  const section = findSectionActionPlan(hierarchy, CYCLE_ID, SECTION_ID);
  if (!section) throw new Error("seção de teste não encontrada");
  return section;
}

const twoRecommendations = [
  listItem(),
  listItem({
    recommendationId: REC_2,
    questionId: "66666666-6666-4666-8666-666666666666",
    questionOrder: 2,
    questionPrompt: "As informações relativas ao CIC estão devidamente divulgadas?",
    recommendationText: "Promover a divulgação das informações relativas ao CIC.",
    plans: [
      action({
        id: "plan-2",
        actionText: "Publicar competências do CIC",
        progressPercentage: 100,
        status: "completed",
      }),
    ],
  }),
];

describe("SectionActionPlanWorkspace", () => {
  beforeEach(() => {
    listAllActionPlansForCycle.mockReset();
    listAllActionPlansForCycle.mockResolvedValue(twoRecommendations);
  });

  it("carrega o ciclo pelo papel autenticado e preserva returnTo nas abas", async () => {
    render(
      <SectionActionPlanWorkspace
        role="respondent"
        sectionId={SECTION_ID}
        cycleId={CYCLE_ID}
        activeTab="visao-geral"
        returnTo={RETURN_TO}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Detalhes da seção" })).toBeTruthy();
    });

    expect(listAllActionPlansForCycle).toHaveBeenCalledWith("respondent", CYCLE_ID);
    const tabNav = screen.getByRole("navigation", { name: "Seções do workspace" });
    expect(
      Array.from(tabNav.querySelectorAll("a")).map((link) => link.textContent),
    ).toEqual(["Visão geral", "Ações", "Monitoramento"]);
    expect(screen.queryByRole("link", { name: "Problemas e soluções" })).toBeNull();
    const actionsTab = screen.getByRole("link", { name: "Ações" });
    expect(actionsTab.getAttribute("href")).toContain(`/secao/${SECTION_ID}/acoes`);
    expect(actionsTab.getAttribute("href")).toContain(`cycleId=${CYCLE_ID}`);
    expect(actionsTab.getAttribute("href")).toContain("returnTo=");
    expect(actionsTab.getAttribute("href")).not.toContain(REC_1);
    expect(screen.getByRole("link", { name: /Voltar ao Plano de integridade e compliance/i }).getAttribute("href")).toBe(
      RETURN_TO,
    );
  });

  it("respeita o endpoint administrativo sem abrir a primeira recomendação", async () => {
    render(
      <SectionActionPlanWorkspace
        role="admin"
        sectionId={SECTION_ID}
        cycleId={CYCLE_ID}
        activeTab="visao-geral"
        returnTo="/admin/plano-acao"
      />,
    );

    await waitFor(() => {
      expect(listAllActionPlansForCycle).toHaveBeenCalledWith("admin", CYCLE_ID);
    });
    expect(screen.getByRole("link", { name: "Visão geral" }).getAttribute("href")).toContain(
      `/admin/plano-acao/secao/${SECTION_ID}/visao-geral`,
    );
    expect(screen.getByRole("link", { name: "Visão geral" }).getAttribute("href")).not.toContain(REC_1);
  });

  it("recarrega a seção quando o cache do overview é invalidado", async () => {
    listAllActionPlansForCycle
      .mockResolvedValueOnce(twoRecommendations)
      .mockResolvedValueOnce([
        listItem({
          plans: [action({ progressPercentage: 80 })],
        }),
        twoRecommendations[1]!,
      ]);

    render(
      <SectionActionPlanWorkspace
        role="respondent"
        sectionId={SECTION_ID}
        cycleId={CYCLE_ID}
        activeTab="visao-geral"
        returnTo={RETURN_TO}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Recomendações")).toBeTruthy();
      expect(screen.getByText("Concluídas")).toBeTruthy();
      expect(screen.getByText("70%")).toBeTruthy();
    });

    overviewCache.invalidateRespondentOverviewCache();

    await waitFor(() => {
      expect(listAllActionPlansForCycle).toHaveBeenCalledTimes(2);
      expect(screen.getByText("90%")).toBeTruthy();
    });
  });
});

describe("SectionWorkspaceOverview", () => {
  it("resume a seção e os setores, sem repetir as recomendações", () => {
    render(<SectionWorkspaceOverview section={sectionFrom(twoRecommendations)} />);

    expect(screen.queryByRole("heading", { name: "Recomendações da seção" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Recomendação 1.1" })).toBeNull();
    expect(screen.queryByText("Promover a divulgação das informações relativas à UCI.")).toBeNull();
    expect(screen.getByText("Recomendações")).toBeTruthy();
    expect(screen.getByText("Ações")).toBeTruthy();
    expect(screen.getByText("Concluídas")).toBeTruthy();
    expect(screen.queryByText(/recomendações ·/)).toBeNull();
    expect(screen.getByRole("heading", { name: "Setores responsáveis" })).toBeTruthy();
    const sectorList = screen.getByRole("list", { name: "Ações de UCI" });
    expect(sectorList.textContent).toContain("A1 · Criar página institucional da UCI");
    expect(sectorList.textContent).toContain("A2 · Publicar competências do CIC");
    expect(sectorList.textContent).toContain("40%");
    expect(sectorList.textContent).toContain("100%");
  });
});

describe("SectionWorkspaceActions", () => {
  it("mantém as ações vinculadas à recomendação correta", () => {
    render(
      <SectionWorkspaceActions
        role="respondent"
        section={sectionFrom(twoRecommendations)}
        parentReturnTo={RETURN_TO}
      />,
    );

    expect(screen.getByText("Criar página institucional da UCI")).toBeTruthy();
    expect(screen.getByText("Publicar competências do CIC")).toBeTruthy();
    expect(screen.getByText("Promover a divulgação das informações relativas à UCI.")).toBeTruthy();
    expect(screen.getByText("As informações relativas à UCI estão devidamente divulgadas?")).toBeTruthy();
    expect(screen.getAllByRole("heading", { name: "Pergunta que motivou a recomendação" })).toHaveLength(
      2,
    );
    expect(screen.queryByRole("button", { name: "Ver recomendação" })).toBeNull();
    expect(screen.queryByText("Área responsável")).toBeNull();
    expect(screen.getAllByText("Responsável")).toHaveLength(2);
    expect(screen.getAllByText("Prazo")).toHaveLength(2);
    expect(screen.queryByText("Progresso")).toBeNull();
    expect(screen.queryByText("Em elaboração")).toBeNull();
    expect(screen.queryByText(/UCI · até/)).toBeNull();
    expect(screen.getAllByText("UCI")).toHaveLength(2);
    expect(screen.getByText("O percentual precisa acompanhar o que já foi executado.")).toBeTruthy();
    expect(screen.getByText("O registro fica disponível para consulta.")).toBeTruthy();
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);
    expect(screen.queryByText("Unidade X")).toBeNull();
    const progressButtons = screen.getAllByRole("button", { name: "Atualizar andamento" });
    expect(progressButtons).toHaveLength(2);
    const newActionButtons = screen.getAllByRole("button", { name: "Nova ação" });
    expect(newActionButtons).toHaveLength(2);
    fireEvent.click(newActionButtons[0]!);
    expect(screen.getByRole("heading", { name: "Cadastrar nova ação" })).toBeTruthy();
    expect(screen.getAllByText("Promover a divulgação das informações relativas à UCI.")).toHaveLength(2);
    fireEvent.click(progressButtons[0]!);
    expect(screen.getByRole("heading", { name: "Atualizar andamento" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Atualizar andamento" })).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "Gerenciar ação" })[0]!);
    expect(screen.getByRole("menuitem", { name: "Dados" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Visualizar" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Gerenciar ação" })).toBeNull();
  });

  it("atualiza o plano da seção depois de cadastrar outra ação", async () => {
    const invalidate = vi.spyOn(overviewCache, "invalidateRespondentOverviewCache");
    createRespondentActionPlan.mockResolvedValue({ planId: "new-plan", revision: 1 });

    render(
      <SectionWorkspaceActions
        role="respondent"
        section={sectionFrom([listItem()])}
        parentReturnTo={RETURN_TO}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Nova ação" }));
    expect(await screen.findByRole("option", { name: "Ana Respondente — ana@org.test" })).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Ação ou compromisso" }), {
      target: { value: "Publicar o relatório anual da UCI" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Área responsável" }), {
      target: { value: "UCI" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Respondente responsável" }), {
      target: { value: "user-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar ação" }));

    await waitFor(() => {
      expect(createRespondentActionPlan).toHaveBeenCalledWith(
        expect.objectContaining({
          intent: "create",
          recommendationId: REC_1,
          actionText: "Publicar o relatório anual da UCI",
          responsibleSector: "UCI",
          responsibleUserId: "user-1",
        }),
      );
      expect(invalidate).toHaveBeenCalled();
    });
    expect(screen.queryByRole("heading", { name: "Cadastrar nova ação" })).toBeNull();
    invalidate.mockRestore();
  });

  it("não repete o selo da recomendação nem o progresso zerado", () => {
    render(
      <SectionWorkspaceActions
        role="respondent"
        section={sectionFrom([
          listItem({
            plans: [action({ status: "not_started", progressPercentage: 0 })],
          }),
        ])}
        parentReturnTo={RETURN_TO}
      />,
    );

    expect(screen.getByText("Não iniciado")).toBeTruthy();
    expect(screen.queryByText("Em elaboração")).toBeNull();
    expect(screen.queryByText("Progresso")).toBeNull();
    expect(screen.queryByText("0%")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(
      screen.getByText("Registre o ponto de partida para a execução começar a contar."),
    ).toBeTruthy();
  });

  it("mostra o estado vazio quando a seção não tem ações", () => {
    render(
      <SectionWorkspaceActions
        role="respondent"
        section={sectionFrom([listItem({ plans: [] })])}
        parentReturnTo={RETURN_TO}
      />,
    );

    expect(
      screen.getByText("Nenhuma ação foi cadastrada para as recomendações desta seção."),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Nova ação" })).toBeNull();
    expect(screen.getByRole("link", { name: "Cadastrar ação" })).toBeTruthy();
  });

  it("mostra a tag de solicitação de alteração de prazo para o administrador", () => {
    render(
      <SectionWorkspaceActions
        role="admin"
        section={sectionFrom([
          listItem({ plans: [action({ pendingDeadlineChangeRequest: true })] }),
        ])}
        parentReturnTo={RETURN_TO}
      />,
    );

    expect(screen.getByText("Solicitação de alteração de prazo")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Nova ação" })).toBeNull();
  });
});

describe("SectionWorkspaceMonitoring", () => {
  it("mostra apenas as ações da seção e o acompanhamento disponível no read model", () => {
    const mixed = [
      ...twoRecommendations,
      listItem({
        recommendationId: "88888888-8888-4888-8888-888888888888",
        questionId: "99999999-9999-4999-8999-999999999999",
        sectionId: OTHER_SECTION_ID,
        sectionName: "Outra seção",
        sectionOrder: 2,
        plans: [action({ id: "plan-other", actionText: "Ação de outra seção" })],
      }),
    ];

    render(
      <SectionWorkspaceMonitoring
        role="admin"
        section={sectionFrom(mixed)}
        parentReturnTo="/admin/plano-acao"
      />,
    );

    expect(screen.getByRole("heading", { name: "Monitoramento" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Geral" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("heading", { name: "Setores responsáveis" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Situação das ações" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Execução média" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Progresso por ação" })).toBeTruthy();
    const progressList = screen.getByRole("list", { name: "Progresso por ação" });
    expect(progressList.textContent).toContain("Criar página institucional da UCI");
    expect(progressList.textContent).toContain("Publicar competências do CIC");
    expect(screen.queryByRole("img", { name: "Situação das ações" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Ação monitorada" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Pendências e decisões" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Específica" }));

    expect(screen.queryByRole("heading", { name: "Situação das ações" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Ação monitorada" })).toBeTruthy();
    expect(screen.getByLabelText("Ação monitorada")).toBeTruthy();
    expect(screen.getByRole("option", { name: "Criar página institucional da UCI" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Publicar competências do CIC" })).toBeTruthy();
    expect(screen.getByText("Área responsável")).toBeTruthy();
    expect(screen.getByText("Situação")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Pendências e decisões" })).toBeTruthy();
    expect(screen.queryByText("Ação de outra seção")).toBeNull();
    expect(screen.getAllByText("UCI").length).toBeGreaterThan(0);
    expect(screen.queryByText("Unidade X")).toBeNull();
    expect(screen.queryByRole("link", { name: "Abrir monitoramento" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Ver detalhes da ação" })).toBeNull();
    expect(document.body.textContent).not.toContain(`/plano-acao/${REC_1}/monitoramento`);
    expect(document.body.textContent).not.toContain(`/plano-acao/${REC_2}/monitoramento`);
  });

  it("mostra o estado vazio quando não há ações para monitorar", () => {
    render(
      <SectionWorkspaceMonitoring
        role="respondent"
        section={sectionFrom([listItem({ plans: [] })])}
      />,
    );

    expect(screen.getByText("Não há ações para monitorar nesta seção")).toBeTruthy();
  });
});
