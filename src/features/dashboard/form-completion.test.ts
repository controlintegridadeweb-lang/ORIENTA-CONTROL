import { describe, expect, it, vi } from "vitest";
import {
  COMPLETED_FORM_RESPONDENT_STATUSES,
  countOrganizationsThatCompletedForm,
  formCompletionSummary,
  listDashboardFormChoices,
  listDashboardOrganizationChoices,
} from "./form-completion";

function queryBuilder(result: { data?: unknown; count?: number | null; error?: unknown }) {
  const calls: { method: string; args: unknown[] }[] = [];
  const builder = {
    select(...args: unknown[]) {
      calls.push({ method: "select", args });
      return builder;
    },
    eq(...args: unknown[]) {
      calls.push({ method: "eq", args });
      return builder;
    },
    in(...args: unknown[]) {
      calls.push({ method: "in", args });
      return builder;
    },
    order(...args: unknown[]) {
      calls.push({ method: "order", args });
      return builder;
    },
    range(...args: unknown[]) {
      calls.push({ method: "range", args });
      return builder;
    },
    then(
      onFulfilled: (value: typeof result) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) {
      return Promise.resolve(result).then(onFulfilled, onRejected);
    },
  };
  return { builder, calls };
}

describe("countOrganizationsThatCompletedForm", () => {
  it("conta órgãos distintos e continua a página seguinte", async () => {
    const pages = [
      {
        data: [
          { organization_id: "org-a", cycle_id: "1" },
          { organization_id: "org-a", cycle_id: "2" },
        ],
        error: null,
      },
      {
        data: [{ organization_id: "org-b", cycle_id: "3" }],
        error: null,
      },
    ];
    let call = 0;
    const from = vi.fn(() => {
      const page = pages[call] ?? { data: [], error: null };
      call += 1;
      return queryBuilder(page).builder;
    });

    await expect(
      countOrganizationsThatCompletedForm({ from } as never, { formId: "form-1" }, 2),
    ).resolves.toBe(2);
    expect(from).toHaveBeenCalledTimes(2);
    expect(from).toHaveBeenCalledWith("form_answer_cycle_read_model");
  });

  it("filtra o formulário e os status de conclusão", async () => {
    const { builder, calls } = queryBuilder({ data: [], error: null });
    const from = vi.fn(() => builder);

    await countOrganizationsThatCompletedForm({ from } as never, { formId: "form-9" }, 10);

    expect(calls).toEqual(
      expect.arrayContaining([
        { method: "in", args: ["respondent_status", [...COMPLETED_FORM_RESPONDENT_STATUSES]] },
        { method: "eq", args: ["form_id", "form-9"] },
      ]),
    );
  });

  it("com um órgão selecionado devolve 1 se houver ciclo concluído", async () => {
    const { builder, calls } = queryBuilder({ count: 3, error: null });
    const from = vi.fn(() => builder);

    await expect(
      countOrganizationsThatCompletedForm(
        { from } as never,
        { organizationId: "org-1", formId: "form-1" },
      ),
    ).resolves.toBe(1);
    expect(calls).toEqual(
      expect.arrayContaining([
        { method: "eq", args: ["organization_id", "org-1"] },
        { method: "eq", args: ["form_id", "form-1"] },
      ]),
    );
  });

  it("com um órgão sem formulário concluído devolve 0", async () => {
    const { builder } = queryBuilder({ count: 0, error: null });
    await expect(
      countOrganizationsThatCompletedForm(
        { from: () => builder } as never,
        { organizationId: "org-1" },
      ),
    ).resolves.toBe(0);
  });

  it("não trata falha da contagem como zero", async () => {
    const { builder } = queryBuilder({ count: null, error: null });
    await expect(
      countOrganizationsThatCompletedForm(
        { from: () => builder } as never,
        { organizationId: "org-1" },
      ),
    ).rejects.toThrow(/contagem ausente/i);
  });

  it("propaga erro do banco", async () => {
    const { builder } = queryBuilder({ data: null, error: { message: "denied" } });
    await expect(
      countOrganizationsThatCompletedForm({ from: () => builder } as never, {}, 10),
    ).rejects.toEqual({ message: "denied" });
  });
});

describe("listagens do seletor", () => {
  it("junta páginas de formulários e distingue nomes repetidos", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: [{ id: "b", name: "Diagnóstico", version: 2, total_count: 2 }],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{ id: "a", name: "Diagnóstico", version: 1, total_count: 2 }],
        error: null,
      });

    await expect(listDashboardFormChoices({ rpc } as never, 1)).resolves.toEqual([
      { id: "a", label: "Diagnóstico (versão 1)" },
      { id: "b", label: "Diagnóstico (versão 2)" },
    ]);
    expect(rpc).toHaveBeenNthCalledWith(1, "list_forms_page", {
      p_state: undefined,
      p_search: undefined,
      p_limit: 1,
      p_offset: 0,
    });
    expect(rpc).toHaveBeenNthCalledWith(2, "list_forms_page", {
      p_state: undefined,
      p_search: undefined,
      p_limit: 1,
      p_offset: 1,
    });
  });

  it("lista órgãos em ordem alfabética", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [
        { id: "2", name: "Zeta", total_count: 2 },
        { id: "1", name: "Alfa", total_count: 2 },
      ],
      error: null,
    });

    await expect(listDashboardOrganizationChoices({ rpc } as never, 10)).resolves.toEqual([
      { id: "1", label: "Alfa" },
      { id: "2", label: "Zeta" },
    ]);
  });
});

describe("formCompletionSummary", () => {
  it("explica o recorte de todos os órgãos e um formulário", () => {
    expect(
      formCompletionSummary({ count: 4, formLabel: "Integridade", organizationLabel: null }),
    ).toBe("Com este formulário completo, submetido ou em complementação.");
    expect(
      formCompletionSummary({ count: 0, formLabel: "Integridade", organizationLabel: null }),
    ).toBe("Nenhum órgão concluiu este formulário.");
  });

  it("explica quando um órgão específico foi escolhido", () => {
    expect(
      formCompletionSummary({
        count: 1,
        formLabel: "Integridade",
        organizationLabel: "IGARN",
      }),
    ).toBe("Este órgão concluiu o formulário selecionado.");
    expect(
      formCompletionSummary({ count: 0, formLabel: null, organizationLabel: "IGARN" }),
    ).toBe("Este órgão ainda não concluiu um formulário.");
  });
});
