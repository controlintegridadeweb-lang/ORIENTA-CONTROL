// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminActionPlanSupervisionWorkspace } from "../admin/admin-action-plan-supervision-workspace";

vi.mock("@/features/improvement-management/action-plans/client", () => ({
  listActionPlanDocuments: async () => [],
  listRespondentActionPlanDocuments: async () => [],
  listActionPlanProgressUpdates: async () => [],
  listRespondentActionPlanProgressUpdates: async () => [],
  listActionPlanAudit: async () => ({ items: [], total: 0, hasMore: false }),
  listRespondentActionPlanAudit: async () => ({ items: [], total: 0, hasMore: false }),
  listSupervisionNotes: async () => ({ items: [], hasMore: false }),
  listRespondentSupervisionNotes: async () => ({ items: [], hasMore: false }),
  listAdminDeadlineChangeRequests: async () => ({ items: [], hasMore: false }),
  listRespondentDeadlineChangeRequests: async () => ({ items: [], hasMore: false }),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/admin/plano-acao/rec-1/monitoramento",
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock(
  "@/features/improvement-management/recommendations/components/hub/recommendation-detail-context",
  () => ({
    useRecommendationDetailContext: () => ({
      role: "admin",
      recommendationId: "rec-1",
      listPath: "/admin/plano-acao",
      detailBasePath: "/admin/plano-acao/rec-1",
      actionsTabHrefSegment: "acoes",
      refetch: vi.fn(async () => undefined),
      row: {
        recommendationId: "rec-1",
        questionId: "q-1",
        cycleId: "cycle-1",
        cycleState: "validated",
        formId: "form-1",
        formName: "Formulário",
        formVersion: 1,
        organizationId: "org-1",
        organizationName: "Órgão",
        questionPrompt: "Pergunta",
        sectionId: "sec-1",
        sectionName: "Seção",
        sectionOrder: 1,
        questionOrder: 1,
        axisName: "Governança",
        recommendationType: "nao_implementacao",
        recommendationText: "Recomendação",
        recommendationStatus: "in_action_plan",
        plans: [
          {
            id: "plan-1",
            actionText: "Publicar informações no portal institucional",
            startDate: "2026-04-01",
            dueDate: "2026-09-30",
            responsibleSector: "Unidade X",
            responsibleUserId: "user-1",
            responsibleName: "Unidade X",
            progressPercentage: 45,
            status: "in_progress",
            observations: null,
            updatedAt: "2026-08-12",
            revision: 1,
            documents: [],
            slaLabel: "ok",
          },
        ],
        slaLabel: "ok",
      },
      adminItem: { planId: "plan-1" },
    }),
  }),
);

vi.mock(
  "@/features/improvement-management/action-plans/components/monitoring/use-action-monitoring-workspace",
  () => ({
  useActionMonitoringWorkspace: () => ({
    pendingItems: [],
    progressUpdates: [],
    operationalLoading: false,
    operationalError: null,
    retryOperational: vi.fn(),
    openRequestActionIds: new Set(),
    prependNote: vi.fn(),
    replaceNote: vi.fn(),
    replaceDeadline: vi.fn(),
    refreshOpenRequests: vi.fn(async () => undefined),
    auditFeedItems: [],
    auditLoading: false,
    auditError: null,
    auditTotal: 0,
    auditOffset: 0,
    auditHasMore: false,
    auditPageSize: 20,
    retryAudit: vi.fn(),
    previousAuditPage: vi.fn(),
    nextAuditPage: vi.fn(),
  }),
}));

afterEach(() => {
  cleanup();
});

describe("AdminActionPlanSupervisionWorkspace", () => {
  it("organiza a página como área de trabalho da ação, com o histórico em tabela", () => {
    render(<AdminActionPlanSupervisionWorkspace />);

    expect(screen.getByRole("heading", { name: "Monitoramento" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Geral" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("heading", { name: "Situação das ações" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Execução média" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Progresso por ação" })).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Execução média de 45 por cento" })).toBeTruthy();
    expect(screen.getByRole("list", { name: "Progresso por ação" })).toBeTruthy();
    expect(screen.queryByRole("img", { name: "Situação das ações" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Ação monitorada" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Registrar acompanhamento" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Específica" }));

    expect(screen.queryByRole("heading", { name: "Situação das ações" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Ação monitorada" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Acompanhamento" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Pendências e decisões" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Histórico da ação" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Comprovações da execução" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Árvore de problemas e soluções" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Supervisão por ação" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Distribuição das ações" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Situação atual" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Histórico de acompanhamento" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Evidências vinculadas" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Auditoria detalhada" })).toBeNull();
    expect(screen.queryByText("Registros oficiais da supervisão")).toBeNull();
    expect(screen.queryByText("Contexto recente")).toBeNull();
    expect(screen.getByRole("button", { name: "Registrar acompanhamento" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ver auditoria da ação" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver detalhes da ação" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Consultar comprovações" })).toBeTruthy();
  });
});
