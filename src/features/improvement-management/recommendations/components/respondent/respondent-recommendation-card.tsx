"use client";

import Link from "next/link";
import { useId } from "react";
import { ArrowRight } from "lucide-react";
import { RespondentRecommendationProgress } from "@/features/improvement-management/recommendations/components/respondent/respondent-recommendation-progress";
import { recommendationCardType } from "@/features/improvement-management/recommendations/components/recommendation-card-typography";
import {
  recommendationAxisSurface,
  recommendationCardShell,
} from "@/features/improvement-management/recommendations/components/recommendation-list-surface";
import {
  RECOMMENDATION_CARD_LABELS,
  type RecommendationCardViewModel,
} from "@/features/improvement-management/recommendations/components/respondent/recommendation-card-view-model";
import { formSurface } from "@/shared/layout/form-surface";

type Props = {
  viewModel: RecommendationCardViewModel;
  recommendationType?: string;
};

const STATUS_CHIP: Record<RecommendationCardViewModel["status"], string> = {
  generated: "border-slate-300 bg-slate-50 text-slate-700",
  in_action_plan: "border-amber-300 bg-amber-50 text-amber-900",
  awaiting_approval: "border-amber-300 bg-amber-50 text-amber-900",
  adjustment_requested: "border-rose-300 bg-rose-50 text-rose-800",
  exception_requested: "border-amber-300 bg-amber-50 text-amber-900",
  completed: "border-emerald-300 bg-emerald-50 text-emerald-800",
  dismissed: "border-slate-300 bg-slate-100 text-slate-600",
};

function recommendationCode(viewModel: RecommendationCardViewModel): string {
  return viewModel.recommendationDisplayCode
    ? `${RECOMMENDATION_CARD_LABELS.recommendation} ${viewModel.recommendationDisplayCode}`
    : RECOMMENDATION_CARD_LABELS.recommendation;
}

function formLine(viewModel: RecommendationCardViewModel): string {
  return viewModel.formVersionLabel
    ? `${viewModel.formLabel} - ${viewModel.formVersionLabel}`
    : viewModel.formLabel;
}

export function RespondentRecommendationCard({ viewModel }: Props) {
  const baseId = useId();
  const formId = `${baseId}-form`;
  const questionId = `${baseId}-question`;
  const codeId = `${baseId}-code`;
  const progress = viewModel.progressPercent ?? 0;
  const primaryAction = viewModel.primaryAction;
  const surface = recommendationAxisSurface(viewModel.axisName);

  return (
    <article className={recommendationCardShell.article} aria-labelledby={codeId}>
      <span
        aria-hidden
        className={recommendationCardShell.accentRail}
        style={{ backgroundColor: surface.accent }}
      />
      <div className={`${recommendationCardShell.body} pl-5 sm:pl-6`}>
        <div className="divide-y divide-slate-100">
          <div className="space-y-4 pb-4">
            <section aria-labelledby={formId} className="space-y-1">
              <h4 id={formId} className={recommendationCardType.caption}>
                {RECOMMENDATION_CARD_LABELS.form}
              </h4>
              <p className={recommendationCardType.content}>{formLine(viewModel)}</p>
            </section>

            <section aria-labelledby={questionId} className="space-y-1">
              <h4 id={questionId} className={recommendationCardType.caption}>
                {RECOMMENDATION_CARD_LABELS.motivatingQuestion}
              </h4>
              <p className={`${recommendationCardType.content} whitespace-pre-wrap`}>
                {viewModel.originQuestion || "—"}
              </p>
            </section>
          </div>

          <section aria-labelledby={codeId} className="space-y-2 py-4">
            <header className="flex items-start justify-between gap-3">
              <h3 id={codeId} className={recommendationCardType.title}>
                {recommendationCode(viewModel)}
              </h3>
              <span
                className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-xs font-normal leading-none ${STATUS_CHIP[viewModel.status]}`}
              >
                {viewModel.statusLabel}
              </span>
            </header>

            <p className={`${recommendationCardType.content} whitespace-pre-wrap`}>
              {viewModel.recommendationText}
            </p>

            {viewModel.secondaryDetails?.observations ? (
              <div className="space-y-1 pt-2">
                <h4 className={recommendationCardType.caption}>
                  {RECOMMENDATION_CARD_LABELS.observations}
                </h4>
                <p className={`${recommendationCardType.content} whitespace-pre-wrap`}>
                  {viewModel.secondaryDetails.observations}
                </p>
              </div>
            ) : null}
          </section>

          <div className="flex flex-col gap-4 pt-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1 space-y-3">
              {viewModel.guidance ? (
                <p className={recommendationCardType.content}>{viewModel.guidance}</p>
              ) : null}
              {viewModel.actionCount > 0 || viewModel.lastUpdatedLabel ? (
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                  {viewModel.actionCount > 0 ? (
                    <div>
                      <dt className={recommendationCardType.caption}>
                        {RECOMMENDATION_CARD_LABELS.actionsCount}
                      </dt>
                      <dd className="mt-1 text-sm font-normal text-slate-800">
                        {viewModel.actionCount}
                      </dd>
                    </div>
                  ) : null}
                  {viewModel.actionCount > 0 ? (
                    <div>
                      <dt className={recommendationCardType.caption}>
                        {RECOMMENDATION_CARD_LABELS.progressState}
                      </dt>
                      <dd className="mt-1 flex max-w-[9rem] items-center gap-2">
                        <div className="min-w-0 flex-1">
                          <RespondentRecommendationProgress
                            value={progress}
                            size="sm"
                            ariaLabel={RECOMMENDATION_CARD_LABELS.progressState}
                          />
                        </div>
                        <span className="shrink-0 text-sm font-normal tabular-nums text-slate-800">
                          {progress}%
                        </span>
                      </dd>
                    </div>
                  ) : null}
                  {viewModel.lastUpdatedLabel ? (
                    <div>
                      <dt className={recommendationCardType.caption}>
                        {RECOMMENDATION_CARD_LABELS.lastUpdate}
                      </dt>
                      <dd className="mt-1 text-sm font-normal text-slate-800">
                        <time dateTime={viewModel.lastUpdatedIso}>{viewModel.lastUpdatedLabel}</time>
                      </dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}
            </div>
            {primaryAction ? (
              <Link
                href={primaryAction.href}
                className={
                  primaryAction.variant === "primary"
                    ? `${formSurface.primaryButtonSm} w-full shrink-0 sm:w-auto`
                    : `${formSurface.secondaryButtonSm} w-full shrink-0 sm:w-auto`
                }
              >
                {primaryAction.label}
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}
