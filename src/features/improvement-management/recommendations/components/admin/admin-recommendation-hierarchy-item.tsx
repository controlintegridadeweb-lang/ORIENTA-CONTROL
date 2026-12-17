"use client";

import Link from "next/link";
import { useId } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { displayedActionProgress } from "@/features/improvement-management/action-plans/plan-progress";
import { RespondentRecommendationProgress } from "@/features/improvement-management/recommendations/components/respondent/respondent-recommendation-progress";
import { formatRecommendationDate } from "@/features/improvement-management/recommendations/components/respondent/respondent-recommendation-row-utils";
import { recommendationCardType } from "@/features/improvement-management/recommendations/components/recommendation-card-typography";
import {
  recommendationAxisSurface,
  recommendationCardShell,
} from "@/features/improvement-management/recommendations/components/recommendation-list-surface";
import { toAdminRecommendationCardViewModel } from "@/features/improvement-management/recommendations/components/admin/admin-recommendation-card-view-model";
import {
  RECOMMENDATION_CARD_LABELS,
  shortRecommendationStatusLabel,
} from "@/features/improvement-management/recommendations/components/respondent/recommendation-card-view-model";
import type { RecommendationStatus } from "@/features/improvement-management/recommendations/schemas";
import type { AdminRecommendationItem } from "@/features/improvement-management/recommendations/admin-presentation";
import { currentAdminListPath } from "@/shared/navigation/admin-navigation-context";
import { formSurface } from "@/shared/layout/form-surface";

type Props = {
  item: AdminRecommendationItem;
  recommendationDisplayCode: string;
  showOrganization?: boolean;
};

const STATUS_CHIP: Record<RecommendationStatus, string> = {
  generated: "border-slate-300 bg-slate-50 text-slate-700",
  in_action_plan: "border-amber-300 bg-amber-50 text-amber-900",
  awaiting_approval: "border-amber-300 bg-amber-50 text-amber-900",
  adjustment_requested: "border-rose-300 bg-rose-50 text-rose-800",
  exception_requested: "border-amber-300 bg-amber-50 text-amber-900",
  completed: "border-emerald-300 bg-emerald-50 text-emerald-800",
  dismissed: "border-slate-300 bg-slate-100 text-slate-600",
};

function statusLabel(item: AdminRecommendationItem): string {
  if (item.recommendationStatus === "generated" && !item.canCreateActionPlan) {
    return "Aguardando liberação";
  }
  return shortRecommendationStatusLabel(item.recommendationStatus);
}

export function AdminRecommendationHierarchyItem({
  item,
  recommendationDisplayCode,
  showOrganization = true,
}: Props) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const returnTo = currentAdminListPath(pathname, searchParams.toString());
  const viewModel = toAdminRecommendationCardViewModel(item, recommendationDisplayCode, {
    returnTo,
    showOrganization,
  });
  const baseId = useId();
  const formId = `${baseId}-form`;
  const organizationId = `${baseId}-organization`;
  const questionId = `${baseId}-question`;
  const codeId = `${baseId}-code`;
  const surface = recommendationAxisSurface(item.axisName);
  const formLine = viewModel.formVersionLabel
    ? `${viewModel.formLabel} - ${viewModel.formVersionLabel}`
    : viewModel.formLabel;
  const recommendationLabel = viewModel.recommendationDisplayCode
    ? `${RECOMMENDATION_CARD_LABELS.recommendation} ${viewModel.recommendationDisplayCode}`
    : RECOMMENDATION_CARD_LABELS.recommendation;
  const plan =
    item.plans.find((entry) => entry.id === item.planId) ?? item.plans[0] ?? null;
  const observations = plan?.observations?.trim() || "";
  const actionCount = item.plans.length;
  const progress = displayedActionProgress(
    item.progress ?? 0,
    item.recommendationStatus === "adjustment_requested",
  );
  const updatedIso = item.updatedAt ?? item.recommendationCreatedAt ?? undefined;
  const lastUpdatedLabel = updatedIso ? formatRecommendationDate(updatedIso) : "";
  const showLastUpdate = Boolean(lastUpdatedLabel && lastUpdatedLabel !== "—");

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
              <p className={recommendationCardType.content}>{formLine}</p>
            </section>

            {viewModel.organizationName ? (
              <section aria-labelledby={organizationId} className="space-y-1">
                <h4 id={organizationId} className={recommendationCardType.caption}>
                  {RECOMMENDATION_CARD_LABELS.organization}
                </h4>
                <p className={recommendationCardType.content}>{viewModel.organizationName}</p>
              </section>
            ) : null}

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
                {recommendationLabel}
              </h3>
              <span
                className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-xs font-normal leading-none ${STATUS_CHIP[item.recommendationStatus]}`}
              >
                {statusLabel(item)}
              </span>
            </header>

            <p className={`${recommendationCardType.content} whitespace-pre-wrap`}>
              {viewModel.recommendationText}
            </p>

            {observations ? (
              <div className="space-y-1 pt-2">
                <h4 className={recommendationCardType.caption}>
                  {RECOMMENDATION_CARD_LABELS.observations}
                </h4>
                <p className={`${recommendationCardType.content} whitespace-pre-wrap`}>
                  {observations}
                </p>
              </div>
            ) : null}
          </section>

          <div className="flex flex-col gap-4 pt-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1 space-y-3">
              {actionCount > 0 || showLastUpdate ? (
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                  {actionCount > 0 ? (
                    <div>
                      <dt className={recommendationCardType.caption}>
                        {RECOMMENDATION_CARD_LABELS.actionsCount}
                      </dt>
                      <dd className="mt-1 text-sm font-normal text-slate-800">{actionCount}</dd>
                    </div>
                  ) : null}
                  {actionCount > 0 ? (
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
                  {showLastUpdate ? (
                    <div>
                      <dt className={recommendationCardType.caption}>
                        {RECOMMENDATION_CARD_LABELS.lastUpdate}
                      </dt>
                      <dd className="mt-1 text-sm font-normal text-slate-800">
                        <time dateTime={updatedIso}>{lastUpdatedLabel}</time>
                      </dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}
            </div>
            <Link
              href={viewModel.primaryAction.href}
              className={
                viewModel.primaryAction.variant === "primary"
                  ? `${formSurface.primaryButtonSm} w-full shrink-0 sm:w-auto`
                  : `${formSurface.secondaryButtonSm} w-full shrink-0 sm:w-auto`
              }
            >
              {viewModel.primaryAction.label}
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
