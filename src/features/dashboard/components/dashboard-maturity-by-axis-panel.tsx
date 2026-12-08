"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { InlineLoader } from "@/shared/ui/components/loading";
import {
  loadRecommendationFilters,
  type RecommendationFilterOptions,
} from "@/features/improvement-management";
import { AxisBarChart } from "@/shared/ui/charts/axis-bar-chart";
import { SectionHeader } from "@/shared/ui/components/section-header";
import { YearSelect } from "@/shared/ui/components/year-select";
import type { AxisMaturity } from "@/features/fami";
import { getCalendarYearBrt } from "@/features/fami/fami-year";
import { maturityLevelVariant } from "@/features/fami/maturity-level-variants";
import { RespondentFamiLevelBadge } from "@/features/fami/components/respondent/respondent-fami-level-badge";
import { levelFromPercentage } from "@/features/fami/respondent-presentation";
import { fetchDashboardMaturityByAxis } from "@/features/dashboard/client";
import type { OrganizationMaturityRow } from "@/features/dashboard/maturity-by-organization";
import { formSurface } from "@/shared/layout/form-surface";
import { FamiScopeBanner } from "./fami-scope-banner";

type ScopeMeta = {
  cycleId: string | null;
  formId: string | null;
  formName: string | null;
  cycleState: string | null;
  isOfficialScore: boolean;
  applicableQuestions: number;
  waivedQuestions: number;
  notApplicableResponses: number;
  calculatedAt: string | null;
  overallPercentage: number | null;
  snapshotYearApplied: number | null;
};

const EMPTY_SCOPE_META: ScopeMeta = {
  cycleId: null,
  formId: null,
  formName: null,
  cycleState: null,
  isOfficialScore: false,
  applicableQuestions: 0,
  waivedQuestions: 0,
  notApplicableResponses: 0,
  calculatedAt: null,
  overallPercentage: null,
  snapshotYearApplied: null,
};

type PanelSnapshot = {
  filterKey: string;
  axes: AxisMaturity[];
  organizations: OrganizationMaturityRow[];
  availableYears: number[];
  scopeMeta: ScopeMeta;
};

type Props = {
  initialAxes: AxisMaturity[];
  initialOrganizations?: OrganizationMaturityRow[];
  initialAvailableYears?: number[];
  initialOverallPercentage?: number | null;
  filterOptions?: RecommendationFilterOptions;
};

function filterKey(organizationId: string, year: number | null): string {
  return `${organizationId}|${year ?? ""}`;
}

function scopeMetaFromResponse(response: {
  cycleId: string | null;
  formId: string | null;
  formName: string | null;
  cycleState: string | null;
  isOfficialScore: boolean;
  applicableQuestions: number;
  waivedQuestions: number;
  notApplicableResponses: number;
  calculatedAt: string | null;
  overallPercentage: number | null;
  snapshotYearApplied: number | null;
}): ScopeMeta {
  return {
    cycleId: response.cycleId,
    formId: response.formId,
    formName: response.formName,
    cycleState: response.cycleState,
    isOfficialScore: response.isOfficialScore,
    applicableQuestions: response.applicableQuestions,
    waivedQuestions: response.waivedQuestions,
    notApplicableResponses: response.notApplicableResponses,
    calculatedAt: response.calculatedAt,
    overallPercentage: response.overallPercentage,
    snapshotYearApplied: response.snapshotYearApplied,
  };
}

/**
 * "Todas as organizações" mostra o índice geral, o índice por eixo e cada órgão.
 * Uma organização abre o diagnóstico oficial dela.
 */
export function DashboardMaturityByAxisPanel({
  initialAxes,
  initialOrganizations = [],
  initialAvailableYears = [],
  initialOverallPercentage = null,
  filterOptions: filterOptionsProp,
}: Props) {
  const [filters, setFilters] = useState<RecommendationFilterOptions | null>(
    filterOptionsProp ?? null,
  );
  const [filterError, setFilterError] = useState<string | null>(null);
  const [organizationId, setOrganizationId] = useState("");
  const [closingYearFilter, setClosingYearFilter] = useState<number | null>(null);
  const [snapshot, setSnapshot] = useState<PanelSnapshot>({
    filterKey: filterKey("", null),
    axes: initialAxes,
    organizations: initialOrganizations,
    availableYears: initialAvailableYears,
    scopeMeta: { ...EMPTY_SCOPE_META, overallPercentage: initialOverallPercentage },
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (filterOptionsProp) return;
    void loadRecommendationFilters()
      .then(setFilters)
      .catch((e: unknown) =>
        setFilterError(e instanceof Error ? e.message : "Falha ao carregar organizações."),
      );
  }, [filterOptionsProp]);

  const requestId = useRef(0);
  const load = useCallback(async (orgId: string, yearSnapshot: number | null) => {
    const current = requestId.current + 1;
    requestId.current = current;
    const key = filterKey(orgId, yearSnapshot);
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboardMaturityByAxis(orgId || null, {
        year: yearSnapshot ?? undefined,
      });
      if (requestId.current !== current) return;
      setSnapshot({
        filterKey: key,
        axes: res.items,
        organizations: res.organizations,
        availableYears: res.availableYears,
        scopeMeta:
          res.scope === "organization"
            ? scopeMetaFromResponse(res)
            : {
                ...EMPTY_SCOPE_META,
                overallPercentage: res.overallPercentage,
                snapshotYearApplied: res.snapshotYearApplied,
              },
      });
    } catch (e: unknown) {
      if (requestId.current !== current) return;
      setError(e instanceof Error ? e.message : "Falha ao carregar.");
      setSnapshot({
        filterKey: key,
        axes: [],
        organizations: [],
        availableYears: [],
        scopeMeta: EMPTY_SCOPE_META,
      });
    } finally {
      if (requestId.current === current) setLoading(false);
    }
  }, []);

  const skipInitialLoad = useRef(true);
  useEffect(() => {
    if (skipInitialLoad.current) {
      skipInitialLoad.current = false;
      return;
    }
    void load(organizationId, closingYearFilter);
  }, [organizationId, closingYearFilter, load]);

  const currentKey = filterKey(organizationId, closingYearFilter);
  const dataIsCurrent = snapshot.filterKey === currentKey;
  const scopeMeta = dataIsCurrent ? snapshot.scopeMeta : EMPTY_SCOPE_META;
  const axes = dataIsCurrent ? snapshot.axes : [];
  const organizations = dataIsCurrent ? snapshot.organizations : [];
  const availableYears = dataIsCurrent ? snapshot.availableYears : [];
  const showingAllOrganizations = organizationId === "";

  const globalScore =
    scopeMeta.overallPercentage != null ? Math.round(scopeMeta.overallPercentage) : null;
  const hasOfficialNotApplicableResult =
    scopeMeta.isOfficialScore && scopeMeta.cycleId != null && globalScore == null;

  const showResultStrip =
    !showingAllOrganizations &&
    dataIsCurrent &&
    !loading &&
    (globalScore != null || hasOfficialNotApplicableResult || Boolean(scopeMeta.cycleId));

  const yearFilterHint = showingAllOrganizations
    ? "Opcional: para cada organização, mostra o processamento mais recente daquele ano."
    : "Opcional: mostra o processamento mais recente daquele ano para a organização selecionada.";

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col gap-4">
      <SectionHeader
        kicker="Resultado FAMI"
        title={showingAllOrganizations ? "Índice de maturidade" : "Maturidade por eixo"}
        description={
          showingAllOrganizations
            ? "Índice geral e por eixo do conjunto, com o Resultado FAMI de cada organização."
            : "Resultado FAMI do diagnóstico concluído mais recente da organização selecionada."
        }
      />

      <div
        className={`flex min-h-0 flex-1 flex-col ${formSurface.dashboardPanel} ${formSurface.dashboardPanelPadding}`}
      >
        <div className="flex flex-col gap-6">
          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
              <label className={`min-w-0 w-full ${formSurface.fieldGroup}`}>
                <span className={formSurface.label}>Organização</span>
                <select
                  value={organizationId}
                  onChange={(event) => {
                    setClosingYearFilter(null);
                    setOrganizationId(event.target.value);
                  }}
                  className={`${formSurface.inputSelect} w-full`}
                >
                  <option value="">Todas as organizações</option>
                  {filters?.organizations.map((organization) => (
                    <option key={organization.id} value={organization.id}>
                      {organization.name}
                    </option>
                  ))}
                </select>
                <span className="invisible text-micro leading-relaxed" aria-hidden>
                  {yearFilterHint}
                </span>
              </label>

              <YearSelect
                id="dashboard-fami-closing-year"
                label="Ano do processamento FAMI"
                hint={yearFilterHint}
                years={availableYears}
                value={closingYearFilter}
                onChange={setClosingYearFilter}
                disabled={loading || !dataIsCurrent}
                className="min-w-0 w-full"
              />
            </div>
            {loading ? (
              <InlineLoader
                label="Atualizando…"
                className="inline-flex items-center gap-2 text-sm text-slate-500"
              />
            ) : null}
          </div>

          {filterError ? <p className="text-sm text-rose-600">{filterError}</p> : null}
          {error ? <p className="text-sm text-rose-600">{error}</p> : null}

          {!dataIsCurrent ? (
            <div className="flex h-[260px] items-center justify-center">
              <InlineLoader
                label="Carregando o Resultado FAMI…"
                className="inline-flex items-center gap-2 text-sm text-slate-500"
              />
            </div>
          ) : showingAllOrganizations ? (
            <div className="flex flex-col gap-6">
              <OrganizationMaturityIndex
                overallPercentage={scopeMeta.overallPercentage}
                axes={axes}
              />
              <OrganizationMaturityList
                rows={organizations}
                yearFiltered={closingYearFilter != null}
              />
            </div>
          ) : (
            <OrganizationAxisDetail
              organizationId={organizationId}
              scopeMeta={scopeMeta}
              axes={axes}
              globalScore={globalScore}
              hasOfficialNotApplicableResult={hasOfficialNotApplicableResult}
              showResultStrip={showResultStrip}
            />
          )}
        </div>
      </div>
    </section>
  );
}

function maturityGroup(row: OrganizationMaturityRow): 0 | 1 | 2 {
  if (row.cycleId == null) return 2;
  if (row.maturityLevel == null || row.percentage == null) return 1;
  return 0;
}

function sectionLabelForGroup(group: 1 | 2, yearFiltered: boolean): string {
  if (group === 1) return "Não aplicável";
  return yearFiltered ? "Sem resultado neste ano" : "Sem resultado FAMI";
}

function famiLevelTone(level: number | null) {
  if (level === 1 || level === 2 || level === 3 || level === 4 || level === 5) {
    return maturityLevelVariant(level);
  }
  return null;
}

const maturityColumns =
  "grid grid-cols-[2.25rem_minmax(0,1fr)_8.75rem_auto_1.25rem] items-center gap-3 px-4";
const maturityRowGrid = `${maturityColumns} py-3`;

function listOrganizationMaturityRows(rows: OrganizationMaturityRow[], yearFiltered: boolean) {
  let rank = 0;
  let previousGroup = -1;
  return rows.map((row) => {
    const group = maturityGroup(row);
    const sectionLabel =
      previousGroup >= 0 && group !== previousGroup && group !== 0
        ? sectionLabelForGroup(group, yearFiltered)
        : null;
    previousGroup = group;
    return {
      row,
      sectionLabel,
      rank: group === 0 ? ++rank : null,
    };
  });
}

function OrganizationMaturityIndex({
  overallPercentage,
  axes,
}: {
  overallPercentage: number | null;
  axes: AxisMaturity[];
}) {
  if (overallPercentage == null) {
    return (
      <p className={formSurface.messageNeutral}>
        Nenhum diagnóstico aplicável para montar o índice geral e o índice por eixo.
      </p>
    );
  }

  const shown = Math.round(overallPercentage);
  const level = levelFromPercentage(shown);
  const tone = famiLevelTone(level);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">Índice geral</p>
          <div className="mt-1 flex items-center gap-2">
            <p className={`text-3xl font-semibold tabular-nums tracking-tight ${tone?.text ?? "text-slate-900"}`}>
              {shown}%
            </p>
            <RespondentFamiLevelBadge level={level} size="md" />
          </div>
        </div>
        <p className="max-w-sm text-xs leading-relaxed text-slate-500">
          Média dos diagnósticos oficiais mais recentes que têm resultado aplicável.
        </p>
      </div>
      <div>
        <p className="text-sm font-semibold text-slate-800">Índice por eixo</p>
        <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
          Média das organizações em que o eixo é aplicável.
        </p>
        <div className="mt-2 h-[220px]">
          <AxisBarChart data={axes} density="compact" />
        </div>
      </div>
    </div>
  );
}

function OrganizationMaturityList({
  rows,
  yearFiltered,
}: {
  rows: OrganizationMaturityRow[];
  yearFiltered: boolean;
}) {
  if (rows.length === 0) {
    return (
      <p className={formSurface.messageNeutral}>
        Nenhuma organização cadastrada para comparar o Resultado FAMI.
      </p>
    );
  }

  const listed = listOrganizationMaturityRows(rows, yearFiltered);

  return (
    <div className="max-h-[32rem] overflow-auto rounded-xl border border-slate-200">
      <div
        className={`${maturityColumns} sticky top-0 z-10 border-b border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-500`}
      >
        <span>Pos.</span>
        <span>Organização</span>
        <span>Resultado</span>
        <span>Nível</span>
        <span className="sr-only">Abrir</span>
      </div>
      <ul aria-label="Resultado FAMI por organização">
        {listed.map(({ row, sectionLabel, rank: position }) => (
          <Fragment key={row.organizationId}>
            {sectionLabel ? (
              <li className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-500">
                {sectionLabel}
              </li>
            ) : null}
            <OrganizationMaturityItem row={row} position={position} />
          </Fragment>
        ))}
      </ul>
    </div>
  );
}

function OrganizationMaturityItem({
  row,
  position,
}: {
  row: OrganizationMaturityRow;
  position: number | null;
}) {
  const score = row.maturityLevel != null && row.percentage != null ? Math.round(row.percentage) : null;
  const tone = famiLevelTone(row.maturityLevel);
  const year = row.calculatedAt ? getCalendarYearBrt(row.calculatedAt) : null;
  const detail =
    row.organizationAcronym && row.organizationAcronym !== row.organizationName
      ? row.organizationAcronym
      : null;
  const barWidth = score == null ? 0 : Math.max(0, Math.min(100, score));
  const href = row.cycleId
    ? `/admin/maturidade?organizationId=${encodeURIComponent(row.organizationId)}&cycleId=${encodeURIComponent(row.cycleId)}`
    : null;

  const content = (
    <>
      <span className="text-sm tabular-nums text-slate-400">{position ?? "—"}</span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-slate-900">{row.organizationName}</span>
        {detail || year ? (
          <span className="mt-0.5 block truncate text-xs text-slate-500">
            {[detail, year ? String(year) : null].filter(Boolean).join(" · ")}
          </span>
        ) : null}
      </span>
      <span className="min-w-0">
        {score != null && tone ? (
          <>
            <span className={`block text-sm font-semibold tabular-nums ${tone.text}`}>{score}%</span>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-200/80">
              <span className={`block h-full rounded-full ${tone.accent}`} style={{ width: `${barWidth}%` }} />
            </span>
          </>
        ) : (
          <span className="text-sm text-slate-500">{row.cycleId ? "Não aplicável" : "Sem resultado"}</span>
        )}
      </span>
      <span>
        {row.cycleId ? (
          <RespondentFamiLevelBadge level={row.maturityLevel} size="sm" />
        ) : (
          <span className="text-sm text-slate-400">—</span>
        )}
      </span>
      <ChevronRight className={`h-4 w-4 ${href ? "text-slate-400" : "text-transparent"}`} aria-hidden />
    </>
  );

  if (!href) {
    return <li className={`${maturityRowGrid} border-b border-slate-100 last:border-b-0`}>{content}</li>;
  }

  return (
    <li className="border-b border-slate-100 last:border-b-0">
      <Link
        href={href}
        aria-label={`Abrir Resultado FAMI de ${row.organizationName}`}
        className={`${maturityRowGrid} transition hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand`}
      >
        {content}
      </Link>
    </li>
  );
}

function OrganizationAxisDetail({
  organizationId,
  scopeMeta,
  axes,
  globalScore,
  hasOfficialNotApplicableResult,
  showResultStrip,
}: {
  organizationId: string;
  scopeMeta: ScopeMeta;
  axes: AxisMaturity[];
  globalScore: number | null;
  hasOfficialNotApplicableResult: boolean;
  showResultStrip: boolean;
}) {
  return (
    <>
      <FamiScopeBanner
        formName={scopeMeta.formName}
        cycleState={scopeMeta.cycleState}
        isOfficialScore={scopeMeta.isOfficialScore}
        applicableQuestions={scopeMeta.applicableQuestions}
        waivedQuestions={scopeMeta.waivedQuestions}
        notApplicableResponses={scopeMeta.notApplicableResponses}
        snapshotYearApplied={scopeMeta.snapshotYearApplied}
        calculatedAt={scopeMeta.calculatedAt}
      />

      {showResultStrip ? (
        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {globalScore != null ? (
              <span className="inline-flex items-center rounded-lg bg-brand-50 px-2.5 py-1.5 text-sm font-semibold text-brand-800 ring-1 ring-inset ring-brand-100">
                Resultado FAMI {globalScore}%
              </span>
            ) : hasOfficialNotApplicableResult ? (
              <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1.5 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                Resultado FAMI N/A
              </span>
            ) : null}
            {hasOfficialNotApplicableResult ? (
              <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1.5 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                Sem eixos aplicáveis
              </span>
            ) : null}
          </div>
          {scopeMeta.cycleId ? (
            <Link
              href={`/admin/maturidade?organizationId=${encodeURIComponent(organizationId)}&cycleId=${encodeURIComponent(scopeMeta.cycleId)}`}
              className="text-sm font-semibold text-brand-800 hover:underline"
            >
              Abrir Resultado FAMI completo
            </Link>
          ) : null}
        </div>
      ) : null}

      <div className="h-[260px] md:h-[280px]">
        <AxisBarChart data={axes} density="compact" />
      </div>
    </>
  );
}
