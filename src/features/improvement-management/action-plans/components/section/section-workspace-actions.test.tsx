// @vitest-environment jsdom

import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionPlanAction } from "@/features/improvement-management/action-plans/domain-model";
import type { ActionPlanListItem } from "@/features/improvement-management/action-plans/types";
import * as overviewCache from "@/features/improvement-management/action-plans/respondent-overview/cache";
import { SECTION_ACTION_PAGE_SIZE, SectionWorkspaceActions } from "./section-workspace-actions";
import {
  buildSectionActionPlanHierarchy,
  findSectionActionPlan,
  sectionActionPlanSourcesFromListItems,
} from "@/features/improvement-management/action-plans/section-action-plan-model";

function follows(earlier: Element, later: Element): boolean {
  return Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);
}

const listAllActionPlansForCycle = vi.fn();
const createRespondentActionPlan = vi.fn();
const listRespondentSupervisionNotes = vi.fn();

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    className?: string;
    role?: string;
  }) => (
    <a href={href} className={className} {...rest}>
      {children}
    </a>
  ),
}));

const navigationMock = vi.hoisted(() => ({
  search:
    "cycleId=33333333-3333-4333-8333-333333333333&returnTo=%2Frespondente%2Fportfolio-recomendacoes%3Fview%3Daction-plan",
}));

vi.mock("next/navigation", () => ({
  usePathname: () =>
    "/respondente/plano-acao/secao/44444444-4444-4444-8444-444444444444/visao-geral",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(navigationMock.search),
}));

vi.mock("@/shared/ui/components/confirm-dialog", () => ({
  useConfirm: () => async () => false,
}));

vi.mock("@/features/improvement-management/action-plans/client", () => ({
  listAllActionPlansForCycle: (...args: unknown[]) => listAllActionPlansForCycle(...args),
  listSupervisionNotes: async () => ({ items: [], hasMore: false }),
  listRespondentSupervisionNotes: (...args: unknown[]) => listRespondentSupervisionNotes(...args),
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

beforeEach(() => {
  navigationMock.search =
    "cycleId=33333333-3333-4333-8333-333333333333&returnTo=%2Frespondente%2Fportfolio-recomendacoes%3Fview%3Daction-plan";
  listRespondentSupervisionNotes.mockReset();
  listRespondentSupervisionNotes.mockResolvedValue({ items: [], hasMore: false });
});

const SECTION_ID = "44444444-4444-4444-8444-444444444444";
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

describe("SectionWorkspaceActions", () => {
  it("pagina as recomendações e preserva o número da ação", () => {
    const many = Array.from({ length: SECTION_ACTION_PAGE_SIZE + 1 }, (_, index) =>
      listItem({
        recommendationId: `11111111-1111-4111-8111-${String(index + 1).padStart(12, "0")}`,
        questionId: `22222222-2222-4222-8222-${String(index + 1).padStart(12, "0")}`,
        questionOrder: index + 1,
        recommendationText: `Recomendação número ${index + 1}`,
        plans: [action({ id: `plan-${index + 1}`, actionText: `Ação número ${index + 1}` })],
      }),
    );

    render(
      <SectionWorkspaceActions
        role="admin"
        section={sectionFrom(many)}
        parentReturnTo="/admin/plano-acao"
      />,
    );

    expect(screen.getByRole("heading", { name: "Ação A1" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Ação A5" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Ação A6" })).toBeNull();
    expect(screen.getByRole("navigation", { name: "Paginação das recomendações" }).textContent).toContain(
      "6 recomendações",
    );

    fireEvent.click(screen.getByRole("button", { name: "Página 2" }));

    expect(screen.getByRole("heading", { name: "Ação A6" })).toBeTruthy();
    expect(screen.getByText("Ação número 6")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Ação A1" })).toBeNull();
  });

  it("abre na página da ação indicada no endereço", () => {
    const many = Array.from({ length: SECTION_ACTION_PAGE_SIZE + 1 }, (_, index) =>
      listItem({
        recommendationId: `11111111-1111-4111-8111-${String(index + 1).padStart(12, "0")}`,
        questionId: `22222222-2222-4222-8222-${String(index + 1).padStart(12, "0")}`,
        questionOrder: index + 1,
        plans: [action({ id: `plan-${index + 1}`, actionText: `Ação número ${index + 1}` })],
      }),
    );
    navigationMock.search = `${navigationMock.search}&action=plan-6`;

    render(
      <SectionWorkspaceActions
        role="admin"
        section={sectionFrom(many)}
        parentReturnTo="/admin/plano-acao"
        pinFocusedAction={false}
      />,
    );

    expect(screen.getByRole("heading", { name: "Ação A6" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Ação A1" })).toBeNull();
    expect(screen.getByRole("navigation", { name: "Paginação das recomendações" })).toBeTruthy();
  });

  it("abre só a ação indicada no endereço", () => {
    navigationMock.search = `${navigationMock.search}&action=plan-2`;

    render(
      <SectionWorkspaceActions
        role="respondent"
        section={sectionFrom(twoRecommendations)}
        parentReturnTo={RETURN_TO}
      />,
    );

    expect(screen.getByText("Publicar competências do CIC")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Ação A2" })).toBeTruthy();
    expect(screen.queryByText("Criar página institucional da UCI")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Ação A1" })).toBeNull();
    expect(screen.queryByText("Promover a divulgação das informações relativas à UCI.")).toBeNull();
    const sectionLink = screen.getByRole("link", { name: "Abrir plano da seção" });
    expect(sectionLink.getAttribute("href")).toContain(`/secao/${SECTION_ID}/acoes`);
    expect(sectionLink.getAttribute("href")).not.toContain("action=");
  });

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
    expect(screen.getAllByText("Não há ajuste para fazer nesta ação.")).toHaveLength(2);
    expect(screen.getByText("O percentual precisa acompanhar o que já foi executado.")).toBeTruthy();
    expect(screen.getByText("O registro fica disponível para consulta.")).toBeTruthy();
    expect(screen.getAllByText("Andamento")).toHaveLength(2);
    expect(screen.getByText("40%")).toBeTruthy();
    expect(screen.getByText("100%")).toBeTruthy();
    expect(screen.getAllByRole("progressbar")).toHaveLength(2);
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
    expect(screen.queryByRole("button", { name: "Corrigir ação" })).toBeNull();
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

  it("trava a ação concluída enquanto o aceite não foi respondido", () => {
    render(
      <SectionWorkspaceActions
        role="respondent"
        section={sectionFrom([
          listItem({
            recommendationStatus: "awaiting_approval",
            plans: [action({ status: "completed", progressPercentage: 100 })],
          }),
        ])}
        parentReturnTo={RETURN_TO}
      />,
    );

    expect(
      screen.getByText(
        "A execução foi enviada e aguarda o aceite. A ação fica travada até a supervisão responder.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Aguardando aceite")).toBeTruthy();
    expect(screen.getByText("Andamento")).toBeTruthy();
    expect(screen.getByText("0%")).toBeTruthy();
    expect(screen.queryByText("100%")).toBeNull();
    expect(screen.queryByText("Concluída")).toBeNull();
    expect(screen.queryByRole("button", { name: "Atualizar andamento" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Corrigir ação" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Gerenciar ação" }));
    expect(screen.queryByRole("menuitem", { name: "Dados" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Andamento" })).toBeNull();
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
    expect(screen.queryByText("Não há ajuste para fazer nesta ação.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Nova ação" })).toBeNull();
  });
});

describe("SectionWorkspaceActions — devolução da supervisão", () => {
  it("mostra Corrigir ação e o comentário da supervisão quando a recomendação volta para ajuste", async () => {
    listRespondentSupervisionNotes.mockResolvedValue({
      items: [
        {
          id: "note-1",
          recommendationId: REC_1,
          actionPlanId: "plan-1",
          actionRevision: 1,
          actionSnapshot: {},
          actionLabel: "Criar página institucional da UCI",
          noteType: "adjustment_request",
          lifecycleStatus: "open",
          body: "Inclua o número do processo SEI nas atas mensais.",
          responseBody: null,
          respondedBy: null,
          respondedByName: null,
          respondedAt: null,
          resolutionBody: null,
          resolvedBy: null,
          resolvedByName: null,
          resolvedAt: null,
          createdAt: "2026-12-10T15:00:00.000Z",
          authorId: "admin-1",
          authorName: "Maria Supervisora",
          authorRole: "admin",
        },
        {
          id: "note-closed",
          recommendationId: REC_1,
          actionPlanId: "plan-1",
          actionRevision: 1,
          actionSnapshot: {},
          actionLabel: null,
          noteType: "comment",
          lifecycleStatus: "recorded",
          body: "Comentário antigo que não deve aparecer.",
          responseBody: null,
          respondedBy: null,
          respondedByName: null,
          respondedAt: null,
          resolutionBody: null,
          resolvedBy: null,
          resolvedByName: null,
          resolvedAt: null,
          createdAt: "2026-11-01T15:00:00.000Z",
          authorId: "admin-1",
          authorName: "Maria Supervisora",
          authorRole: "admin",
        },
      ],
      hasMore: false,
    });

    render(
      <SectionWorkspaceActions
        role="respondent"
        section={sectionFrom([listItem({ recommendationStatus: "adjustment_requested" })])}
        parentReturnTo={RETURN_TO}
      />,
    );

    const actionRegion = screen.getByRole("region", { name: "Ação A1" });
    const recommendationRegion = screen.getByRole("region", { name: "Recomendação 1.1" });
    expect(actionRegion.textContent).toContain("A supervisão devolveu esta recomendação para ajuste");
    expect(recommendationRegion.textContent).not.toContain(
      "A supervisão devolveu esta recomendação para ajuste",
    );
    expect(
      await screen.findByText("Inclua o número do processo SEI nas atas mensais."),
    ).toBeTruthy();
    expect(actionRegion.textContent).toContain("Inclua o número do processo SEI nas atas mensais.");
    expect(recommendationRegion.textContent).not.toContain(
      "Inclua o número do processo SEI nas atas mensais.",
    );
    expect(screen.getByText(/Comentário de Maria Supervisora/)).toBeTruthy();
    expect(screen.queryByText("Comentário antigo que não deve aparecer.")).toBeNull();
    expect(
      screen.queryByText("A supervisão pediu ajuste. Altere esta ação e informe o que foi feito."),
    ).toBeNull();
    const response = screen.getByText("Criar página institucional da UCI");
    const notice = screen.getByText("A supervisão devolveu esta recomendação para ajuste");
    const responsible = screen.getByText("Responsável");
    const deadline = screen.getByText("Prazo");
    const guidance = screen.getByText("Reveja o progresso com base na orientação atual.");
    const progressLabel = screen.getByText("Andamento");
    const newAction = screen.getByRole("button", { name: "Nova ação" });
    const question = screen.getByRole("heading", { name: "Pergunta que motivou a recomendação" });
    const recommendation = screen.getByRole("heading", { name: "Recomendação 1.1" });
    expect(follows(question, recommendation)).toBe(true);
    expect(follows(recommendation, newAction)).toBe(true);
    expect(follows(newAction, actionRegion)).toBe(true);
    expect(follows(response, notice)).toBe(true);
    expect(follows(notice, responsible)).toBe(true);
    expect(follows(responsible, deadline)).toBe(true);
    expect(follows(deadline, progressLabel)).toBe(true);
    expect(follows(progressLabel, guidance)).toBe(true);
    expect(deadline.parentElement?.textContent).not.toContain("Reveja o progresso");
    expect(screen.getByText("0%")).toBeTruthy();
    expect(screen.queryByText("40%")).toBeNull();
    const adjust = screen.getByRole("button", { name: "Corrigir ação" });
    const manage = screen.getByRole("button", { name: "Gerenciar ação" });
    expect(follows(guidance, adjust)).toBe(true);
    expect(follows(progressLabel, adjust)).toBe(true);
    expect(follows(adjust, manage)).toBe(true);
    expect(screen.queryByText("Não há ajuste para fazer nesta ação.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Atualizar andamento" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Informar o que foi feito" })).toBeNull();

    fireEvent.click(manage);
    expect(screen.queryByRole("menuitem", { name: "Informar o que foi feito" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Atualizar andamento" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Dados" })).toBeNull();
    fireEvent.click(adjust);
    expect(screen.getByRole("heading", { name: "Corrigir ação A1" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Editar dados" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Atualizar andamento" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Salvar dados" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Salvar atualização" })).toBeNull();
    expect(screen.getByRole("button", { name: "Enviar correção" })).toBeTruthy();
    const guidancePanel = screen.getByRole("region", { name: "Orientação da supervisão" });
    expect(guidancePanel.textContent).toContain("Inclua o número do processo SEI nas atas mensais.");
    expect(guidancePanel.textContent).toContain("Maria Supervisora");
    expect(screen.queryByText("A supervisão devolveu esta recomendação para ajuste")).toBeNull();
    expect(screen.getByRole("heading", { name: "Documentos e comprovantes" })).toBeTruthy();
    expect(screen.getByText("Anexe os documentos que comprovam a correção.")).toBeTruthy();
    expect(
      screen.getByPlaceholderText(
        "Descreva as correções realizadas em atendimento à orientação da supervisão.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText("Esse texto fica no andamento da ação e é enviado à supervisão."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "+ Adicionar comprovante" })).toBeTruthy();
    expect(
      screen.getByText(/Ajuste o percentual conforme a execução atual/),
    ).toBeTruthy();
    expect(screen.getByText(/Para alterar este prazo, use a opção/)).toBeTruthy();
    expect((screen.getByRole("slider") as HTMLInputElement).value).toBe("40");
    expect(screen.queryByText(/O percentual atual \(40%\)/)).toBeNull();
    expect(await screen.findByRole("option", { name: "Ana Respondente — ana@org.test" })).toBeTruthy();
    expect(
      (screen.getByRole("combobox", { name: /Respondente responsável/ }) as HTMLSelectElement).value,
    ).toBe("user-1");
    expect(screen.queryByText("Início vigente")).toBeNull();
    expect(screen.queryByText("Final vigente")).toBeNull();
    expect(screen.queryByRole("button", { name: "Corrigir ação" })).toBeNull();
    expect(screen.getByRole("button", { name: "Fechar correção" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "+ Adicionar comprovante" }));
    expect(screen.getByRole("button", { name: "Arquivo" })).toBeTruthy();
    expect(screen.getByText("PDF, PNG, JPEG e WebP — até 20 MB")).toBeTruthy();
  });

  it("depois de informar a supervisão, aguarda a decisão sem pedir outra correção", async () => {
    listRespondentSupervisionNotes.mockResolvedValue({
      items: [
        {
          id: "note-1",
          recommendationId: REC_1,
          actionPlanId: "plan-1",
          actionRevision: 1,
          actionSnapshot: {},
          actionLabel: "Criar página institucional da UCI",
          noteType: "adjustment_request",
          lifecycleStatus: "acknowledged",
          body: "Inclua o número do processo SEI nas atas mensais.",
          responseBody: "Norma interna publicada.",
          respondedBy: "user-1",
          respondedByName: "Ana Respondente",
          respondedAt: "2026-12-11T15:00:00.000Z",
          resolutionBody: null,
          resolvedBy: null,
          resolvedByName: null,
          resolvedAt: null,
          createdAt: "2026-12-10T15:00:00.000Z",
          authorId: "admin-1",
          authorName: "Maria Supervisora",
          authorRole: "admin",
        },
      ],
      hasMore: false,
    });

    render(
      <SectionWorkspaceActions
        role="respondent"
        section={sectionFrom([listItem({ recommendationStatus: "adjustment_requested" })])}
        parentReturnTo={RETURN_TO}
      />,
    );

    expect(
      await screen.findByText("Providência informada. Aguardando a decisão da supervisão."),
    ).toBeTruthy();
    expect(screen.getByText("40%")).toBeTruthy();
    expect(screen.queryByText("0%")).toBeNull();
    expect(screen.queryByRole("button", { name: "Corrigir ação" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Atualizar andamento" })).toBeNull();
    expect(screen.queryByText("Reveja o progresso com base na orientação atual.")).toBeNull();
  });

  it("troca Concluída por conclusão pendente de ajuste quando a supervisão devolve a ação", () => {
    const completed = listItem({
      recommendationStatus: "adjustment_requested",
      plans: [action({ status: "completed", progressPercentage: 100 })],
    });

    const { unmount } = render(
      <SectionWorkspaceActions role="respondent" section={sectionFrom([completed])} parentReturnTo={RETURN_TO} />,
    );
    expect(screen.getByText("Conclusão pendente de ajuste")).toBeTruthy();
    expect(screen.queryByText("Concluída")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Gerenciar ação" }));
    expect(screen.queryByRole("menuitem", { name: "Informar o que foi feito" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Atualizar andamento" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Dados" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Corrigir ação" }));
    expect(screen.getByRole("heading", { name: "Corrigir ação A1" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Atualizar andamento" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Documentos e comprovantes" })).toBeTruthy();
    expect(screen.queryByText("Esta ação já está concluída. O percentual permanece em 100%.")).toBeNull();
    expect((screen.getByRole("slider") as HTMLInputElement).value).toBe("100");
    unmount();

    render(
      <SectionWorkspaceActions role="admin" section={sectionFrom([completed])} parentReturnTo={RETURN_TO} />,
    );
    expect(screen.getByText("Conclusão pendente de ajuste")).toBeTruthy();
    expect(screen.queryByText("Concluída")).toBeNull();
  });

  it("não oferece Corrigir ação para o administrador", () => {
    render(
      <SectionWorkspaceActions
        role="admin"
        section={sectionFrom([listItem({ recommendationStatus: "adjustment_requested" })])}
        parentReturnTo={RETURN_TO}
      />,
    );

    expect(screen.queryByRole("button", { name: "Corrigir ação" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ver ação" })).toBeNull();
    expect(screen.queryByText("A supervisão devolveu esta recomendação para ajuste")).toBeNull();
  });
});
