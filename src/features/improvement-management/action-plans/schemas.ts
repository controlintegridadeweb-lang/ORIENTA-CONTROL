import { z } from "zod";
import { recommendationStatusSchema } from "@/shared/domain/recommendation-status";
import { isLocalDate } from "@/shared/datetime/business-date";

/** Estados persistidos do plano de integridade e compliance. Atraso é SLA calculado pelo prazo. */
const planStatusSchema = z.enum([
  "not_started",
  "in_progress",
  "completed",
  "cancelled",
]);

export type PlanStatus = z.infer<typeof planStatusSchema>;

const actionPlanListViewSchema = z.enum([
  "overview",
  "backlog",
  "in_progress",
  "overdue",
  "completed",
]);

export type ActionPlanListView = z.infer<typeof actionPlanListViewSchema>;

export const listActionPlansQuerySchema = z.object({
  cycleId: z.string().uuid().optional(),
  formId: z.string().uuid().optional(),
  organizationId: z.string().uuid().optional(),
  recommendationId: z.string().uuid().optional(),
  view: actionPlanListViewSchema.default("overview"),
  recommendationStatus: recommendationStatusSchema.optional(),
  planStatus: planStatusSchema.optional(),
  responsibleContains: z.string().trim().min(1).max(200).optional(),
  search: z.string().trim().min(1).max(500).optional(),
  dueFilter: z.enum(["all", "overdue", "due_7d"]).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

const localDateSchema = z
  .string()
  .trim()
  .refine(isLocalDate, "Informe uma data válida.");

const actionTextSchema = z
  .string()
  .trim()
  .min(5, "Descreva a ação com mais detalhe.")
  .max(4000, "A descrição da ação está longa demais.");

const responsibleSectorSchema = z
  .string()
  .trim()
  .min(2, "Informe a área responsável.")
  .max(200, "O nome da área responsável está longo demais.");

const responsibleUserIdSchema = z
  .string()
  .uuid("Selecione o respondente responsável pela ação.");

const progressPercentageSchema = z
  .number({ error: "Informe o progresso como número inteiro entre 0 e 100." })
  .int("O progresso deve ser um número inteiro.")
  .min(0, "O progresso mínimo é 0%.")
  .max(100, "O progresso máximo é 100%.");

function refineActionDates(
  value: { startDate: string; dueDate: string },
  ctx: z.RefinementCtx,
) {
  if (value.dueDate < value.startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["dueDate"],
      message: "O final não pode ser anterior ao início.",
    });
  }
}

/** Cadastro inicial — progresso nasce 0% no domínio; sem cancelamento. */
export const createActionPlanSchema = z
  .object({
    intent: z.literal("create"),
    recommendationId: z.string().uuid(),
    actionText: actionTextSchema,
    startDate: localDateSchema,
    dueDate: localDateSchema,
    responsibleSector: responsibleSectorSchema,
    responsibleUserId: responsibleUserIdSchema,
  })
  .strict()
  .superRefine(refineActionDates);

/** Atualização operacional de andamento (não altera dados cadastrais). */
export const updateActionProgressSchema = z
  .object({
    intent: z.literal("update_progress"),
    planId: z.string().uuid(),
    recommendationId: z.string().uuid(),
    expectedRevision: z.number().int().positive(),
    progressPercentage: progressPercentageSchema,
    progressUpdateDescription: z
      .string()
      .trim()
      .min(5, "Descreva o que foi realizado nesta atualização.")
      .max(4000),
  })
  .strict();

/** Edição cadastral. O final é compromisso administrativo e não é editável diretamente. */
export const editActionDetailsSchema = z
  .object({
    intent: z.literal("edit_details"),
    planId: z.string().uuid(),
    recommendationId: z.string().uuid(),
    expectedRevision: z.number().int().positive(),
    actionText: actionTextSchema,
    startDate: localDateSchema,
    responsibleSector: responsibleSectorSchema,
    responsibleUserId: responsibleUserIdSchema,
  })
  .strict();

/**
 * Correção de uma ação devolvida pela supervisão.
 * Dados cadastrais, percentual e descrição seguem juntos.
 * Início e final vigentes continuam fora deste comando.
 */
export const correctActionSchema = z
  .object({
    intent: z.literal("correct_action"),
    planId: z.string().uuid(),
    recommendationId: z.string().uuid(),
    expectedRevision: z.number().int().positive(),
    actionText: actionTextSchema,
    responsibleSector: responsibleSectorSchema,
    responsibleUserId: responsibleUserIdSchema,
    progressPercentage: progressPercentageSchema,
    correctionDescription: z
      .string()
      .trim()
      .min(5, "Descreva o que foi corrigido.")
      .max(4000),
    supervisionNoteIds: z
      .array(z.string().uuid())
      .min(1, "A orientação da supervisão não está disponível para envio.")
      .max(25),
  })
  .strict();

/** Cancelamento excepcional — preserva histórico; exige motivo. */
export const cancelActionCommandSchema = z
  .object({
    intent: z.literal("cancel"),
    planId: z.string().uuid(),
    recommendationId: z.string().uuid(),
    expectedRevision: z.number().int().positive(),
    observations: z
      .string()
      .trim()
      .min(1, "Informe o motivo do cancelamento.")
      .max(4000),
  })
  .strict();

export const respondentActionCommandSchema = z.discriminatedUnion("intent", [
  createActionPlanSchema,
  updateActionProgressSchema,
  editActionDetailsSchema,
  correctActionSchema,
  cancelActionCommandSchema,
]);

export type RespondentActionCommand = z.infer<typeof respondentActionCommandSchema>;

export { progressPercentageSchema };


export const deadlineChangeStatusSchema = z.enum(["pending", "approved", "rejected"]);
export type DeadlineChangeStatus = z.infer<typeof deadlineChangeStatusSchema>;

export const deadlineChangeTargetSchema = z.enum(["due_date", "start_date"]);
export type DeadlineChangeTarget = z.infer<typeof deadlineChangeTargetSchema>;

export const requestActionPlanDeadlineChangeSchema = z
  .object({
    planId: z.string().uuid(),
    recommendationId: z.string().uuid(),
    expectedRevision: z.number().int().positive(),
    target: deadlineChangeTargetSchema.optional(),
    requestedDueDate: localDateSchema.optional(),
    requestedStartDate: localDateSchema.optional(),
    reason: z
      .string()
      .trim()
      .min(10, "Explique o motivo da alteração do prazo com pelo menos 10 caracteres.")
      .max(4000),
  })
  .strict()
  .superRefine((value, ctx) => {
    const target = value.target ?? "due_date";
    if (target === "start_date" && !value.requestedStartDate) {
      ctx.addIssue({
        code: "custom",
        path: ["requestedStartDate"],
        message: "Informe o novo início.",
      });
    }
    if (target === "due_date" && !value.requestedDueDate) {
      ctx.addIssue({
        code: "custom",
        path: ["requestedDueDate"],
        message: "Informe o novo final.",
      });
    }
  })
  .transform((value) => ({
    ...value,
    target: value.target ?? "due_date",
  }));

export const decideActionPlanDeadlineChangeSchema = z
  .object({
    requestId: z.string().uuid(),
    decision: z.enum(["approved", "rejected"]),
    decisionReason: z
      .string()
      .trim()
      .min(5, "Informe a justificativa da decisão.")
      .max(4000),
  })
  .strict();

export const listActionPlanDeadlineChangesQuerySchema = z
  .object({
    recommendationId: z.string().uuid().optional(),
    planId: z.string().uuid().optional(),
    status: deadlineChangeStatusSchema.optional(),
    target: deadlineChangeTargetSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict();

export const deleteActionPlanSchema = z
  .object({
    planId: z.string().uuid(),
    recommendationId: z.string().uuid(),
    expectedRevision: z.number().int().positive(),
  })
  .strict();

/** Tipos persistidos e exibidos no histórico de supervisão. */
export const supervisionNoteTypeSchema = z.enum([
  "comment",
  "adjustment_request",
  "opinion",
  "approval",
  "pending",
  "forwarding",
]);
export type SupervisionNoteType = z.infer<typeof supervisionNoteTypeSchema>;

/** Tipos que o administrador ainda pode registrar. Parecer, encaminhamento e pendência permanecem só no histórico. */
export const supervisionNoteComposerTypeSchema = z.enum([
  "comment",
  "adjustment_request",
  "approval",
]);
export type SupervisionNoteComposerType = z.infer<typeof supervisionNoteComposerTypeSchema>;

export const supervisionLifecycleStatusSchema = z.enum([
  "recorded",
  "open",
  "acknowledged",
  "resolved",
  "cancelled",
  "effective",
  "superseded",
]);
export type SupervisionLifecycleStatus = z.infer<
  typeof supervisionLifecycleStatusSchema
>;

const actionScopedNoteTypes = new Set<SupervisionNoteComposerType>([
  "adjustment_request",
  "approval",
]);

export const historyPaginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

export const listSupervisionNotesQuerySchema = z.object({
  recommendationId: z.string().uuid(),
  actionPlanId: z.string().uuid().optional(),
  lifecycleStatuses: z.array(supervisionLifecycleStatusSchema).max(7).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

export const createSupervisionNoteSchema = z.object({
  recommendationId: z.string().uuid(),
  actionPlanId: z.string().uuid().optional(),
  noteType: supervisionNoteComposerTypeSchema,
  body: z.string().trim().min(1).max(4000),
}).strict().superRefine((value, ctx) => {
  if (actionScopedNoteTypes.has(value.noteType) && !value.actionPlanId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["actionPlanId"],
      message: "Selecione a ação à qual este registro se refere.",
    });
  }
});

export const respondSupervisionRequestSchema = z.object({
  noteId: z.string().uuid(),
  responseBody: z.string().trim().min(1).max(4000),
}).strict();

export const decideSupervisionRequestSchema = z.object({
  noteId: z.string().uuid(),
  decision: z.enum(["resolved", "cancelled"]),
  resolutionBody: z.string().trim().min(1).max(4000),
}).strict();
