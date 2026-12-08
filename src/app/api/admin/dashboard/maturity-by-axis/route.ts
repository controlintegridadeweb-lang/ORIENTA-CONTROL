import { NextResponse } from "next/server";
import { z } from "zod";
import { withRoute } from "@/infrastructure/api/with-route";
import {
  listDashboardMaturityByOrganization,
  maturityDashboardAvailableYearsForOrganization,
} from "@/features/dashboard/queries";
import { buildFamiMaturityView } from "@/features/fami/fami-maturity-view";

const querySchema = z.object({
  organizationId: z.preprocess(
    (value) => (value == null || value === "" ? undefined : value),
    z.string().uuid().optional(),
  ),
  year: z.coerce.number().int().min(1900).max(2100).optional(),
});

function emptyMaturityContext(year: number | null, availableYears: number[]) {
  return {
    snapshotYearApplied: year,
    availableYears,
    overallPercentage: null,
    cycleId: null,
    formId: null,
    formName: null,
    cycleState: null,
    isOfficialScore: false,
    applicableQuestions: 0,
    waivedQuestions: 0,
    notApplicableResponses: 0,
    calculatedAt: null,
  };
}

/**
 * Sem organização, devolve o índice geral, o índice por eixo e cada órgão.
 * Com organização, devolve o diagnóstico oficial dela.
 */
export const GET = withRoute(
  {
    roles: ["admin"],
    route: "/api/admin/dashboard/maturity-by-axis",
    logMessage: "Failed to load dashboard maturity by axis",
    internalErrorMessage: "Falha ao carregar a maturidade por eixo.",
  },
  async ({ request }) => {
    const url = new URL(request.url);
    const parsed = querySchema.safeParse({
      organizationId: url.searchParams.get("organizationId") ?? undefined,
      year: url.searchParams.get("year") ?? undefined,
    });
    if (!parsed.success) {
      const organizationIssue = parsed.error.issues.some((issue) =>
        issue.path.includes("organizationId"),
      );
      return NextResponse.json(
        {
          error: organizationIssue
            ? "Selecione uma organização válida para consultar o Resultado FAMI."
            : "Ano do processamento FAMI inválido.",
        },
        { status: 400 },
      );
    }

    const { organizationId, year } = parsed.data;
    const snapshotYear = year ?? null;
    if (!organizationId) {
      const comparison = await listDashboardMaturityByOrganization(snapshotYear);
      return NextResponse.json({
        items: comparison.axes,
        scope: "global" as const,
        organizationId: null,
        organizations: comparison.organizations,
        ...emptyMaturityContext(snapshotYear, comparison.availableYears),
        overallPercentage: comparison.overallPercentage,
      });
    }

    const [view, availableYears] = await Promise.all([
      buildFamiMaturityView({
        kind: "latest-org",
        organizationId,
        closingYear: year,
      }),
      maturityDashboardAvailableYearsForOrganization(organizationId),
    ]);

    if (!view) {
      return NextResponse.json({
        items: [],
        scope: "organization" as const,
        organizationId,
        organizations: [],
        ...emptyMaturityContext(snapshotYear, availableYears),
      });
    }

    return NextResponse.json({
      items: view.axes,
      scope: "organization" as const,
      organizationId,
      organizations: [],
      snapshotYearApplied: snapshotYear,
      availableYears,
      overallPercentage:
        view.global.maturityLevel == null ? null : view.global.percentage,
      cycleId: view.cycleId,
      formId: view.formId,
      formName: view.formName,
      cycleState: view.cycleState,
      isOfficialScore: view.meta.isOfficialScore,
      applicableQuestions: view.meta.applicableQuestions,
      waivedQuestions: view.meta.waivedQuestions,
      notApplicableResponses: view.meta.notApplicableResponses,
      calculatedAt: view.meta.calculatedAt,
    });
  },
);
