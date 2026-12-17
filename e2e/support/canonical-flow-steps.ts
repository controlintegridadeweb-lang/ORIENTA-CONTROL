import { expect, type Page, type Response } from "@playwright/test";
import {
  acceptPlatformConfirm,
  clickWithPlatformConfirm,
  E2E,
  expectAdminCycleState,
  futureFortalezaDateTimeInput,
  loginAs,
  logout,
  selectOrganizationInFormAssignments,
} from "../fixtures/orienta";
import { journeyPeriodLabel } from "../fixtures/execution-id";
import { createCompletedActionWithEvidence } from "./canonical-action-plan";
import {
  addQuestion,
  chooseCriterionAnswer,
  expectCriterionSaved,
  expectQuestionBindingReady,
  expectClosureNotifications,
  fetchNotifications,
  fetchWorkbenchPayload,
  typeQuestionPrompt,
} from "./canonical-journey";

const E2E_EVIDENCE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

export type CanonicalJourneyState = {
  cycleId: string;
  formId: string;
  organizationId: string;
  evidenceQuestionId: string;
  recommendationId: string;
  recommendationIds: string[];
  /** Nome único desta execução. A unicidade de `forms.name` permanece a do produto. */
  formName?: string;
  periodLabel?: string;
  /** Interrompe depois da validação, antes de concluir as ações em 100%. */
  stopBeforeActionCompletion?: boolean;
};

export function createCanonicalJourneyState(): CanonicalJourneyState {
  return {
    cycleId: "",
    formId: "",
    organizationId: "",
    evidenceQuestionId: "",
    recommendationId: "",
    recommendationIds: [],
  };
}

async function expectSuccessfulResponse(response: Response, label: string) {
  if (response.ok()) return;
  const body = await response.text();
  expect(
    response.ok(),
    `${label}: HTTP ${response.status()} ${body}`,
  ).toBeTruthy();
}

export async function adminCreatesFormAndOpensCycle(
  page: Page,
  state: CanonicalJourneyState,
) {
  await loginAs(page, "admin");
  await page.goto("/admin/formularios/novo");

  await page.getByLabel("Nome do formulário").fill(state.formName || E2E.formName);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/\/admin\/formularios\/[^/]+\/configuracao\?etapa=2/);

  const section = page.locator("#new-question-section");
  await expect(section).toBeEnabled({ timeout: 30_000 });
  await expect(section).not.toContainText("Carregando seções");
  await expect(section).not.toContainText("Nenhuma seção disponível");
  await section.selectOption({ index: 1 });

  await typeQuestionPrompt(page, E2E.evidenceQuestion);
  await page.getByLabel("Exigir evidência").check();
  await addQuestion(page, E2E.evidenceQuestion);

  await typeQuestionPrompt(page, E2E.recommendationQuestion);
  await addQuestion(page, E2E.recommendationQuestion);

  await typeQuestionPrompt(page, E2E.approvedNaQuestion);
  await addQuestion(page, E2E.approvedNaQuestion);

  await typeQuestionPrompt(page, E2E.rejectedNaQuestion);
  await addQuestion(page, E2E.rejectedNaQuestion);

  for (const prompt of [
    E2E.evidenceQuestion,
    E2E.recommendationQuestion,
    E2E.approvedNaQuestion,
    E2E.rejectedNaQuestion,
  ]) {
    const binding = page.getByTestId("question-binding").filter({ hasText: prompt });
    const header = binding.getByRole("button", { name: prompt });
    if ((await header.getAttribute("aria-expanded")) !== "true") {
      await header.click();
    }
    await expect(header).toHaveAttribute("aria-expanded", "true");
    await expectQuestionBindingReady(binding);
    const recommendationField = binding.getByLabel(/Recomendação-base/);

    const recommendationText = `E2E: executar providência para ${prompt}`;
    await recommendationField.fill(recommendationText);
    await expect(binding.getByText("Recomendação-base configurada.")).toBeVisible();

    await binding.getByRole("button", { name: "Salvar configuração" }).click();
    await expect(binding.getByText("Recomendação-base configurada.")).toBeVisible();
  }

  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/etapa=3/);
  await selectOrganizationInFormAssignments(page, E2E.organizationName);
  await page.getByRole("button", { name: "Salvar seleção" }).click();
  await expect(page.getByText("Seleção de organizações salva.")).toBeVisible();

  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/etapa=4/);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/etapa=5/);
  await expect(page.getByText("Tudo pronto para publicar.")).toBeVisible();
  await page.getByRole("button", { name: "Publicar formulário" }).click();
  await expect(page).toHaveURL(/\/admin\/ciclos\/novo\?.*published=1/);

  state.formId = new URL(page.url()).searchParams.get("formId") ?? "";
  expect(state.formId).toMatch(/^[0-9a-f-]{36}$/i);

  await expect(page.getByRole("status", { name: "Formulário publicado" })).toBeVisible();
  await page.getByLabel("Período").fill(state.periodLabel || journeyPeriodLabel());
  await page.getByRole("radio", { name: /Abrir agora/ }).check();
  await page.getByLabel("Prazo de resposta").fill(futureFortalezaDateTimeInput(30));

  const batchResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/admin/cycles/batch") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: /^Criar e abrir 1 diagnóstico$/ }).click();
  await acceptPlatformConfirm(page, "Criar e abrir");
  const batchResponse = await batchResponsePromise;
  await expectSuccessfulResponse(batchResponse, "criação em lote");
  const batchReport = (await batchResponse.json()) as {
    opened?: Array<{ id: string; organizationId: string }>;
    failed?: Array<{ organizationId: string; message: string }>;
  };
  expect(batchReport.failed ?? []).toEqual([]);
  expect(batchReport.opened).toHaveLength(1);
  state.cycleId = batchReport.opened?.[0]?.id ?? "";
  state.organizationId = batchReport.opened?.[0]?.organizationId ?? "";
  expect(state.cycleId).toMatch(/^[0-9a-f-]{36}$/i);
  expect(state.organizationId).toMatch(/^[0-9a-f-]{36}$/i);

  await expect(
    page.getByRole("status", { name: "Resultado da criação de diagnósticos" }),
  ).toContainText("1 diagnóstico aberto");
  await page.goto(`/admin/ciclos/${state.cycleId}`);
  await expectAdminCycleState(page, /Em preenchimento|Em resposta/);
  await logout(page);
}

export async function respondentSubmitsDiagnostic(
  page: Page,
  state: CanonicalJourneyState,
) {
  expect(state.cycleId).toBeTruthy();
  await loginAs(page, "respondent");
  await page.goto(`/respondente/ciclos/${state.cycleId}`);
  await expect(page.getByText(E2E.evidenceQuestion, { exact: true })).toBeVisible();

  const initialPayload = await fetchWorkbenchPayload(page, state.cycleId);
  expect(initialPayload.status).toBe(200);
  state.evidenceQuestionId =
    initialPayload.body.rows.find((row) => row.prompt === E2E.evidenceQuestion)
      ?.questionId ?? "";
  expect(state.evidenceQuestionId).toMatch(/^[0-9a-f-]{36}$/i);

  const evidenceCard = page.locator("li").filter({ hasText: E2E.evidenceQuestion });
  await chooseCriterionAnswer(evidenceCard, "Sim");
  const uploadConfirmed = page.waitForResponse(
    (response) =>
      response.url().includes("/api/workbench/evidence/upload") &&
      response.request().method() === "PATCH",
  );
  await evidenceCard.locator('input[type="file"]').setInputFiles({
    name: "evidencia-e2e.png",
    mimeType: "image/png",
    buffer: E2E_EVIDENCE_PNG,
  });
  await expectSuccessfulResponse(await uploadConfirmed, "upload de evidência");
  await expect(evidenceCard.getByLabel("Novas evidências")).toBeVisible();
  await evidenceCard.getByLabel(/^Título/).fill("Evidência E2E");
  await evidenceCard.getByRole("button", { name: "Salvar resposta" }).click();
  await expect(
    evidenceCard.getByText("Evidência enviada e aguardando validação.", { exact: true }),
  ).toBeVisible();

  const recommendationCard = page.locator("li").filter({ hasText: E2E.recommendationQuestion });
  const recommendationSave = page.waitForResponse(
    (response) =>
      response.url().includes("/api/workbench/response") &&
      response.request().method() === "POST",
  );
  await chooseCriterionAnswer(recommendationCard, "Não");
  await expectSuccessfulResponse(await recommendationSave, "resposta da recomendação");
  await expectCriterionSaved(recommendationCard);

  for (const [prompt, justification] of [
    [
      E2E.approvedNaQuestion,
      "A organização não possui competência legal ou operacional sobre este critério.",
    ],
    [
      E2E.rejectedNaQuestion,
      "A unidade decidiu internamente não executar este critério durante o período.",
    ],
  ] as const) {
    const card = page.locator("li").filter({ hasText: prompt });
    await chooseCriterionAnswer(card, "Não se aplica neste diagnóstico");
    await card.getByLabel("Justificativa").fill(justification);
    const justificationSave = page.waitForResponse(
      (response) =>
        response.url().includes("/api/workbench/response") &&
        response.request().method() === "POST",
    );
    await card.getByRole("button", { name: "Salvar justificativa" }).click();
    await expectSuccessfulResponse(await justificationSave, "justificativa");
    await expect(card.getByText("Aguardando validação da administração.")).toBeVisible();
  }

  const savedPayload = await fetchWorkbenchPayload(page, state.cycleId);
  const savedEvidence = savedPayload.body.rows.find(
    (row) => row.questionId === state.evidenceQuestionId,
  );
  expect(savedEvidence?.storagePath).toMatch(
    new RegExp(`^${state.organizationId}/${state.cycleId}/`),
  );

  await page.getByRole("button", { name: "Revisar e enviar diagnóstico" }).click();
  await acceptPlatformConfirm(page, "Enviar");
  await expect(page).toHaveURL(new RegExp(`/respondente/ciclos/${state.cycleId}/enviado`));
  await expect(
    page.getByRole("heading", { name: "Diagnóstico enviado para validação" }),
  ).toBeVisible();
  await expect(page.getByText("Aguardando validação", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver respostas enviadas" })).toBeVisible();
  await logout(page);
}

export async function adminRequestsAdjustment(page: Page, state: CanonicalJourneyState) {
  expect(state.cycleId).toBeTruthy();
  await loginAs(page, "admin");
  const pendingNotifications = await fetchNotifications(page);
  expect(pendingNotifications.status).toBe(200);
  const pendingValidation = pendingNotifications.body.notifications.find(
    (item) => item.kind === "validation_pending",
  );
  expect(pendingValidation?.action_path).toBe(`/admin/ciclos/${state.cycleId}`);

  await page.goto(`/admin/ciclos/${state.cycleId}`);
  await expectAdminCycleState(page, /^Enviado$/);

  await clickWithPlatformConfirm(page, "Iniciar validação");
  await expect(page).toHaveURL(new RegExp(`/admin/ciclos/${state.cycleId}/validacao`));
  await expect(page.getByRole("heading", { name: "Validação do diagnóstico" })).toBeVisible();

  // A fila padrão é “Pendentes”. O Confirmar não espera o autosave: o clique
  // faz flush do rascunho e em seguida o veredito. O card some depois.
  const approvedNaCard = page.getByRole("article").filter({ hasText: E2E.approvedNaQuestion });
  const acceptNa = approvedNaCard.getByRole("button", {
    name: 'Aceitar “Não se aplica”',
    exact: true,
  });
  await expect(acceptNa).toBeEnabled();
  const saveApprovedDraft = page.waitForResponse((response) => {
    if (
      !response.url().includes("/validation/analysis-draft") ||
      response.request().method() !== "POST"
    ) {
      return false;
    }
    const body = response.request().postData() ?? "";
    return body.includes("not_applicable") && body.includes("approve");
  });
  await acceptNa.click();
  await expectSuccessfulResponse(await saveApprovedDraft, "rascunho de aceite NA");
  const approveNa = page.waitForResponse(
    (response) =>
      response.url().includes("/validation/not-applicable/") &&
      response.request().method() === "POST",
  );
  await approvedNaCard.getByRole("button", { name: /Confirmar Aceitar/ }).click();
  await expectSuccessfulResponse(await approveNa, "aceitar não se aplica");
  await expect(page.getByText("“Não se aplica” aceito.")).toBeVisible();

  const rejectedNaCard = page.getByRole("article").filter({ hasText: E2E.rejectedNaQuestion });
  await rejectedNaCard.getByRole("button", { name: 'Rejeitar “Não se aplica”', exact: true }).click();
  await rejectedNaCard
    .getByLabel(/Motivo da rejeição/)
    .fill("O critério é aplicável e deve ser respondido como Não.");
  const rejectNa = page.waitForResponse(
    (response) =>
      response.url().includes("/validation/not-applicable/") &&
      response.request().method() === "POST",
  );
  await rejectedNaCard.getByRole("button", { name: /Confirmar Rejeitar/i }).click();
  await expectSuccessfulResponse(await rejectNa, "rejeitar não se aplica");
  await expect(
    page.getByText("“Não se aplica” rejeitado; a resposta passou a ser “Não”."),
  ).toBeVisible();

  const evidenceValidationCard = page
    .getByRole("article")
    .filter({ hasText: E2E.evidenceQuestion });
  await evidenceValidationCard.getByRole("button", { name: "Solicitar ajuste" }).click();
  await evidenceValidationCard
    .getByPlaceholder("Selecione uma resposta padrão ou escreva uma justificativa")
    .fill("Substitua o arquivo por uma versão atualizada.");
  const requestAdjustment = page.waitForResponse(
    (response) =>
      response.url().includes("/validation/evidences/") &&
      response.request().method() === "POST",
  );
  await evidenceValidationCard
    .getByRole("button", { name: "Confirmar: Solicitar ajuste" })
    .click();
  await expectSuccessfulResponse(await requestAdjustment, "solicitar ajuste da evidência");
  // Pedir ajuste conclui a análise: o card sai de “Pendentes” e a
  // devolutiva fica preparada no rodapé até o envio ao respondente.
  await expect(page.getByText("Uma solicitação de ajuste está preparada.")).toBeVisible();
  await clickWithPlatformConfirm(page, "Enviar solicitações de ajuste", "Enviar solicitação");
  await expect(page).toHaveURL(
    new RegExp(`/admin/ciclos/${state.cycleId}\\?validation=adjustment_requested`),
  );
  await expectAdminCycleState(page, /^Aguardando correção do respondente$/);
  await expect(page.getByText("Ajuste solicitado à organização.")).toBeVisible();
  await logout(page);
}

export async function respondentCorrectsAndAdminCloses(
  page: Page,
  state: CanonicalJourneyState,
) {
  expect(state.cycleId).toBeTruthy();
  expect(state.formId).toBeTruthy();
  expect(state.organizationId).toBeTruthy();

  await loginAs(page, "respondent");
  const respondentNotifications = await fetchNotifications(page);
  expect(respondentNotifications.status).toBe(200);
  const validationStarted = respondentNotifications.body.notifications.find(
    (item) => item.kind === "diagnostic_validation_started",
  );
  expect(validationStarted?.action_path).toBe(`/respondente/ciclos/${state.cycleId}`);

  await page.goto(`/respondente/ciclos/${state.cycleId}`);
  await expect(page.getByRole("article").getByText(/Correções solicitadas/i)).toBeVisible();

  const evidenceCard = page.locator("li").filter({ hasText: E2E.evidenceQuestion });
  await expect(evidenceCard.getByText("Preservada no histórico", { exact: true })).toBeVisible();
  await evidenceCard.locator('input[type="file"]').setInputFiles({
    name: "evidencia-e2e-corrigida.png",
    mimeType: "image/png",
    buffer: E2E_EVIDENCE_PNG,
  });
  await evidenceCard.getByLabel(/T[íi]tulo/i).last().fill("Evidência E2E corrigida");
  await evidenceCard.getByRole("button", { name: "Salvar resposta" }).click();
  await expect(
    evidenceCard.getByText("Nova evidência registrada. Revise a correção e reenvie o diagnóstico."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Revisar e reenviar correções" }).click();
  await acceptPlatformConfirm(page, "Reenviar correções");
  await expect(page).toHaveURL(new RegExp(`/respondente/ciclos/${state.cycleId}/enviado`));
  await expect(
    page.getByRole("heading", { name: "Correções reenviadas para validação" }),
  ).toBeVisible();
  await logout(page);

  await loginAs(page, "admin");
  const adminNotifications = await fetchNotifications(page);
  expect(adminNotifications.status).toBe(200);
  const resubmitted = adminNotifications.body.notifications.find(
    (item) => item.kind === "validation_resubmitted",
  );
  expect(resubmitted?.action_path).toBe(`/admin/ciclos/${state.cycleId}/validacao`);

  await page.goto(`/admin/ciclos/${state.cycleId}`);
  await expectAdminCycleState(page, /^Em validação$/);
  await page.getByRole("link", { name: /Revisar validação do diagnóstico/ }).click();
  const evidenceValidationCard = page
    .getByRole("article")
    .filter({ hasText: E2E.evidenceQuestion });
  await evidenceValidationCard.getByRole("button", { name: "Aprovar evidência", exact: true }).click();
  await evidenceValidationCard.getByRole("button", { name: "Confirmar: Aprovar evidência" }).click();
  await expect(page.getByRole("button", { name: "Concluir validação e calcular FAMI" })).toBeVisible();
  await clickWithPlatformConfirm(page, "Concluir validação e calcular FAMI", "Concluir e calcular FAMI");
  await expect(page).toHaveURL(new RegExp(`/admin/ciclos/${state.cycleId}(?:\\?.*)?$`), {
    timeout: 60_000,
  });
  await expectAdminCycleState(page, /^Diagnóstico concluído$/);
  await expect(page.getByText("Validação concluída e resultado FAMI calculado.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver Resultado FAMI" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver recomendações" })).toBeVisible();

  const famiResultAfterValidation = await page.evaluate(async (id) => {
    const response = await fetch(`/api/fami/snapshot?cycleId=${encodeURIComponent(id)}`, {
      credentials: "include",
    });
    return { status: response.status, body: await response.json() };
  }, state.cycleId);
  expect(famiResultAfterValidation.status).toBe(200);
  expect(famiResultAfterValidation.body.snapshot.global.pointsObtained).toBeCloseTo(2);
  expect(famiResultAfterValidation.body.snapshot.global.pointsPossible).toBeCloseTo(4);

  const recommendationResult = await page.evaluate(async (id) => {
    const response = await fetch(
      `/api/admin/action-plans?cycleId=${encodeURIComponent(id)}&limit=50`,
      { credentials: "include" },
    );
    return { status: response.status, body: await response.json() };
  }, state.cycleId);
  expect(recommendationResult.status).toBe(200);
  const recommendationItems = recommendationResult.body.items as Array<{
    recommendationId: string;
    questionPrompt: string;
  }>;
  state.recommendationId =
    recommendationItems.find((item) => item.questionPrompt === E2E.recommendationQuestion)
      ?.recommendationId ?? "";
  expect(state.recommendationId).toMatch(/^[0-9a-f-]{36}$/i);
  state.recommendationIds = recommendationItems.map((item) => item.recommendationId);
  expect(state.recommendationIds.length).toBeGreaterThanOrEqual(2);
  expect(
    recommendationItems.some((item) => item.questionPrompt === E2E.rejectedNaQuestion),
  ).toBe(true);
  expect(
    recommendationItems.some((item) => item.questionPrompt === E2E.approvedNaQuestion),
  ).toBe(false);
  await logout(page);
  if (state.stopBeforeActionCompletion) return;

  await loginAs(page, "respondent");
  for (const [index, currentRecommendationId] of state.recommendationIds.entries()) {
    await createCompletedActionWithEvidence(page, currentRecommendationId, index);
  }
  await logout(page);

  await loginAs(page, "admin");
  for (const currentRecommendationId of state.recommendationIds) {
    await page.goto(`/admin/plano-acao/${currentRecommendationId}/monitoramento`);
    await page.getByRole("button", { name: "Específica" }).click();
    await expect(page.getByRole("button", { name: "Registrar acompanhamento" })).toBeVisible();
    await page.getByRole("button", { name: "Registrar acompanhamento" }).click();
    await page.getByLabel("Tipo").selectOption("approval");
    await page.getByLabel("Registro").fill("Execução concluída e aceita no fluxo E2E.");
    await page.getByRole("button", { name: "Publicar acompanhamento" }).click();
    await expect(page.getByText("Decisão / aceite").first()).toBeVisible();
    await expect(page.getByText("Vigente", { exact: true }).first()).toBeVisible();
  }
  await page.goto(`/admin/ciclos/${state.cycleId}`);
  const closeResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/transition") && response.request().method() === "POST",
  );
  await clickWithPlatformConfirm(page, "Encerrar avaliação");
  await expectSuccessfulResponse(await closeResponsePromise, "encerrar avaliação");
  await expectAdminCycleState(page, /^Avaliação encerrada$/);
  await page.getByRole("link", { name: "Ver Resultado FAMI" }).click();
  await expect(page.getByRole("heading", { name: "Resultado FAMI" })).toBeVisible();

  const famiResultAfterClosing = await page.evaluate(async (id) => {
    const response = await fetch(`/api/fami/snapshot?cycleId=${encodeURIComponent(id)}`, {
      credentials: "include",
    });
    return { status: response.status, body: await response.json() };
  }, state.cycleId);
  expect(famiResultAfterClosing.status).toBe(200);
  expect(famiResultAfterClosing.body.snapshot.global.pointsObtained).toBeCloseTo(
    famiResultAfterValidation.body.snapshot.global.pointsObtained,
  );
  expect(famiResultAfterClosing.body.snapshot.global.pointsPossible).toBeCloseTo(
    famiResultAfterValidation.body.snapshot.global.pointsPossible,
  );

  await page.goto(
    `/admin/relatorios?organizationId=${encodeURIComponent(state.organizationId)}&cycleId=${encodeURIComponent(state.cycleId)}`,
  );
  await expect(page.getByRole("heading", { name: "Relatórios", level: 1 })).toBeVisible();
  await expect(page.getByLabel("Organização")).toHaveValue(state.organizationId);
  await expect(page.getByLabel("Diagnóstico")).toHaveValue(state.cycleId);

  await expect(page.getByText(/Relatório disponível/i).first()).toBeVisible();
  const history = page.getByRole("list", { name: "Histórico de emissões" });
  await expect(history.getByText("Emissão", { exact: true })).toBeVisible();
  await expect(history.getByText("v1", { exact: true })).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await history.getByRole("button", { name: "Baixar", exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^relatorio-orienta-.*-emissao-1-.*\.pdf$/);
  await logout(page);
}

export async function completedCycleBlocksAndReopens(
  page: Page,
  state: CanonicalJourneyState,
) {
  expect(state.cycleId).toBeTruthy();
  expect(state.evidenceQuestionId).toBeTruthy();

  await loginAs(page, "respondent");
  await expectClosureNotifications(page, state.cycleId);
  const finalNotifications = await fetchNotifications(page, [
    "diagnostic_completed",
    "official_report_available",
  ]);
  expect(finalNotifications.status).toBe(200);
  const completedNotification = finalNotifications.body.notifications.find(
    (item) => item.kind === "diagnostic_completed",
  );
  const reportNotification = finalNotifications.body.notifications.find(
    (item) => item.kind === "official_report_available",
  );
  expect(completedNotification?.action_path).toBe(`/respondente/ciclos/${state.cycleId}`);
  expect(reportNotification?.action_path).toBe(
    `/respondente/relatorios?cycleId=${state.cycleId}`,
  );

  const blocked = await page.evaluate(
    async ({ cycle, question }) => {
      const response = await fetch("/api/workbench/response", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cycleId: cycle,
          questionId: question,
          answer: "yes",
          notes: "Tentativa de editar diagnóstico concluído.",
        }),
      });
      return { status: response.status, body: await response.json() };
    },
    { cycle: state.cycleId, question: state.evidenceQuestionId },
  );
  expect(blocked.status).toBe(403);
  await logout(page);

  await loginAs(page, "admin");
  await page.goto(`/admin/ciclos/${state.cycleId}`);
  await expectAdminCycleState(page, /^Avaliação encerrada$/);
  const reopen = page.getByRole("region", { name: "Reabertura do diagnóstico" });
  await expect(reopen).toHaveCount(1);
  await reopen.getByLabel("Justificativa da reabertura").fill("Correção controlada do diagnóstico no fluxo E2E.");
  await reopen.getByLabel("Novo prazo de resposta").fill(futureFortalezaDateTimeInput(7));
  await reopen.getByRole("button", { name: "Reabrir diagnóstico", exact: true }).click();
  await acceptPlatformConfirm(page, "Reabrir diagnóstico");
  await expectAdminCycleState(page, /Em preenchimento|Em resposta/);
  const reopenField = page.locator("dl > div").filter({
    has: page.locator("dt", { hasText: /^Reaberturas$/ }),
  });
  await expect(reopenField.locator("dd")).toHaveText("1 reabertura");
  await logout(page);

  await loginAs(page, "respondent");
  const reopenedPayload = await fetchWorkbenchPayload(page, state.cycleId);
  expect(reopenedPayload.status).toBe(200);
  const reopenedRow = reopenedPayload.body.rows.find(
    (row) => row.questionId === state.evidenceQuestionId,
  );
  expect(reopenedRow?.responseRevision).toEqual(expect.any(Number));
  const reopened = await page.evaluate(
    async ({ cycle, question, expectedRevision }) => {
      const response = await fetch("/api/workbench/response", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cycleId: cycle,
          questionId: question,
          answer: "yes",
          notes: "Edição autorizada após reabertura.",
          expectedRevision,
        }),
      });
      return { status: response.status, body: await response.json() };
    },
    {
      cycle: state.cycleId,
      question: state.evidenceQuestionId,
      expectedRevision: reopenedRow?.responseRevision ?? null,
    },
  );
  expect(reopened.status, JSON.stringify(reopened.body)).toBe(200);
}
