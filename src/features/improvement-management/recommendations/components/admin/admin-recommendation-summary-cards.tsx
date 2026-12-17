"use client";

import { AdminMonitoringSummaryCards } from "@/features/improvement-management/monitoring/components/admin-monitoring-summary-cards";
import type { AdminRecommendationSummary } from "@/features/improvement-management/recommendations/admin-presentation";
import type { AdminRecommendationCardFilter } from "@/features/improvement-management/monitoring/types";

type Props = {
  summary: AdminRecommendationSummary;
  activeFilter: AdminRecommendationCardFilter;
  onSelect: (filter: AdminRecommendationCardFilter) => void;
};

export function AdminRecommendationSummaryCards({ summary, activeFilter, onSelect }: Props) {
  return (
    <AdminMonitoringSummaryCards
      ariaLabel="Indicadores do portfólio"
      activeFilter={activeFilter}
      clearFilter={null}
      onSelect={onSelect}
      cards={[
        { id: null, label: "Total no escopo", value: summary.total, hint: "Recomendações visíveis com os filtros atuais", variant: "neutral" },
        { id: "without_plan", label: "Aguardando ação", value: summary.withoutPlan, hint: "Recomendação gerada e ainda sem ação", variant: "warning" },
        { id: "exception_requested", label: "Exceção em análise", value: summary.exceptionRequested, hint: "Decisão institucional ainda pendente", variant: "warning" },
        { id: "dismissed", label: "Dispensada", value: summary.dismissed, hint: "Recomendação dispensada", variant: "neutral" },
      ]}
    />
  );
}
