// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ActionPlanAction } from "@/features/improvement-management/action-plans/domain-model";
import type { SupervisionNoteEntry } from "@/features/improvement-management/action-plans/types";
import { CorrectActionForm } from "./correct-action-form";

const correctRespondentAction = vi.fn();

vi.mock("@/features/improvement-management/action-plans/client", () => ({
  correctRespondentAction: (...args: unknown[]) => correctRespondentAction(...args),
  addActionPlanDocumentFile: vi.fn(),
  addActionPlanDocumentLink: vi.fn(),
  removeActionPlanDocument: vi.fn(),
}));

vi.mock("@/infrastructure/notifications/notify", () => ({
  notify: { success: vi.fn(), error: vi.fn() },
  describeError: (_error: unknown, fallback: string) => fallback,
}));

afterEach(() => {
  cleanup();
  correctRespondentAction.mockReset();
});

const plan: ActionPlanAction = {
  id: "22222222-2222-4222-8222-222222222222",
  actionText: "Plano estratégico já instituído.",
  startDate: "2026-04-01",
  dueDate: "2026-12-13",
  responsibleSector: "NUPLAN",
  responsibleUserId: "55555555-5555-4555-8555-555555555555",
  responsibleName: "Tarciana Gurgel de Freitas",
  progressPercentage: 40,
  status: "in_progress",
  observations: null,
  updatedAt: "2026-12-11T12:00:00.000Z",
  revision: 3,
  documents: [],
  slaLabel: "ok",
};

const note: SupervisionNoteEntry = {
  id: "note-1",
  recommendationId: "11111111-1111-4111-8111-111111111111",
  actionPlanId: plan.id,
  actionRevision: 3,
  actionSnapshot: {},
  actionLabel: plan.actionText,
  noteType: "adjustment_request",
  lifecycleStatus: "open",
  body: "Há necessidade de publicação interna de norma instituindo o Plano Estratégico da Organização.",
  responseBody: null,
  respondedBy: null,
  respondedByName: null,
  respondedAt: null,
  resolutionBody: null,
  resolvedBy: null,
  resolvedByName: null,
  resolvedAt: null,
  createdAt: "2026-12-11T12:42:00.000Z",
  authorId: "admin-1",
  authorName: "Maurício",
  authorRole: "admin",
};

describe("CorrectActionForm", () => {
  it("envia dados, andamento e descrição num único comando", async () => {
    correctRespondentAction.mockResolvedValue({
      planId: plan.id,
      mode: "updated",
      revision: 4,
    });
    const onSaved = vi.fn().mockResolvedValue(undefined);

    render(
      <CorrectActionForm
        plan={plan}
        recommendationId={note.recommendationId}
        actionLabel="Ação A1"
        guidance={{ state: "ready", notes: [note] }}
        responsibleMembers={[
          {
            userId: plan.responsibleUserId!,
            name: "Tarciana Gurgel de Freitas",
            email: "tarciana@org.test",
          },
        ]}
        onSaved={onSaved}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "Corrigir ação A1" })).toBeTruthy();
    expect(screen.getByText("Ajuste pendente")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Editar dados" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Atualizar andamento" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Salvar dados" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Salvar atualização" })).toBeNull();
    expect(
      screen.getByRole("region", { name: "Orientação da supervisão" }).textContent,
    ).toContain(note.body);

    fireEvent.change(screen.getByRole("slider"), { target: { value: "25" } });
    fireEvent.change(screen.getByRole("textbox", { name: /O que foi corrigido/ }), {
      target: { value: "Norma interna publicada e plano institucionalizado." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar correção" }));

    await waitFor(() => {
      expect(correctRespondentAction).toHaveBeenCalledTimes(1);
    });
    expect(correctRespondentAction).toHaveBeenCalledWith({
      intent: "correct_action",
      planId: plan.id,
      recommendationId: note.recommendationId,
      expectedRevision: 3,
      actionText: plan.actionText,
      responsibleSector: "NUPLAN",
      responsibleUserId: plan.responsibleUserId,
      progressPercentage: 25,
      correctionDescription: "Norma interna publicada e plano institucionalizado.",
      supervisionNoteIds: ["note-1"],
    });
    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledTimes(1);
    });
  });
});
