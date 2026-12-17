// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ActionPlanAction } from "@/features/improvement-management/action-plans/domain-model";
import { ActionMonitoringSummary } from "./action-monitoring-summary";
import { PendingDecisionsSection } from "./pending-decisions-section";
import { MonitoringComposer } from "./monitoring-composer";
import { RecentActivitySection } from "./recent-activity-section";
import { progressUpdateToHistoryEntry } from "@/features/improvement-management/action-plans/monitoring/action-detail-history";
import { AuditHistorySection } from "./audit-history-section";
import { ExecutionProofsSection } from "./execution-proofs-section";
import { listRespondentActionPlanDocuments } from "@/features/improvement-management/action-plans/client";
import { ConfirmProvider } from "@/shared/ui/components/confirm-dialog";
import {
  actionPanelFromSearchParams,
  actionWorkspaceHref,
  resolveMonitoredActionId,
  withWorkspaceAction,
} from "@/features/improvement-management/action-plans/action-workspace-href";

vi.mock("@/features/improvement-management/action-plans/client", () => ({
  createSupervisionNote: vi.fn(),
  decideAdminDeadlineChange: vi.fn(),
  decideSupervisionRequest: vi.fn(),
  respondToSupervisionRequest: vi.fn(),
  listActionPlanDocuments: vi.fn(async () => []),
  listRespondentActionPlanDocuments: vi.fn(async () => []),
}));

afterEach(() => {
  cleanup();
});

function plan(over: Partial<ActionPlanAction> = {}): ActionPlanAction {
  return {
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
    ...over,
  };
}

describe("navegação da ação monitorada", () => {
  it("mantém o monitoramento e o detalhe da ação no mesmo action_id", () => {
    expect(resolveMonitoredActionId(["plan-1", "plan-2"], "plan-2")).toBe("plan-2");
    expect(resolveMonitoredActionId(["plan-1", "plan-2"], "missing")).toBe("plan-1");
    expect(
      actionWorkspaceHref({
        detailBasePath: "/admin/plano-acao/rec-1",
        actionsTabHrefSegment: "acoes",
        planId: "plan-1",
      }),
    ).toBe("/admin/plano-acao/rec-1/acoes?action=plan-1");
    expect(
      actionPanelFromSearchParams(
        new URLSearchParams("action=plan-1&panel=evidence"),
        new Set(["plan-1"]),
      ),
    ).toEqual({ kind: "evidence", planId: "plan-1" });
    expect(
      actionPanelFromSearchParams(
        new URLSearchParams("action=plan-1&panel=progress"),
        new Set(["plan-1"]),
      ),
    ).toEqual({ kind: "progress", planId: "plan-1" });
    expect(
      withWorkspaceAction(
        "/respondente/plano-acao/rec-1/acoes?returnTo=%2Frespondente%2Fportfolio-recomendacoes",
        "plan-1",
        "progress",
      ),
    ).toBe(
      "/respondente/plano-acao/rec-1/acoes?returnTo=%2Frespondente%2Fportfolio-recomendacoes&action=plan-1&panel=progress",
    );
    expect(
      withWorkspaceAction(
        "/respondente/plano-acao/rec-1/acoes?returnTo=%2Frespondente%2Fportfolio-recomendacoes",
        "plan-2",
      ),
    ).toBe(
      "/respondente/plano-acao/rec-1/acoes?returnTo=%2Frespondente%2Fportfolio-recomendacoes&action=plan-2",
    );
  });
});

describe("ActionMonitoringSummary", () => {
  it("mostra o resumo compacto da ação selecionada, sem repetir a descrição", () => {
    render(
      <ActionMonitoringSummary
        plans={[plan()]}
        selectedPlan={plan()}
        onSelectAction={vi.fn()}
        detailsHref="/admin/plano-acao/rec-1/acoes?action=plan-1"
      />,
    );
    expect(screen.getByRole("heading", { name: "Ação monitorada" })).toBeTruthy();
    expect(screen.getByLabelText("Ação monitorada")).toBeTruthy();
    expect(screen.getByText("Área responsável")).toBeTruthy();
    expect(screen.getByText("Situação")).toBeTruthy();
    expect(screen.getByText("Progresso")).toBeTruthy();
    expect(screen.getByText("Início")).toBeTruthy();
    expect(screen.getByText("Prazo final")).toBeTruthy();
    expect(screen.getByText("Última atualização")).toBeTruthy();
    expect(screen.getByText("45%")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver detalhes da ação" })).toBeTruthy();
    expect(screen.queryByText("Ação", { selector: "dt" })).toBeNull();
  });
});

describe("PendingDecisionsSection", () => {
  it("apresenta a solicitação de prazo com as ações reais do domínio", () => {
    render(
      <ConfirmProvider>
        <PendingDecisionsSection
          items={[
            {
              kind: "deadline",
              occurredAt: "2026-08-12T23:11:00Z",
              request: {
                id: "dl-1",
                actionPlanId: "plan-1",
                recommendationId: "rec-1",
                organizationId: "org-1",
                actionRevision: 1,
                changeTarget: "due_date",
                previousDueDate: "2026-09-30",
                requestedDueDate: "2026-10-31",
                previousStartDate: null,
                requestedStartDate: null,
                reason: "Necessário prazo adicional.",
                status: "pending",
                requestedBy: "user-1",
                requestedByName: "Ana",
                requestedAt: "2026-08-12T23:11:00Z",
                decidedBy: null,
                decidedByName: null,
                decidedAt: null,
                decisionReason: null,
                appliedActionRevision: null,
              },
            },
          ]}
          role="admin"
          loading={false}
          onDeadlineUpdated={vi.fn()}
          onNoteUpdated={vi.fn()}
        />
      </ConfirmProvider>,
    );
    expect(screen.getByText("Solicitação de alteração de prazo")).toBeTruthy();
    expect(screen.getByText("Necessário prazo adicional.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Aprovar alteração" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Recusar" })).toBeTruthy();
  });

  it("mostra a decisão de aceite com o rótulo atual, sem as tags antigas", () => {
    render(
      <ConfirmProvider>
        <PendingDecisionsSection
          items={[
            {
              kind: "supervision",
              occurredAt: "2026-12-17T13:38:00Z",
              note: {
                id: "note-aceite",
                recommendationId: "rec-1",
                actionPlanId: "plan-1",
                actionRevision: 2,
                actionSnapshot: {},
                actionLabel: "Publicar o plano",
                noteType: "approval",
                lifecycleStatus: "effective",
                body: "Comprovado o atendimento à recomendação por evidências em anexo.",
                responseBody: null,
                respondedBy: null,
                respondedByName: null,
                respondedAt: null,
                resolutionBody: null,
                resolvedBy: null,
                resolvedByName: null,
                resolvedAt: null,
                createdAt: "2026-12-17T13:38:00Z",
                authorId: "admin-1",
                authorName: "Mauricio",
                authorRole: "admin",
              },
            },
          ]}
          role="admin"
          loading={false}
          onDeadlineUpdated={vi.fn()}
          onNoteUpdated={vi.fn()}
        />
      </ConfirmProvider>,
    );

    expect(screen.getByText("Decisão / aceite")).toBeTruthy();
    expect(screen.getByText("Vigente")).toBeTruthy();
    expect(screen.queryByText("Aceite da execução")).toBeNull();
    expect(screen.queryByText("Aceite vigente")).toBeNull();
  });

  it("não renderiza um container vazio alto quando não há pendência", () => {
    render(
      <ConfirmProvider>
        <PendingDecisionsSection
          items={[]}
          role="admin"
          loading={false}
          onDeadlineUpdated={vi.fn()}
          onNoteUpdated={vi.fn()}
        />
      </ConfirmProvider>,
    );
    expect(screen.getByText("Nenhuma pendência para esta ação.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Aprovar alteração" })).toBeNull();
  });

  it("explica ao respondente que a supervisão escreve e ele responde no mesmo espaço", () => {
    render(
      <ConfirmProvider>
        <PendingDecisionsSection
          items={[]}
          role="respondent"
          loading={false}
          onDeadlineUpdated={vi.fn()}
          onNoteUpdated={vi.fn()}
        />
      </ConfirmProvider>,
    );
    expect(screen.getByRole("heading", { name: "Conversa com a supervisão" })).toBeTruthy();
    expect(screen.getByText(/Você responde neste mesmo espaço/)).toBeTruthy();
    expect(screen.getByText("Não há ajuste para fazer nesta ação.")).toBeTruthy();
    expect(screen.queryByText("Exemplo de como a conversa aparece")).toBeNull();
    expect(screen.queryByText("Nenhuma pendência para esta ação.")).toBeNull();
  });
});

describe("MonitoringComposer", () => {
  it("associa o registro à ação monitorada, sem escopo geral", () => {
    render(
      <MonitoringComposer
        recommendationId="rec-1"
        plan={plan()}
        openRequestActionIds={new Set()}
        onCreated={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Registrar acompanhamento" })).toBeTruthy();
    expect(screen.queryByLabelText("Registro")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Registrar acompanhamento" }));
    expect(screen.getByLabelText("Tipo")).toBeTruthy();
    expect(screen.queryByLabelText("Vinculado a")).toBeNull();
    expect(screen.getByRole("button", { name: "Publicar acompanhamento" })).toBeTruthy();
  });

  it("oferece só comentário, solicitação de ajuste e decisão", () => {
    render(
      <MonitoringComposer
        recommendationId="rec-1"
        plan={plan()}
        openRequestActionIds={new Set()}
        onCreated={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Registrar acompanhamento" }));
    const typeSelect = screen.getByLabelText("Tipo");
    expect(typeSelect.textContent).toContain("Comentário");
    expect(typeSelect.textContent).toContain("Solicitação de ajuste");
    expect(typeSelect.textContent).toContain("Decisão / aceite");
    expect(typeSelect.textContent).not.toContain("Parecer / orientação");
    expect(typeSelect.textContent).not.toContain("Pendência");
    expect(typeSelect.textContent).not.toContain("Encaminhamento");
  });

  it("permite o aceite sem comprovação, que permanece opcional", () => {
    render(
      <MonitoringComposer
        recommendationId="rec-1"
        plan={plan({ status: "completed", progressPercentage: 100, documents: [] })}
        openRequestActionIds={new Set()}
        onCreated={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Registrar acompanhamento" }));
    fireEvent.change(screen.getByLabelText("Tipo"), { target: { value: "approval" } });
    fireEvent.change(screen.getByLabelText("Registro"), { target: { value: "Execução aceita." } });

    expect(
      screen.queryByText(
        "Adicione ao menos uma comprovação válida da revisão atual antes de registrar o aceite.",
      ),
    ).toBeNull();
    expect(
      (screen.getByRole("button", { name: "Publicar acompanhamento" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it("mantém o aceite bloqueado enquanto verifica pendências abertas", () => {
    render(
      <MonitoringComposer
        recommendationId="rec-1"
        plan={plan({
          status: "completed",
          progressPercentage: 100,
          documents: [
            {
              id: "doc-link",
              actionRevision: 1,
              kind: "link",
              title: "Publicação institucional",
              externalLink: "https://example.gov.br/comprovacao",
              originalFilename: null,
              mimeType: null,
              sizeBytes: null,
              fileValidationStatus: "not_applicable",
              validatedAt: null,
              createdAt: "2026-08-21T12:00:00Z",
              isCurrentRevision: true,
            },
          ],
        })}
        openRequestActionIds={new Set()}
        checkingOpenRequests
        onCreated={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Registrar acompanhamento" }));
    fireEvent.change(screen.getByLabelText("Tipo"), { target: { value: "approval" } });
    expect(
      screen.getByText(
        "Verificando solicitações e pendências abertas antes de liberar o aceite.",
      ),
    ).toBeTruthy();
  });
});

describe("RecentActivitySection", () => {
  it("mostra o histórico da ação na tabela institucional", () => {
    render(
      <RecentActivitySection
        items={[
          progressUpdateToHistoryEntry({
            id: "pg-1",
            previousPercentage: 7,
            newPercentage: 9,
            previousStatus: "in_progress",
            newStatus: "in_progress",
            description: null,
            createdAt: "2026-08-11T12:00:00Z",
            createdByName: "Flávio Henrique dos Santos Lima",
          }),
          progressUpdateToHistoryEntry({
            id: "pg-2",
            previousPercentage: 13,
            newPercentage: 15,
            previousStatus: "in_progress",
            newStatus: "in_progress",
            description: "adasd",
            createdAt: "2026-08-13T15:48:00Z",
            createdByName: "Flávio Henrique dos Santos Lima",
          }),
        ]}
        loading={false}
      />,
    );
    expect(screen.getByRole("heading", { name: "Histórico da ação" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Data" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Situação" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Progresso" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Atualização" })).toBeTruthy();
    expect(screen.getByText("7% → 9%")).toBeTruthy();
    expect(screen.getByText("adasd")).toBeTruthy();
    expect(screen.getByText("Progresso atualizado para 9%")).toBeTruthy();
    expect(screen.getAllByText("Em andamento").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Flávio Henrique dos Santos Lima").length).toBe(2);
    expect(screen.queryByRole("link", { name: "Ver histórico completo da ação" })).toBeNull();
  });
});

describe("ExecutionProofsSection", () => {
  it("resume as comprovações da revisão atual", () => {
    render(
      <ExecutionProofsSection
        plan={plan({
          documents: [
            {
              id: "doc-1",
              actionRevision: 1,
              kind: "file",
              title: "Ofício de publicação",
              externalLink: null,
              originalFilename: "oficio.pdf",
              mimeType: "application/pdf",
              sizeBytes: 2048,
              fileValidationStatus: "rejected",
              validatedAt: "2026-08-13T10:00:00Z",
              createdAt: "2026-08-13T10:00:00Z",
              isCurrentRevision: true,
            },
          ],
        })}
        consultHref="/admin/plano-acao/rec-1/acoes?action=plan-1&panel=evidence"
      />,
    );
    expect(screen.getByRole("heading", { name: "Comprovações da execução" })).toBeTruthy();
    expect(screen.getByText("1 documento")).toBeTruthy();
    expect(screen.getByText("Ofício de publicação")).toBeTruthy();
    expect(screen.getByText("Formato rejeitado")).toBeTruthy();
    expect(screen.getByText(/PDF ·/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Visualizar Ofício de publicação" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Baixar Ofício de publicação" })).toBeNull();
    expect(screen.getByRole("link", { name: "Consultar comprovações" })).toBeTruthy();
  });

  it("mostra o arquivo anexado para consulta, inclusive de revisão anterior", () => {
    render(
      <ExecutionProofsSection
        plan={plan({
          documents: [
            {
              id: "doc-arquivo",
              actionRevision: 1,
              kind: "file",
              title: "Relatório de publicação",
              externalLink: null,
              originalFilename: "relatorio.pdf",
              mimeType: "application/pdf",
              sizeBytes: 4096,
              fileValidationStatus: "valid",
              validatedAt: "2026-08-13T10:00:00Z",
              createdAt: "2026-08-13T10:00:00Z",
              isCurrentRevision: false,
            },
          ],
        })}
        consultHref={null}
      />,
    );

    expect(screen.getByText("Relatório de publicação")).toBeTruthy();
    expect(screen.getByText("PDF · 13/08/2026")).toBeTruthy();
    expect(screen.getByText("Formato validado")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Opções de Relatório de publicação" }));
    expect(screen.getByRole("menuitem", { name: "Visualizar Relatório de publicação" }).getAttribute("href")).toBe(
      "/api/action-plan-documents/doc-arquivo/file",
    );
    expect(screen.getByRole("menuitem", { name: "Baixar Relatório de publicação" }).getAttribute("href")).toBe(
      "/api/action-plan-documents/doc-arquivo/file?download=1",
    );
    expect(screen.queryByText("Nenhuma comprovação anexada nesta ação.")).toBeNull();
  });

  it("mostra o arquivo gravado na ação mesmo quando o resumo veio sem documentos", async () => {
    vi.mocked(listRespondentActionPlanDocuments).mockResolvedValueOnce([
      {
        id: "doc-salvo",
        actionRevision: 1,
        kind: "file",
        title: "Anexo da execução",
        externalLink: null,
        originalFilename: "anexo.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1024,
        fileValidationStatus: "valid",
        validatedAt: "2026-08-13T10:00:00Z",
        createdAt: "2026-08-13T10:00:00Z",
        isCurrentRevision: true,
      },
    ]);

    render(
      <ExecutionProofsSection
        plan={plan({ documents: [] })}
        consultHref={null}
        role="respondent"
      />,
    );

    expect(await screen.findByText("Anexo da execução")).toBeTruthy();
    expect(screen.getByText("PDF · 13/08/2026")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Opções de Anexo da execução" }));
    expect(screen.getByRole("menuitem", { name: "Visualizar Anexo da execução" }).getAttribute("href")).toBe(
      "/api/action-plan-documents/doc-salvo/file",
    );
    expect(screen.getByRole("menuitem", { name: "Baixar Anexo da execução" }).getAttribute("href")).toBe(
      "/api/action-plan-documents/doc-salvo/file?download=1",
    );
  });
});

describe("AuditHistorySection", () => {
  it("mantém a auditoria técnica recolhida por padrão", () => {
    render(
      <AuditHistorySection
        items={[]}
        loading={false}
        error={null}
        total={0}
        offset={0}
        pageSize={20}
        hasMore={false}
        onRetry={vi.fn()}
        onPrevious={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Ver auditoria da ação" })).toBeTruthy();
    expect(screen.queryByText("Nenhuma alteração registrada nesta ação ainda.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver auditoria da ação" }));
    expect(screen.getByText("Nenhuma alteração registrada nesta ação ainda.")).toBeTruthy();
  });
});
