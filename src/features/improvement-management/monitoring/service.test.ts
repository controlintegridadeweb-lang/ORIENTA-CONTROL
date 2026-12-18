import { describe, expect, it, vi } from "vitest";
import { AdminMonitoringService } from "./service";

const IDS = {
  recommendation: "11111111-1111-4111-8111-111111111111",
  cycle: "22222222-2222-4222-8222-222222222222",
  form: "33333333-3333-4333-8333-333333333333",
  organization: "44444444-4444-4444-8444-444444444444",
  question: "55555555-5555-4555-8555-555555555555",
  section: "66666666-6666-4666-8666-666666666666",
  axis: "77777777-7777-4777-8777-777777777777",
  plan: "88888888-8888-4888-8888-888888888888",
};

function baseRow() {
  return {
    recommendation_id: IDS.recommendation,
    cycle_id: IDS.cycle,
    cycle_state: "validated",
    period_label: "2026",
    form_id: IDS.form,
    form_name: "Diagnóstico 2026",
    form_version: 1,
    organization_id: IDS.organization,
    organization_name: "Órgão",
    question_id: IDS.question,
    question_prompt: "Critério",
    section_id: IDS.section,
    section_name: "Governança",
    axis_id: IDS.axis,
    axis_name: "Governança",
    recommendation_type: "base",
    recommendation_text: "Implementar controle",
    recommendation_status: "in_action_plan",
    recommendation_created_at: "2026-07-01T12:00:00.000Z",
  };
}

function deadlineLookup(pendingIds: readonly string[]) {
  return {
    from(table: string) {
      if (table !== "action_plan_deadline_change_requests") {
        throw new Error(`Consulta inesperada: ${table}`);
      }
      return {
        select() {
          return {
            eq(column: string, value: string) {
              if (column !== "status" || value !== "pending") {
                throw new Error(`Filtro inesperado: ${column}=${value}`);
              }
              return {
                eq(targetColumn: string, targetValue: string) {
                  if (targetColumn !== "change_target" || targetValue !== "due_date") {
                    throw new Error(`Filtro inesperado: ${targetColumn}=${targetValue}`);
                  }
                  return {
                    in(idColumn: string, ids: string[]) {
                      if (idColumn !== "action_plan_id") {
                        throw new Error(`Filtro inesperado: ${idColumn}`);
                      }
                      return Promise.resolve({
                        data: ids
                          .filter((id) => pendingIds.includes(id))
                          .map((action_plan_id) => ({ action_plan_id })),
                        error: null,
                      });
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };
}

function commonPayload(items: unknown[], summary: Record<string, number>) {
  return {
    items,
    summary,
    total: items.length,
    paginationTotal: items.length,
    scopeTotal: items.length,
    page: 1,
    pageSize: 10,
    totalPages: 1,
    layout: "list",
    selectedCycleLabel: null,
  };
}

describe("AdminMonitoringService", () => {
  it("pagina recomendações diretamente pela RPC e preserva o modelo da interface", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: commonPayload(
        [{
          ...baseRow(),
          action_plans: [{
            id: IDS.plan,
            action_text: "Criar procedimento",
            due_date: "2026-08-01",
            responsible_label: "Controle — Ana",
            progress_percentage: 55,
            status: "doing",
            execution_notes: null,
            updated_at: "2026-07-10T12:00:00.000Z",
            revision: 1,
          }],
        }],
        {
          total: 1,
          withoutPlan: 0,
          withPlan: 1,
          exceptionRequested: 0,
          dismissed: 0,
        },
      ),
      error: null,
    });
    const service = new AdminMonitoringService({ rpc } as never);

    const result = await service.listRecommendations({ page: 1, pageSize: 10 });

    expect(result.items[0]).toMatchObject({
      recommendationId: IDS.recommendation,
      planId: IDS.plan,
      organizationName: "Órgão",
      progress: 55,
    });
    expect(rpc).toHaveBeenCalledWith(
      "get_admin_recommendation_monitoring_page",
      expect.objectContaining({ p_page: 1, p_page_size: 10 }),
    );
  });

  it("calcula exceção e dispensa quando o banco ainda devolve o resumo antigo", async () => {
    const dismissedId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const rows = [
      {
        ...baseRow(),
        recommendation_status: "generated",
        action_plans: [],
      },
      {
        ...baseRow(),
        recommendation_id: dismissedId,
        recommendation_status: "dismissed",
        action_plans: [],
      },
    ];
    const oldSummary = {
      total: 2,
      withoutPlan: 1,
      withPlan: 0,
      inExecution: 0,
      completed: 0,
      overdue: 0,
    };
    const rpc = vi.fn(async () => ({
      data: commonPayload(rows, oldSummary),
      error: null,
    }));
    const service = new AdminMonitoringService({ rpc } as never);

    const result = await service.listRecommendations({
      cardFilter: "dismissed",
      page: 1,
      pageSize: 10,
    });

    expect(result.summary).toMatchObject({
      total: 2,
      withoutPlan: 1,
      dismissed: 1,
      exceptionRequested: 0,
    });
    expect(result.items.map((item) => item.recommendationId)).toEqual([dismissedId]);
    expect(rpc).toHaveBeenCalledWith(
      "get_admin_recommendation_monitoring_page",
      expect.objectContaining({ p_card_filter: null, p_page_size: 100 }),
    );
  });

  it("pagina cada ação do plano no banco sem carregar recomendações fora da página", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: commonPayload(
        [{
          ...baseRow(),
          plan_id: IDS.plan,
          action_text: "Criar procedimento",
          start_date: "2026-07-01",
          due_date: "2026-08-01",
          section_order: 2,
          question_order: 4,
          responsible_label: "Controle — Ana",
          progress_percentage: 55,
          plan_status: "doing",
          execution_notes: null,
          updated_at: "2026-07-10T12:00:00.000Z",
          revision: 1,
          action_count: 2,
        }],
        {
          total: 1,
          inProgress: 1,
          completed: 0,
          overdue: 0,
          withoutResponsible: 0,
          dueSoon: 0,
          highRisk: 0,
          lowProgress: 0,
        },
      ),
      error: null,
    });
    const service = new AdminMonitoringService({
      rpc,
      ...deadlineLookup([IDS.plan]),
    } as never);

    const result = await service.listActionPlans({ page: 1, pageSize: 10 });

    expect(result.items[0]).toMatchObject({
      planId: IDS.plan,
      planStatus: "in_progress",
      responsibleSector: "Controle",
      responsibleName: "Ana",
      totalActionsForRecommendation: 2,
      startDate: "2026-07-01",
      sectionOrder: 2,
      questionOrder: 4,
      pendingDeadlineChangeRequest: true,
    });
    expect(rpc).toHaveBeenCalledWith(
      "get_admin_action_plan_monitoring_page",
      expect.objectContaining({ p_page: 1, p_page_size: 10 }),
    );
  });

  it("filtra solicitação de alteração de prazo quando a função do banco ainda compara só o estado da ação", async () => {
    const otherPlan = "99999999-9999-4999-8999-999999999999";
    const rpc = vi.fn(async (_name: string, args: { p_view: string | null; p_page_size: number }) => {
      if (args.p_view === "deadline_change") {
        return {
          data: commonPayload([], {
            total: 0,
            inProgress: 0,
            completed: 0,
            overdue: 0,
            withoutResponsible: 0,
            dueSoon: 0,
            highRisk: 0,
            lowProgress: 0,
          }),
          error: null,
        };
      }
      return {
        data: commonPayload(
          [
            {
              ...baseRow(),
              plan_id: IDS.plan,
              action_text: "Criar procedimento",
              start_date: "2026-07-01",
              due_date: "2026-08-01",
              section_order: 2,
              question_order: 4,
              responsible_label: "Controle — Ana",
              progress_percentage: 55,
              plan_status: "doing",
              execution_notes: null,
              updated_at: "2026-07-10T12:00:00.000Z",
              revision: 1,
              action_count: 2,
            },
            {
              ...baseRow(),
              recommendation_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
              plan_id: otherPlan,
              action_text: "Outra ação",
              start_date: "2026-07-01",
              due_date: "2026-08-01",
              section_order: 2,
              question_order: 5,
              responsible_label: "Controle — Ana",
              progress_percentage: 10,
              plan_status: "todo",
              execution_notes: null,
              updated_at: "2026-07-10T12:00:00.000Z",
              revision: 1,
              action_count: 1,
            },
          ],
          {
            total: 2,
            inProgress: 2,
            completed: 0,
            overdue: 0,
            withoutResponsible: 0,
            dueSoon: 0,
            highRisk: 0,
            lowProgress: 0,
          },
        ),
        error: null,
      };
    });
    const from = vi.fn(() => ({
      select() {
        return {
          eq() {
            return this;
          },
          range() {
            return Promise.resolve({
              data: [{ action_plan_id: IDS.plan }],
              error: null,
            });
          },
        };
      },
    }));
    const service = new AdminMonitoringService({ rpc, from } as never);

    const result = await service.listActionPlans({ view: "deadline_change", page: 1, pageSize: 10 });

    expect(result.total).toBe(1);
    expect(result.items.map((item) => item.planId)).toEqual([IDS.plan]);
    expect(result.items[0]?.pendingDeadlineChangeRequest).toBe(true);
    expect(rpc).toHaveBeenNthCalledWith(
      2,
      "get_admin_action_plan_monitoring_page",
      expect.objectContaining({ p_view: null, p_card_filter: null, p_page_size: 100 }),
    );
  });

  it("filtra execução aceita pela situação da recomendação quando o banco ainda só compara o estado da ação", async () => {
    const acceptedPlan = "99999999-9999-4999-8999-999999999999";
    const emptySummary = {
      total: 0,
      inProgress: 0,
      completed: 0,
      overdue: 0,
      withoutResponsible: 0,
      dueSoon: 0,
      highRisk: 0,
      lowProgress: 0,
    };
    const rpc = vi.fn(async (_name: string, args: { p_view: string | null }) => {
      if (args.p_view === "execution_accepted") {
        return { data: commonPayload([], emptySummary), error: null };
      }
      return {
        data: commonPayload(
          [
            {
              ...baseRow(),
              plan_id: IDS.plan,
              action_text: "Ação em execução",
              due_date: "2026-08-01",
              responsible_label: "Controle — Ana",
              progress_percentage: 40,
              plan_status: "doing",
              execution_notes: null,
              updated_at: "2026-07-10T12:00:00.000Z",
              revision: 1,
              action_count: 1,
              recommendation_status: "in_action_plan",
            },
            {
              ...baseRow(),
              recommendation_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
              plan_id: acceptedPlan,
              action_text: "Ação aceita",
              due_date: "2026-08-01",
              responsible_label: "Controle — Ana",
              progress_percentage: 100,
              plan_status: "done",
              execution_notes: null,
              updated_at: "2026-07-10T12:00:00.000Z",
              revision: 1,
              action_count: 1,
              recommendation_status: "completed",
            },
          ],
          { ...emptySummary, total: 2, completed: 1 },
        ),
        error: null,
      };
    });
    const service = new AdminMonitoringService({
      rpc,
      ...deadlineLookup([]),
    } as never);

    const result = await service.listActionPlans({
      view: "execution_accepted",
      page: 1,
      pageSize: 10,
    });

    expect(result.total).toBe(1);
    expect(result.items.map((item) => item.planId)).toEqual([acceptedPlan]);
  });

  it("deixa a ação cancelada fora de aguardando aceite e, na seção, devolve a irmã", async () => {
    const cancelledPlan = "99999999-9999-4999-8999-999999999999";
    const siblingPlan = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const emptySummary = {
      total: 0,
      inProgress: 0,
      completed: 0,
      overdue: 0,
      withoutResponsible: 0,
      dueSoon: 0,
      highRisk: 0,
      lowProgress: 0,
    };
    const waiting = {
      ...baseRow(),
      plan_id: IDS.plan,
      action_text: "Ação concluída sem aceite",
      due_date: "2026-08-01",
      responsible_label: "Controle — Ana",
      progress_percentage: 100,
      plan_status: "done",
      execution_notes: null,
      updated_at: "2026-07-10T12:00:00.000Z",
      revision: 1,
      action_count: 1,
      recommendation_status: "awaiting_approval",
    };
    const cancelled = {
      ...waiting,
      plan_id: cancelledPlan,
      action_text: "Ação cancelada",
      plan_status: "cancelled",
      progress_percentage: 0,
    };
    const sibling = {
      ...baseRow(),
      recommendation_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      plan_id: siblingPlan,
      action_text: "Outra ação da seção",
      due_date: "2026-08-01",
      responsible_label: "Controle — Ana",
      progress_percentage: 20,
      plan_status: "doing",
      execution_notes: null,
      updated_at: "2026-07-10T12:00:00.000Z",
      revision: 1,
      action_count: 1,
      recommendation_status: "in_action_plan",
    };
    const rpc = vi.fn(async (_name: string, args: { p_view: string | null }) => {
      if (args.p_view === "awaiting_approval") {
        return { data: commonPayload([], emptySummary), error: null };
      }
      return {
        data: commonPayload([waiting, cancelled, sibling], { ...emptySummary, total: 3 }),
        error: null,
      };
    });
    const service = new AdminMonitoringService({ rpc, ...deadlineLookup([]) } as never);

    const listed = await service.listActionPlans({
      view: "awaiting_approval",
      layout: "list",
      page: 1,
      pageSize: 10,
    });
    const section = await service.listActionPlans({
      view: "awaiting_approval",
      layout: "section",
      page: 1,
      pageSize: 10,
    });

    expect(listed.items.map((item) => item.planId)).toEqual([IDS.plan]);
    expect(section.items.map((item) => item.planId).sort()).toEqual(
      [IDS.plan, cancelledPlan, siblingPlan].sort(),
    );
  });
});
