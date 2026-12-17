import {
  summarize,
  type AdminRecommendationItem,
} from "@/features/improvement-management/recommendations/admin-presentation";
import type { ParsedAdminRecommendationMonitoringQuery } from "./schemas";
import type { AdminRecommendationMonitoringResult } from "./types";

function recommendationCardMatches(
  item: AdminRecommendationItem,
  card: NonNullable<ParsedAdminRecommendationMonitoringQuery["cardFilter"]>,
): boolean {
  if (card === "without_plan") {
    return !item.hasPlan && item.recommendationStatus === "generated";
  }
  if (card === "exception_requested") return item.recommendationStatus === "exception_requested";
  return item.recommendationStatus === "dismissed";
}

/** Recorte local usado enquanto a função publicada ainda devolve o resumo antigo. */
export function pageRecommendationItems(
  items: AdminRecommendationItem[],
  options: {
    page: number;
    pageSize: number;
    layout: "list" | "organization";
    cardFilter: ParsedAdminRecommendationMonitoringQuery["cardFilter"] | null;
    selectedCycleLabel: string | null;
  },
): AdminRecommendationMonitoringResult {
  const pageSize = Math.max(1, options.pageSize);
  const summary = summarize(items);
  const cardFilter = options.cardFilter;
  const visible = cardFilter
    ? items.filter((item) => recommendationCardMatches(item, cardFilter))
    : items;

  if (options.layout === "organization") {
    const organizations = new Map<string, string>();
    for (const item of visible) {
      if (!organizations.has(item.organizationId)) {
        organizations.set(item.organizationId, item.organizationName);
      }
    }
    const ordered = [...organizations.entries()].sort(
      (left, right) => left[1].localeCompare(right[1], "pt-BR") || left[0].localeCompare(right[0]),
    );
    const totalPages = Math.max(1, Math.ceil(ordered.length / pageSize));
    const page = Math.min(Math.max(1, options.page), totalPages);
    const pageIds = new Set(
      ordered.slice((page - 1) * pageSize, page * pageSize).map(([id]) => id),
    );
    return {
      items: visible.filter((item) => pageIds.has(item.organizationId)),
      summary,
      total: visible.length,
      paginationTotal: ordered.length,
      page,
      pageSize,
      totalPages,
      layout: "organization",
      selectedCycleLabel: options.selectedCycleLabel,
    };
  }

  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const page = Math.min(Math.max(1, options.page), totalPages);
  const start = (page - 1) * pageSize;
  return {
    items: visible.slice(start, start + pageSize),
    summary,
    total: visible.length,
    paginationTotal: visible.length,
    page,
    pageSize,
    totalPages,
    layout: "list",
    selectedCycleLabel: options.selectedCycleLabel,
  };
}
