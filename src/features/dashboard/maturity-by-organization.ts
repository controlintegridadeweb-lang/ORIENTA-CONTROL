import { z } from "zod";
import { sortAxesMaturity } from "@/features/fami/fami-axis-display";
import { getCalendarYearBrt } from "@/features/fami/fami-year";
import type { AxisMaturity } from "@/features/fami/types";
import { levelForPercentage } from "@/shared/domain/fami-policy";
import { normalizeAxisNameKey } from "@/shared/domain/axis";

export type OrganizationCatalogItem = {
  id: string;
  name: string;
  acronym: string;
};

/** Linha global oficial já concluída, antes de escolher a mais recente de cada órgão. */
export type OfficialGlobalFamiSource = {
  organizationId: string;
  organizationName: string;
  organizationAcronym: string;
  percentage: number;
  maturityLevel: number | null;
  cycleId: string;
  cycleProcessingId: string;
  calculatedAt: string;
};

/** Eixo de um processamento oficial já escolhido para o índice. */
export type OfficialAxisFamiSource = {
  cycleProcessingId: string;
  axisId: string;
  axisName: string;
  percentage: number;
  maturityLevel: number | null;
};

/**
 * Uma linha por organização. `cycleId` nulo significa que não há diagnóstico
 * oficial no recorte. Nível nulo com ciclo preenchido é resultado não aplicável.
 */
export type OrganizationMaturityRow = {
  organizationId: string;
  organizationName: string;
  organizationAcronym: string;
  percentage: number | null;
  maturityLevel: number | null;
  cycleId: string | null;
  calculatedAt: string | null;
};

export type OrganizationMaturityComparison = {
  organizations: OrganizationMaturityRow[];
  availableYears: number[];
  /** Processamento oficial mais recente de cada organização que tem diagnóstico no recorte. */
  processingIds: string[];
};

export type DashboardMaturityIndex = {
  /** Média dos percentuais aplicáveis. Nulo quando ninguém entra no índice. */
  overallPercentage: number | null;
  axes: AxisMaturity[];
};

const organizationSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  acronym: z.string(),
});

const cycleSchema = z.object({
  organization_id: z.string().min(1),
  organizations: z.union([organizationSchema, z.array(organizationSchema).min(1)]),
});

const processingSchema = z.object({
  status: z.literal("completed"),
  cycles: z.union([cycleSchema, z.array(cycleSchema).min(1)]),
});

const resultRowSchema = z.object({
  created_at: z.string().min(1),
  percentage: z.union([z.number(), z.string()]),
  maturity_level: z.union([z.number(), z.string(), z.null()]),
  cycle_id: z.string().min(1),
  cycle_processing_id: z.string().min(1),
  cycle_processings: z.union([processingSchema, z.array(processingSchema).min(1)]),
});

const axisResultRowSchema = z.object({
  cycle_processing_id: z.string().min(1),
  scope_id: z.string().min(1),
  percentage: z.union([z.number(), z.string()]),
  maturity_level: z.union([z.number(), z.string(), z.null()]),
});

function unwrap<T>(value: T | T[], label: string): T {
  if (Array.isArray(value)) {
    const first = value[0];
    if (!first) {
      throw new Error(`Resultado FAMI por organização: ${label} ausente.`);
    }
    return first;
  }
  return value;
}

function requiredFinite(value: number | string, field: string): number {
  if (typeof value === "string" && value.trim() === "") {
    throw new Error(`Resultado FAMI por organização: ${field} vazio.`);
  }
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Resultado FAMI por organização: ${field} inválido.`);
  }
  return parsed;
}

function optionalLevel(value: number | string | null): number | null {
  if (value == null) return null;
  return requiredFinite(value, "maturity_level");
}

/** Converte o JSON do PostgREST na lista de resultados globais oficiais. */
export function mapOfficialGlobalFamiRows(data: unknown): OfficialGlobalFamiSource[] {
  const parsed = z.array(resultRowSchema).safeParse(data);
  if (!parsed.success) {
    const fields = parsed.error.issues
      .map((issue) => issue.path.join("."))
      .filter(Boolean)
      .join(", ");
    throw new Error(
      fields
        ? `Resultado FAMI por organização em formato inesperado: ${fields}.`
        : "Resultado FAMI por organização em formato inesperado.",
    );
  }

  return parsed.data.map((row) => {
    const processing = unwrap(row.cycle_processings, "processamento");
    const cycle = unwrap(processing.cycles, "diagnóstico");
    const organization = unwrap(cycle.organizations, "organização");
    return {
      organizationId: cycle.organization_id,
      organizationName: organization.name,
      organizationAcronym: organization.acronym,
      percentage: requiredFinite(row.percentage, "percentage"),
      maturityLevel: optionalLevel(row.maturity_level),
      cycleId: row.cycle_id,
      cycleProcessingId: row.cycle_processing_id,
      calculatedAt: row.created_at,
    };
  });
}

/** Converte as linhas de eixo do PostgREST antes de associar o nome congelado. */
export function mapOfficialAxisFamiRows(
  data: unknown,
): Array<Omit<OfficialAxisFamiSource, "axisName">> {
  const parsed = z.array(axisResultRowSchema).safeParse(data);
  if (!parsed.success) {
    throw new Error("Resultado FAMI por eixo em formato inesperado.");
  }
  return parsed.data.map((row) => ({
    cycleProcessingId: row.cycle_processing_id,
    axisId: row.scope_id,
    percentage: requiredFinite(row.percentage, "percentage"),
    maturityLevel: optionalLevel(row.maturity_level),
  }));
}

function compareSources(left: OfficialGlobalFamiSource, right: OfficialGlobalFamiSource): number {
  if (left.calculatedAt !== right.calculatedAt) {
    return left.calculatedAt < right.calculatedAt ? 1 : -1;
  }
  if (left.cycleId !== right.cycleId) {
    return left.cycleId < right.cycleId ? 1 : -1;
  }
  return 0;
}

function rowGroup(row: OrganizationMaturityRow): number {
  if (row.cycleId == null) return 2;
  if (row.maturityLevel == null || row.percentage == null) return 1;
  return 0;
}

function compareRows(left: OrganizationMaturityRow, right: OrganizationMaturityRow): number {
  const groupDelta = rowGroup(left) - rowGroup(right);
  if (groupDelta !== 0) return groupDelta;
  if (
    rowGroup(left) === 0 &&
    left.percentage != null &&
    right.percentage != null &&
    left.percentage !== right.percentage
  ) {
    return right.percentage - left.percentage;
  }
  return left.organizationName.localeCompare(right.organizationName, "pt-BR");
}

/**
 * Monta a comparação do dashboard: um diagnóstico oficial por organização.
 * A média entre órgãos fica em `buildDashboardMaturityIndex`.
 */
export function buildOrganizationMaturityComparison(input: {
  organizations: OrganizationCatalogItem[];
  results: OfficialGlobalFamiSource[];
  year: number | null;
}): OrganizationMaturityComparison {
  const availableYears = Array.from(
    new Set(input.results.map((result) => getCalendarYearBrt(result.calculatedAt))),
  ).sort((left, right) => right - left);

  const inScope =
    input.year == null
      ? input.results
      : input.results.filter((result) => getCalendarYearBrt(result.calculatedAt) === input.year);

  const latestByOrganization = new Map<string, OfficialGlobalFamiSource>();
  for (const result of [...inScope].sort(compareSources)) {
    if (!latestByOrganization.has(result.organizationId)) {
      latestByOrganization.set(result.organizationId, result);
    }
  }

  const rows = new Map<string, OrganizationMaturityRow>();
  for (const organization of input.organizations) {
    rows.set(organization.id, {
      organizationId: organization.id,
      organizationName: organization.name,
      organizationAcronym: organization.acronym,
      percentage: null,
      maturityLevel: null,
      cycleId: null,
      calculatedAt: null,
    });
  }

  for (const result of latestByOrganization.values()) {
    const catalog = rows.get(result.organizationId);
    const hasLevel = result.maturityLevel != null;
    rows.set(result.organizationId, {
      organizationId: result.organizationId,
      organizationName: catalog?.organizationName ?? result.organizationName,
      organizationAcronym: catalog?.organizationAcronym ?? result.organizationAcronym,
      percentage: hasLevel ? result.percentage : null,
      maturityLevel: result.maturityLevel,
      cycleId: result.cycleId,
      calculatedAt: result.calculatedAt,
    });
  }

  return {
    organizations: [...rows.values()].sort(compareRows),
    availableYears,
    processingIds: [...latestByOrganization.values()].map((result) => result.cycleProcessingId),
  };
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * Índice do conjunto de organizações: média dos resultados aplicáveis.
 * Diagnóstico sem nível e eixo não aplicável não entram como zero.
 */
export function buildDashboardMaturityIndex(input: {
  processingIds: string[];
  scores: Array<{ percentage: number; maturityLevel: number | null }>;
  axes: OfficialAxisFamiSource[];
}): DashboardMaturityIndex {
  const processingIds = new Set(input.processingIds);
  const applicableScores = input.scores.flatMap((score) =>
    score.maturityLevel != null ? [score.percentage] : [],
  );
  const overall = mean(applicableScores);

  const grouped = new Map<string, { axisName: string; percentages: number[] }>();
  for (const axis of input.axes) {
    if (!processingIds.has(axis.cycleProcessingId) || axis.maturityLevel == null) continue;
    const axisName = axis.axisName.trim();
    if (!axisName) {
      throw new Error("Índice por eixo recebeu um eixo sem nome.");
    }
    const key = normalizeAxisNameKey(axisName);
    const current = grouped.get(key);
    if (current) {
      current.percentages.push(axis.percentage);
    } else {
      grouped.set(key, { axisName, percentages: [axis.percentage] });
    }
  }

  const axes = sortAxesMaturity(
    [...grouped.values()].flatMap((group) => {
      const percentage = mean(group.percentages);
      if (percentage == null) return [];
      return [
        {
          axisName: group.axisName,
          percentage,
          maturityLevel: levelForPercentage(Math.round(percentage)),
        },
      ];
    }),
  );

  return {
    overallPercentage: overall,
    axes,
  };
}

export function organizationMaturitySummary(rows: OrganizationMaturityRow[]): string {
  const withScore = rows.filter((row) => row.maturityLevel != null).length;
  const notApplicable = rows.filter(
    (row) => row.cycleId != null && row.maturityLevel == null,
  ).length;
  const withoutResult = rows.length - withScore - notApplicable;
  const organizationLabel = rows.length === 1 ? "organização" : "organizações";
  const parts = [`${rows.length} ${organizationLabel}`, `${withScore} com resultado`];
  if (notApplicable > 0) parts.push(`${notApplicable} N/A`);
  parts.push(`${withoutResult} sem resultado`);
  return parts.join(" · ");
}
