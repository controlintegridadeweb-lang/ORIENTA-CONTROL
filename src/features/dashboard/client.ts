import { z } from "zod";
import { apiResponseSchema, buildHeaders, formatError, parseJson } from "@/infrastructure/api/fetch-client";
import type { AxisMaturity } from "@/features/fami";
import type { OrganizationMaturityRow } from "@/features/dashboard/maturity-by-organization";

const axisMaturitySchema = z.object({
  axisId: z.string().optional(),
  axisName: z.string(),
  percentage: z.number().finite(),
  maturityLevel: z.number().finite().nullable(),
});

const organizationMaturityRowSchema = z.object({
  organizationId: z.string(),
  organizationName: z.string(),
  organizationAcronym: z.string(),
  percentage: z.number().finite().nullable(),
  maturityLevel: z.number().finite().nullable(),
  cycleId: z.string().nullable(),
  calculatedAt: z.string().nullable(),
});

const maturityContextSchema = {
  snapshotYearApplied: z.number().int().nullable(),
  availableYears: z.array(z.number().int()),
  overallPercentage: z.number().finite().nullable(),
  cycleId: z.string().nullable(),
  formId: z.string().nullable(),
  formName: z.string().nullable(),
  cycleState: z.string().nullable(),
  isOfficialScore: z.boolean(),
  applicableQuestions: z.number().finite(),
  waivedQuestions: z.number().finite(),
  notApplicableResponses: z.number().finite(),
  calculatedAt: z.string().nullable(),
};

const dashboardMaturitySchema = z.union([
  apiResponseSchema({
    items: z.array(axisMaturitySchema),
    scope: z.literal("organization"),
    organizationId: z.string(),
    organizations: z.array(organizationMaturityRowSchema),
    ...maturityContextSchema,
  }),
  apiResponseSchema({
    items: z.array(axisMaturitySchema),
    scope: z.literal("global"),
    organizationId: z.null(),
    organizations: z.array(organizationMaturityRowSchema),
    ...maturityContextSchema,
  }),
]);

const dashboardEvidenceStatusSchema = apiResponseSchema({
  data: z.record(z.string(), z.number().finite()),
  scope: z.enum(["global", "organization"]),
  organizationId: z.string().nullable(),
});

type MaturityContext = {
  snapshotYearApplied: number | null;
  availableYears: number[];
  overallPercentage: number | null;
  cycleId: string | null;
  formId: string | null;
  formName: string | null;
  cycleState: string | null;
  isOfficialScore: boolean;
  applicableQuestions: number;
  waivedQuestions: number;
  notApplicableResponses: number;
  calculatedAt: string | null;
};

export type DashboardMaturityResponse = MaturityContext &
  (
    | {
        items: AxisMaturity[];
        scope: "organization";
        organizationId: string;
        organizations: OrganizationMaturityRow[];
      }
    | {
        /** Média dos eixos aplicáveis no conjunto. */
        items: AxisMaturity[];
        scope: "global";
        organizationId: null;
        organizations: OrganizationMaturityRow[];
      }
  );

export async function fetchDashboardMaturityByAxis(
  organizationId: string | null,
  options?: { year?: number | null },
): Promise<DashboardMaturityResponse> {
  const params = new URLSearchParams();
  if (organizationId) params.set("organizationId", organizationId);
  if (options?.year != null && Number.isFinite(options.year)) params.set("year", String(options.year));
  const qs = params.toString();
  const res = await fetch(`/api/admin/dashboard/maturity-by-axis${qs ? `?${qs}` : ""}`, {
    headers: buildHeaders(),
  });
  const body = await parseJson(res, dashboardMaturitySchema);
  if (!res.ok) throw new Error(formatError(body, "Falha ao carregar maturidade."));
  return body;
}

export type DashboardEvidenceStatusResponse = {
  data: Record<string, number>;
  scope: "global" | "organization";
  organizationId: string | null;
};

const dashboardFormCompletionSchema = apiResponseSchema({
  organizationCount: z.number().int().nonnegative(),
});

export async function fetchDashboardFormCompletion(input: {
  formId: string;
  organizationId: string;
}): Promise<{ organizationCount: number }> {
  const params = new URLSearchParams();
  if (input.formId) params.set("formId", input.formId);
  if (input.organizationId) params.set("organizationId", input.organizationId);
  const qs = params.toString();
  const res = await fetch(`/api/admin/dashboard/form-completion${qs ? `?${qs}` : ""}`, {
    headers: buildHeaders(),
  });
  const body = await parseJson(res, dashboardFormCompletionSchema);
  if (!res.ok) {
    throw new Error(formatError(body, "Falha ao contar órgãos que realizaram o formulário."));
  }
  return { organizationCount: body.organizationCount };
}

export async function fetchDashboardEvidenceStatus(
  organizationId: string | null,
): Promise<DashboardEvidenceStatusResponse> {
  const qs = organizationId ? new URLSearchParams({ organizationId }).toString() : "";
  const res = await fetch(`/api/admin/dashboard/evidence-status${qs ? `?${qs}` : ""}`, {
    headers: buildHeaders(),
  });
  const body = await parseJson(res, dashboardEvidenceStatusSchema);
  if (!res.ok) throw new Error(formatError(body, "Falha ao carregar o status das evidências."));
  return body;
}
