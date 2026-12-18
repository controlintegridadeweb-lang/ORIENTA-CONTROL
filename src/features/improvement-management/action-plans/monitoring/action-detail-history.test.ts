import { describe, expect, it } from "vitest";
import type { ActionPlanAuditEntry, ActionPlanProgressUpdate } from "@/features/improvement-management/action-plans/types";
import {
  buildActionHistory,
  detailUpdatesMissingFromProgressHistory,
  progressDisplayHeldAtZero,
  progressNotRestoredAfterAttendance,
} from "./action-detail-history";
import type { ActionPlanDeadlineChangeRequest, SupervisionNoteEntry } from "@/features/improvement-management/action-plans/types";

function entry(over: Partial<ActionPlanAuditEntry> = {}): ActionPlanAuditEntry {
  return {
    id: "audit-1",
    eventType: "UPDATE",
    createdAt: "2026-12-16T16:36:19.382Z",
    actorId: "user-1",
    actorName: "Tarciana Gurgel de Freitas",
    oldValue: {
      status: "done",
      progress_percentage: 100,
      action_text: "A Fundase possui plano e cronograma para as ações ambientais, conforme anexos.",
    },
    newValue: {
      status: "done",
      progress_percentage: 100,
      action_text:
        "A Fundase possui plano e cronograma para as ações ambientais, conforme anexos. Ação: aprovação pela gestão da organização dos referidos planos de gestão e de trabalho da A3P.",
    },
    ...over,
  };
}

describe("detailUpdatesMissingFromProgressHistory", () => {
  it("traz a edição do texto que não alterou progresso nem situação", () => {
    const [item] = detailUpdatesMissingFromProgressHistory([entry()]);
    expect(item?.newStatus).toBe("completed");
    expect(item?.situation).toBe("Descrição atualizada");
    expect(item?.newPercentage).toBe(100);
    expect(item?.description).toContain("aprovação pela gestão da organização");
    expect(item?.createdByName).toBe("Tarciana Gurgel de Freitas");
  });

  it("reúne texto e prazo numa situação só", () => {
    const [item] = detailUpdatesMissingFromProgressHistory([
      entry({
        oldValue: {
          status: "done",
          progress_percentage: 100,
          action_text: "Texto anterior.",
          due_date: "2026-12-27",
        },
        newValue: {
          status: "done",
          progress_percentage: 100,
          action_text: "Texto novo.",
          due_date: "2027-01-15",
        },
      }),
    ]);
    expect(item?.situation).toBe("Dados da ação atualizados");
    expect(item?.description).toContain("Descrição atualizada para: Texto novo.");
    expect(item?.description).toContain("Prazo atualizado para:");
  });

  it("ignora a conclusão, porque ela já entra pelo histórico de progresso", () => {
    const items = detailUpdatesMissingFromProgressHistory([
      entry({
        oldValue: { status: "todo", progress_percentage: 0, action_text: "Ação" },
        newValue: { status: "done", progress_percentage: 100, action_text: "Ação" },
      }),
    ]);
    expect(items).toEqual([]);
  });

  it("ignora o cadastro da ação", () => {
    expect(
      detailUpdatesMissingFromProgressHistory([
        entry({ eventType: "INSERT", oldValue: null }),
      ]),
    ).toEqual([]);
  });
});

function note(over: Partial<SupervisionNoteEntry> = {}): SupervisionNoteEntry {
  return {
    id: "note-1",
    recommendationId: "rec-1",
    actionPlanId: "plan-1",
    actionRevision: 2,
    actionSnapshot: {},
    actionLabel: "Ação",
    noteType: "comment",
    lifecycleStatus: "recorded",
    body: "Acompanhar a publicação dos planos.",
    responseBody: null,
    respondedBy: null,
    respondedByName: null,
    respondedAt: null,
    resolutionBody: null,
    resolvedBy: null,
    resolvedByName: null,
    resolvedAt: null,
    createdAt: "2026-12-14T13:38:00.000Z",
    authorId: "admin-1",
    authorName: "Mauricio",
    authorRole: "admin",
    ...over,
  };
}

function deadline(over: Partial<ActionPlanDeadlineChangeRequest> = {}): ActionPlanDeadlineChangeRequest {
  return {
    id: "deadline-1",
    actionPlanId: "plan-1",
    recommendationId: "rec-1",
    organizationId: "org-1",
    actionRevision: 2,
    changeTarget: "due_date",
    previousDueDate: "2026-12-27",
    requestedDueDate: "2027-01-15",
    previousStartDate: null,
    requestedStartDate: null,
    reason: "A publicação depende da gestão.",
    status: "approved",
    requestedBy: "user-1",
    requestedByName: "Tarciana Gurgel de Freitas",
    requestedAt: "2026-12-10T12:00:00.000Z",
    decidedBy: "admin-1",
    decidedByName: "Mauricio",
    decidedAt: "2026-12-11T12:00:00.000Z",
    decisionReason: "Prazo compatível com a publicação.",
    appliedActionRevision: 3,
    ...over,
  };
}

describe("buildActionHistory", () => {
  it("ordena a edição do texto, o comentário, o ajuste e o aceite com o andamento", () => {
    const progress: ActionPlanProgressUpdate = {
      id: "progress-1",
      previousPercentage: 0,
      newPercentage: 100,
      previousStatus: "not_started",
      newStatus: "completed",
      description: "Recomendação atendida.",
      createdAt: "2026-11-27T12:59:50.581Z",
      createdByName: "Tarciana Gurgel de Freitas",
    };
    const items = buildActionHistory({
      progressUpdates: [progress],
      detailAuditEntries: [entry()],
      notes: [
        note(),
        note({
          id: "note-2",
          noteType: "adjustment_request",
          lifecycleStatus: "acknowledged",
          body: "Incluir a aprovação da gestão.",
          createdAt: "2026-12-15T12:00:00.000Z",
          responseBody: "Texto da ação corrigido.",
          respondedAt: "2026-12-16T12:00:00.000Z",
          respondedByName: "Tarciana Gurgel de Freitas",
        }),
        note({
          id: "note-3",
          noteType: "approval",
          lifecycleStatus: "effective",
          body: "Comprovado o atendimento à recomendação.",
          createdAt: "2026-12-17T13:38:00.000Z",
        }),
      ],
      deadlineRequests: [deadline()],
    });

    expect(items.map((item) => item.situation)).toEqual([
      "Decisão / aceite",
      "Descrição atualizada",
      "Resposta do órgão",
      "Ajuste solicitado",
      "Comentário",
      "Alteração aprovada",
      "Alteração do final",
      "Concluída",
    ]);
    expect(items[0]?.update).toBe("Comprovado o atendimento à recomendação.");
    expect(items[0]?.progress).toBe("0%");
    expect(items[0]?.authorName).toBe("Mauricio");
    expect(items.find((item) => item.id === "progress-1")?.progress).toBe("0% → 100%");
    expect(items.find((item) => item.id === "note-2")?.progress).toBe("100% → 0%");
    expect(items[1]?.progress).toBe("0%");
    expect(items[1]?.update).toContain("Descrição atualizada para:");
    expect(items[1]?.update).toContain("aprovação pela gestão da organização");
    expect(items.find((item) => item.id === "note-2:response")?.progress).toBe("0%");
    expect(items.find((item) => item.id === "note-2:response")?.update).toBe(
      "Texto da ação corrigido.",
    );
    expect(items.find((item) => item.id === "note-1")?.progress).toBe("100%");
  });

  it("devolve o percentual gravado quando o ajuste é considerado atendido", () => {
    const items = buildActionHistory({
      progressUpdates: [
        {
          id: "progress-1",
          previousPercentage: 0,
          newPercentage: 100,
          previousStatus: "not_started",
          newStatus: "completed",
          description: "Recomendação atendida.",
          createdAt: "2026-11-27T12:59:50.581Z",
          createdByName: "Tarciana Gurgel de Freitas",
        },
        {
          id: "progress-2",
          previousPercentage: 100,
          newPercentage: 40,
          previousStatus: "completed",
          newStatus: "in_progress",
          description: "Revisão após o ajuste.",
          createdAt: "2026-12-16T15:00:00.000Z",
          createdByName: "Tarciana Gurgel de Freitas",
        },
      ],
      detailAuditEntries: [],
      notes: [
        note({
          id: "note-pending",
          noteType: "adjustment_request",
          lifecycleStatus: "resolved",
          body: "Comprovar a prática.",
          createdAt: "2026-12-11T12:00:00.000Z",
          responseBody: "Comprovação anexada.",
          respondedAt: "2026-12-16T12:00:00.000Z",
          respondedByName: "Tarciana Gurgel de Freitas",
          resolutionBody: "Ajuste aceito.",
          resolvedAt: "2026-12-18T12:00:00.000Z",
          resolvedByName: "Mauricio",
        }),
        note({
          id: "note-later",
          body: "Segue acompanhada.",
          createdAt: "2026-12-19T12:00:00.000Z",
        }),
      ],
      deadlineRequests: [],
    });

    expect(items.find((item) => item.id === "note-pending")?.progress).toBe("100% → 0%");
    expect(items.find((item) => item.id === "note-pending:response")?.progress).toBe("0%");
    expect(items.find((item) => item.id === "progress-2")?.progress).toBe("0% → 40%");
    expect(items.find((item) => item.id === "progress-2")?.update).toBe("Revisão após o ajuste.");
    expect(items.find((item) => item.id === "note-pending:resolution")?.situation).toBe("Ajuste atendido");
    expect(items.find((item) => item.id === "note-pending:resolution")?.progress).toBe("40%");
    expect(items.find((item) => item.id === "note-later")?.progress).toBe("40%");
    expect(
      progressNotRestoredAfterAttendance({
        notes: [
          note({
            id: "note-pending",
            noteType: "adjustment_request",
            lifecycleStatus: "resolved",
            createdAt: "2026-12-11T12:00:00.000Z",
            resolvedAt: "2026-12-18T12:00:00.000Z",
          }),
        ],
        progressUpdates: [
          {
            id: "progress-2",
            previousPercentage: 100,
            newPercentage: 40,
            previousStatus: "completed",
            newStatus: "in_progress",
            description: "Revisão após o ajuste.",
            createdAt: "2026-12-16T15:00:00.000Z",
            createdByName: "Tarciana Gurgel de Freitas",
          },
        ],
      }),
    ).toBe(false);
  });

  it("não devolve 100% quando o ajuste é considerado atendido sem nova gravação", () => {
    const items = buildActionHistory({
      progressUpdates: [
        {
          id: "progress-1",
          previousPercentage: 0,
          newPercentage: 100,
          previousStatus: "not_started",
          newStatus: "completed",
          description: "Recomendação atendida.",
          createdAt: "2026-11-27T12:59:50.581Z",
          createdByName: "Tarciana Gurgel de Freitas",
        },
      ],
      detailAuditEntries: [],
      notes: [
        note({
          id: "note-pending",
          noteType: "adjustment_request",
          lifecycleStatus: "resolved",
          body: "Comprovar a prática.",
          createdAt: "2026-12-11T12:00:00.000Z",
          resolutionBody: "Ajuste aceito.",
          resolvedAt: "2026-12-18T12:00:00.000Z",
          resolvedByName: "Mauricio",
        }),
        note({
          id: "note-later",
          body: "Segue acompanhada.",
          createdAt: "2026-12-19T12:00:00.000Z",
        }),
      ],
      deadlineRequests: [],
    });

    expect(items.find((item) => item.id === "note-pending")?.progress).toBe("100% → 0%");
    expect(items.find((item) => item.id === "note-pending:resolution")?.situation).toBe(
      "Ajuste atendido",
    );
    expect(items.find((item) => item.id === "note-pending:resolution")?.progress).toBe("0%");
    expect(items.find((item) => item.id === "note-later")?.progress).toBe("0%");
    expect(
      progressNotRestoredAfterAttendance({
        notes: [
          note({
            id: "note-pending",
            noteType: "adjustment_request",
            lifecycleStatus: "resolved",
            createdAt: "2026-12-11T12:00:00.000Z",
            resolvedAt: "2026-12-18T12:00:00.000Z",
          }),
        ],
        progressUpdates: [
          {
            id: "progress-1",
            previousPercentage: 0,
            newPercentage: 100,
            previousStatus: "not_started",
            newStatus: "completed",
            description: "Recomendação atendida.",
            createdAt: "2026-11-27T12:59:50.581Z",
            createdByName: "Tarciana Gurgel de Freitas",
          },
        ],
      }),
    ).toBe(true);
  });

  it("não trata a resposta com o mesmo percentual como gravação nova", () => {
    const sources = {
      notes: [
        note({
          id: "note-pending",
          noteType: "adjustment_request",
          lifecycleStatus: "resolved",
          createdAt: "2026-12-11T12:00:00.000Z",
          resolvedAt: "2026-12-18T12:00:00.000Z",
          resolutionBody: "Ajuste aceito.",
          resolvedByName: "Mauricio",
        }),
      ],
      progressUpdates: [
        {
          id: "progress-same",
          previousPercentage: 100,
          newPercentage: 100,
          previousStatus: "completed" as const,
          newStatus: "completed" as const,
          description: "Resposta do órgão sem alterar o percentual.",
          createdAt: "2026-12-16T15:00:00.000Z",
          createdByName: "Tarciana Gurgel de Freitas",
        },
      ],
    };
    const items = buildActionHistory({
      ...sources,
      detailAuditEntries: [],
      deadlineRequests: [],
    });

    expect(items.find((item) => item.id === "note-pending:resolution")?.progress).toBe("0%");
    expect(progressNotRestoredAfterAttendance(sources)).toBe(true);
  });

  it("mantém 0% quando a supervisão encerra o ajuste para pedir outro", () => {
    const items = buildActionHistory({
      progressUpdates: [
        {
          id: "progress-1",
          previousPercentage: 0,
          newPercentage: 100,
          previousStatus: "not_started",
          newStatus: "completed",
          description: "Recomendação atendida.",
          createdAt: "2026-11-27T12:59:50.581Z",
          createdByName: "Tarciana Gurgel de Freitas",
        },
      ],
      detailAuditEntries: [entry()],
      notes: [
        note({
          id: "note-pending",
          noteType: "adjustment_request",
          lifecycleStatus: "cancelled",
          body: "Comprovar a prática.",
          createdAt: "2026-12-11T12:00:00.000Z",
          responseBody: "Comprovação anexada.",
          respondedAt: "2026-12-16T12:00:00.000Z",
          respondedByName: "Tarciana Gurgel de Freitas",
          resolutionBody:
            "Considerando que a organização já iniciou a implementação, recomenda-se atualizar o percentual.",
          resolvedAt: "2026-12-17T13:36:44.970Z",
          resolvedByName: "Mauricio",
        }),
        note({
          id: "note-later",
          body: "Segue acompanhada.",
          createdAt: "2026-12-17T18:00:00.000Z",
        }),
      ],
      deadlineRequests: [],
    });

    const closing = items.find((item) => item.id === "note-pending:resolution");
    expect(closing?.situation).toBe("Novo ajuste solicitado");
    expect(closing?.progress).toBe("0%");
    expect(closing?.update).toContain("recomenda-se atualizar o percentual");
    expect(items.find((item) => item.id === "audit-1")?.progress).toBe("0%");
    expect(items.find((item) => item.id === "note-later")?.progress).toBe("0%");
    expect(
      progressDisplayHeldAtZero({
        notes: [
          note({
            id: "note-pending",
            noteType: "adjustment_request",
            lifecycleStatus: "cancelled",
            resolvedAt: "2026-12-17T13:36:44.970Z",
          }),
        ],
        progressUpdates: [
          {
            id: "progress-1",
            previousPercentage: 0,
            newPercentage: 100,
            previousStatus: "not_started",
            newStatus: "completed",
            description: "Recomendação atendida.",
            createdAt: "2026-11-27T12:59:50.581Z",
            createdByName: "Tarciana Gurgel de Freitas",
          },
        ],
      }),
    ).toBe(true);
  });

  it("não repete o texto do novo ajuste que a decisão já registrou", () => {
    const resolution =
      "Considerando que a organização já iniciou a implementação, recomenda-se atualizar o percentual.";
    const items = buildActionHistory({
      progressUpdates: [],
      detailAuditEntries: [],
      notes: [
        note({
          id: "note-pending",
          noteType: "adjustment_request",
          lifecycleStatus: "cancelled",
          body: "Comprovar a prática.",
          createdAt: "2026-12-11T12:00:00.000Z",
          resolutionBody: resolution,
          resolvedAt: "2026-12-17T13:36:44.970Z",
          resolvedByName: "Mauricio",
        }),
        note({
          id: "note-reopened",
          noteType: "adjustment_request",
          lifecycleStatus: "open",
          body: resolution,
          createdAt: "2026-12-17T13:36:45.970Z",
          authorName: "Mauricio",
        }),
      ],
      deadlineRequests: [],
    });

    expect(items.filter((item) => item.update === resolution)).toHaveLength(1);
    expect(items.find((item) => item.update === resolution)?.situation).toBe("Novo ajuste solicitado");
    expect(items.find((item) => item.id === "note-pending")?.situation).toBe("Ajuste solicitado");
    expect(items.find((item) => item.id === "note-reopened")).toBeUndefined();
  });

  it("mantém o aceite anterior com o nome atual e o texto original", () => {
    const [item] = buildActionHistory({
      progressUpdates: [],
      detailAuditEntries: [],
      notes: [note({ noteType: "approval", lifecycleStatus: "superseded", body: "Aceite anterior." })],
      deadlineRequests: [],
    });
    expect(item?.situation).toBe("Decisão / aceite");
    expect(item?.progress).toBe("—");
    expect(item?.update).toBe("Aceite anterior.");
  });
});
