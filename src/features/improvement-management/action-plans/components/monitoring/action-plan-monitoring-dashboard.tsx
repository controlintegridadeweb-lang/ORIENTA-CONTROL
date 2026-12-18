import { computeActionPlanMetrics } from "@/features/improvement-management/action-plans/plan-metrics";
import { recommendationCardType } from "@/features/improvement-management/recommendations/components/recommendation-card-typography";
import { recommendationAxisSurface } from "@/features/improvement-management/recommendations/components/recommendation-list-surface";
import { RespondentRecommendationProgress } from "@/features/improvement-management/recommendations/components/respondent/respondent-recommendation-progress";
import {
  OverviewBlockTitle,
  OverviewCardShell,
  overviewStack,
} from "@/features/improvement-management/recommendations/components/hub/overview-section-primitives";
import { ActionProgressChart } from "./action-progress-chart";
import {
  monitoringActionBars,
  monitoringSituationSlices,
  type MonitoringChartItem,
} from "./monitoring-chart-model";

type Props = {
  items: MonitoringChartItem[];
  description: string;
  axisName?: string;
  /** Quando a página já identifica o monitoramento, o painel começa direto nos números. */
  showHeading?: boolean;
  /** A lista de ações da página já mostra o percentual de cada uma. */
  showActionBars?: boolean;
};

const GROUP_LABELS: Record<string, readonly [string, string]> = {
  not_started: ["Não iniciada", "Não iniciadas"],
  in_progress: ["Em andamento", "Em andamento"],
  completed: ["Concluída", "Concluídas"],
  overdue: ["Em atraso", "Em atraso"],
  cancelled: ["Cancelada", "Canceladas"],
};

function groupLabel(key: string, count: number): string {
  const forms = GROUP_LABELS[key];
  if (!forms) return key;
  return count === 1 ? forms[0] : forms[1];
}

type Fact = {
  key: string;
  value: number;
  label: string;
};

export function ActionPlanMonitoringDashboard({
  items,
  description,
  axisName = "",
  showHeading = true,
  showActionBars = true,
}: Props) {
  if (items.length === 0) return null;

  const actions = items.map((item) => item.action);
  const metrics = computeActionPlanMetrics(actions);
  const slices = monitoringSituationSlices(actions);
  const bars = showActionBars ? monitoringActionBars(items) : [];
  const surface = recommendationAxisSurface(axisName);
  const facts: Fact[] = [
    {
      key: "total",
      value: metrics.total,
      label: metrics.total === 1 ? "Ação" : "Ações",
    },
    ...slices
      .filter((slice) => slice.value > 0)
      .map((slice) => ({
        key: slice.key,
        value: slice.value,
        label: groupLabel(slice.key, slice.value),
      })),
  ];

  if (!facts.some((fact) => fact.key === "overdue")) {
    facts.push({
      key: "overdue",
      value: 0,
      label: "Em atraso",
    });
  }

  return (
    <section
      aria-labelledby={showHeading ? "monitoring-dashboard-heading" : undefined}
      aria-label={showHeading ? undefined : "Visão geral do monitoramento"}
      className={overviewStack}
    >
      {showHeading ? (
        <OverviewBlockTitle
          id="monitoring-dashboard-heading"
          title="Monitoramento"
          description={description}
        />
      ) : null}
      <OverviewCardShell accentColor={surface.accent}>
        <h3 className={recommendationCardType.title}>Situação das ações</h3>
        <dl className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-4">
          {facts.map((fact) => (
            <div key={fact.key} className="min-w-0 space-y-1">
              <dt className={recommendationCardType.caption}>{fact.label}</dt>
              <dd className={recommendationCardType.content}>{fact.value}</dd>
            </div>
          ))}
        </dl>
        <div
          className="space-y-2 rounded-lg px-3 py-3"
          style={{ backgroundColor: surface.soft }}
        >
          <h3 className={recommendationCardType.caption}>Execução média</h3>
          <div className="flex items-center gap-3">
            <span className="shrink-0 text-sm font-normal tabular-nums text-slate-800">
              {metrics.progress}%
            </span>
            <div className="min-w-0 flex-1">
              <RespondentRecommendationProgress
                value={metrics.progress}
                size="md"
                ariaLabel={`Execução média de ${metrics.progress} por cento`}
              />
            </div>
          </div>
        </div>
      </OverviewCardShell>
      {showActionBars ? (
        <OverviewCardShell accentColor={surface.accent}>
          <h3 className={recommendationCardType.title}>Progresso por ação</h3>
          <ActionProgressChart bars={bars} accent={surface.accent} soft={surface.soft} />
        </OverviewCardShell>
      ) : null}
    </section>
  );
}
