import { recommendationCardType } from "@/features/improvement-management/recommendations/components/recommendation-card-typography";
import { RespondentRecommendationProgress } from "@/features/improvement-management/recommendations/components/respondent/respondent-recommendation-progress";
import type { MonitoringActionBar } from "./monitoring-chart-model";

type Props = {
  bars: MonitoringActionBar[];
  accent: string;
  soft: string;
};

export function ActionProgressChart({ bars, accent, soft }: Props) {
  if (bars.length === 0) {
    return <p className={recommendationCardType.content}>Nenhuma ação para exibir.</p>;
  }

  return (
    <ul className="space-y-3" aria-label="Progresso por ação">
      {bars.map((bar) => {
        const progress = Math.max(0, Math.min(100, Math.round(bar.progress)));
        return (
          <li key={bar.id} className="flex items-center gap-3 border-t border-slate-100 pt-3">
            <span
              className="inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-xs font-normal"
              style={{ backgroundColor: soft, color: accent }}
            >
              {bar.label}
            </span>
            <p className={`${recommendationCardType.content} min-w-0 flex-1`}>
              <span className="sr-only">{bar.label} · </span>
              {bar.title}
            </p>
            <div className="hidden w-24 shrink-0 sm:block">
              <RespondentRecommendationProgress
                value={progress}
                size="sm"
                ariaLabel={`${bar.label}: ${progress} por cento`}
              />
            </div>
            <span className="w-10 shrink-0 text-right text-sm font-normal tabular-nums text-slate-800">
              {progress}%
            </span>
          </li>
        );
      })}
    </ul>
  );
}
