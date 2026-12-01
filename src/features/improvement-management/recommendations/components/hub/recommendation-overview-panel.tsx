"use client";

import { OverviewStrategicLayout } from "./overview-strategic-layout";
import { useRecommendationDetailContext } from "./recommendation-detail-context";
import { RecommendationExceptionPanel } from "./recommendation-exception-panel";

export function RecommendationOverviewPanel() {
  const ctx = useRecommendationDetailContext();
  const row = ctx.row;

  if (!row) return null;

  return (
    <div className="space-y-8">
      <OverviewStrategicLayout row={row} />
      <RecommendationExceptionPanel />
    </div>
  );
}
