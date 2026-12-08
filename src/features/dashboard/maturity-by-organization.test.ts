import { describe, expect, it } from "vitest";
import {
  buildDashboardMaturityIndex,
  buildOrganizationMaturityComparison,
  mapOfficialGlobalFamiRows,
  organizationMaturitySummary,
  type OfficialGlobalFamiSource,
} from "./maturity-by-organization";

const organizations = [
  { id: "org-alfa", name: "Alfa", acronym: "ALF" },
  { id: "org-beta", name: "Beta", acronym: "BET" },
  { id: "org-gama", name: "Gama", acronym: "GAM" },
];

function source(
  partial: Partial<OfficialGlobalFamiSource> & Pick<OfficialGlobalFamiSource, "organizationId">,
): OfficialGlobalFamiSource {
  return {
    organizationName: partial.organizationId,
    organizationAcronym: "ORG",
    percentage: 50,
    maturityLevel: 3,
    cycleId: `cycle-${partial.organizationId}`,
    cycleProcessingId: `processing-${partial.organizationId}`,
    calculatedAt: "2025-06-15T15:00:00.000Z",
    ...partial,
  };
}

describe("buildOrganizationMaturityComparison", () => {
  it("lista todas as organizações e fica com o diagnóstico mais recente de cada uma", () => {
    const comparison = buildOrganizationMaturityComparison({
      organizations,
      year: null,
      results: [
        source({
          organizationId: "org-alfa",
          percentage: 40,
          maturityLevel: 2,
          calculatedAt: "2024-06-15T15:00:00.000Z",
          cycleId: "alfa-antigo",
        }),
        source({
          organizationId: "org-alfa",
          percentage: 80,
          maturityLevel: 4,
          calculatedAt: "2025-06-15T15:00:00.000Z",
          cycleId: "alfa-novo",
        }),
        source({
          organizationId: "org-beta",
          percentage: 55,
          maturityLevel: 3,
          cycleId: "beta-ciclo",
        }),
      ],
    });

    expect(comparison.availableYears).toEqual([2025, 2024]);
    expect(comparison.organizations.map((row) => row.organizationId)).toEqual([
      "org-alfa",
      "org-beta",
      "org-gama",
    ]);
    expect(comparison.organizations[0]).toMatchObject({
      percentage: 80,
      maturityLevel: 4,
      cycleId: "alfa-novo",
      organizationName: "Alfa",
      organizationAcronym: "ALF",
    });
    expect(comparison.organizations[2]).toMatchObject({
      organizationId: "org-gama",
      percentage: null,
      cycleId: null,
    });
  });

  it("no recorte de ano mantém os anos disponíveis e zera quem não tem diagnóstico naquele ano", () => {
    const comparison = buildOrganizationMaturityComparison({
      organizations,
      year: 2024,
      results: [
        source({
          organizationId: "org-alfa",
          percentage: 40,
          calculatedAt: "2024-06-15T15:00:00.000Z",
          cycleId: "alfa-2024",
        }),
        source({
          organizationId: "org-alfa",
          percentage: 90,
          calculatedAt: "2025-06-15T15:00:00.000Z",
          cycleId: "alfa-2025",
        }),
        source({
          organizationId: "org-beta",
          percentage: 70,
          calculatedAt: "2025-01-01T02:00:00.000Z",
          cycleId: "beta-ainda-2024",
        }),
      ],
    });

    expect(comparison.availableYears).toEqual([2025, 2024]);
    expect(comparison.organizations.find((row) => row.organizationId === "org-alfa")).toMatchObject({
      cycleId: "alfa-2024",
      percentage: 40,
    });
    expect(comparison.organizations.find((row) => row.organizationId === "org-beta")).toMatchObject({
      cycleId: "beta-ainda-2024",
    });
    expect(comparison.organizations.find((row) => row.organizationId === "org-gama")?.cycleId).toBeNull();
  });

  it("trata nível ausente como não aplicável e inclui órgão que só aparece no resultado", () => {
    const comparison = buildOrganizationMaturityComparison({
      organizations: [organizations[0]!],
      year: null,
      results: [
        source({
          organizationId: "org-alfa",
          percentage: 0,
          maturityLevel: null,
          cycleId: "alfa-na",
        }),
        source({
          organizationId: "org-delta",
          organizationName: "Delta",
          organizationAcronym: "DEL",
          percentage: 61,
          maturityLevel: 3,
          calculatedAt: "2025-03-01T12:00:00.000Z",
        }),
      ],
    });

    expect(comparison.organizations.map((row) => row.organizationName)).toEqual(["Delta", "Alfa"]);
    expect(comparison.organizations[1]).toMatchObject({
      percentage: null,
      maturityLevel: null,
      cycleId: "alfa-na",
    });
    expect(organizationMaturitySummary(comparison.organizations)).toBe(
      "2 organizações · 1 com resultado · 1 N/A · 0 sem resultado",
    );
  });
});

describe("mapOfficialGlobalFamiRows", () => {
  it("aceita o join do processamento como objeto ou lista", () => {
    const rows = mapOfficialGlobalFamiRows([
      {
        created_at: "2025-06-15T15:00:00.000Z",
        percentage: "72.4",
        maturity_level: 4,
        cycle_id: "cycle-1",
        cycle_processing_id: "processing-1",
        cycle_processings: {
          status: "completed",
          cycles: {
            organization_id: "org-1",
            organizations: { id: "org-1", name: "Órgão Um", acronym: "O1" },
          },
        },
      },
      {
        created_at: "2024-06-15T15:00:00.000Z",
        percentage: 10,
        maturity_level: null,
        cycle_id: "cycle-2",
        cycle_processing_id: "processing-2",
        cycle_processings: [
          {
            status: "completed",
            cycles: [
              {
                organization_id: "org-2",
                organizations: [{ id: "org-2", name: "Órgão Dois", acronym: "O2" }],
              },
            ],
          },
        ],
      },
    ]);

    expect(rows).toEqual([
      {
        organizationId: "org-1",
        organizationName: "Órgão Um",
        organizationAcronym: "O1",
        percentage: 72.4,
        maturityLevel: 4,
        cycleId: "cycle-1",
        cycleProcessingId: "processing-1",
        calculatedAt: "2025-06-15T15:00:00.000Z",
      },
      {
        organizationId: "org-2",
        organizationName: "Órgão Dois",
        organizationAcronym: "O2",
        percentage: 10,
        maturityLevel: null,
        cycleId: "cycle-2",
        cycleProcessingId: "processing-2",
        calculatedAt: "2024-06-15T15:00:00.000Z",
      },
    ]);
  });

  it("interrompe a leitura quando o formato do banco não é o esperado", () => {
    expect(() => mapOfficialGlobalFamiRows([{ created_at: "2025-01-01" }])).toThrow(
      /formato inesperado/,
    );
  });
});

describe("buildDashboardMaturityIndex", () => {
  it("média o índice geral e cada eixo aplicável, sem tratar ausência como zero", () => {
    const index = buildDashboardMaturityIndex({
      processingIds: ["proc-a", "proc-b", "proc-c"],
      scores: [
        { percentage: 40, maturityLevel: 2 },
        { percentage: 80, maturityLevel: 4 },
        { percentage: 0, maturityLevel: null },
      ],
      axes: [
        {
          cycleProcessingId: "proc-a",
          axisId: "gov-a",
          axisName: "Governança",
          percentage: 40,
          maturityLevel: 2,
        },
        {
          cycleProcessingId: "proc-b",
          axisId: "gov-b",
          axisName: "Governanca",
          percentage: 80,
          maturityLevel: 4,
        },
        {
          cycleProcessingId: "proc-a",
          axisId: "amb-a",
          axisName: "Ambiental",
          percentage: 10,
          maturityLevel: 1,
        },
        {
          cycleProcessingId: "proc-b",
          axisId: "amb-b",
          axisName: "Ambiental",
          percentage: 0,
          maturityLevel: null,
        },
        {
          cycleProcessingId: "proc-old",
          axisId: "soc",
          axisName: "Social",
          percentage: 100,
          maturityLevel: 5,
        },
      ],
    });

    expect(index.overallPercentage).toBe(60);
    expect(index.axes.map((axis) => [axis.axisName, axis.percentage, axis.maturityLevel])).toEqual([
      ["Governança", 60, 3],
      ["Ambiental", 10, 1],
    ]);
  });
});
