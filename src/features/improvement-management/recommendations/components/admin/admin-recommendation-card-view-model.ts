import type { AdminRecommendationItem } from "@/features/improvement-management/recommendations/admin-presentation";
import { STATUS_META } from "@/features/improvement-management/recommendations/admin-presentation";
import {
  buildFormLabel,
  buildFormVersionLabel,
  RECOMMENDATION_PRIMARY_ACTION_LABELS,
  type RecommendationPrimaryAction,
} from "@/features/improvement-management/recommendations/components/respondent/recommendation-card-view-model";
import {
  adminPlanoAcaoDetailHref,
  adminSectionPlanEntryHref,
} from "@/shared/navigation/admin-paths";
import { withAdminReturnPath } from "@/shared/navigation/admin-navigation-context";

export type AdminRecommendationCardViewModel = {
  recommendationId: string;
  recommendationDisplayCode: string;
  formLabel: string;
  formVersionLabel?: string;
  organizationName: string | null;
  originQuestion: string;
  recommendationText: string;
  situationLabel: string;
  actionCountLabel: string;
  progress: number;
  isOverdue: boolean;
  /** Um único próximo passo, no mesmo papel do botão do card do respondente. */
  primaryAction: RecommendationPrimaryAction;
};

function actionCountLabel(planCount: number): string {
  if (planCount <= 0) return "Sem ações vinculadas";
  if (planCount === 1) return "1 ação vinculada";
  return `${planCount} ações vinculadas`;
}

function adminPlanOverviewHref(item: AdminRecommendationItem, returnTo: string): string {
  return withAdminReturnPath(
    adminPlanoAcaoDetailHref(item.recommendationId, "visao-geral"),
    returnTo,
  );
}

/** Plano da seção quando os identificadores são válidos; senão, as ações desta recomendação. */
function adminActionsHref(item: AdminRecommendationItem, returnTo: string): string {
  const sectionHref = adminSectionPlanEntryHref(item.sectionId, item.cycleId, returnTo);
  if (sectionHref !== returnTo) return withAdminReturnPath(sectionHref, returnTo);
  return withAdminReturnPath(
    adminPlanoAcaoDetailHref(item.recommendationId, "acoes"),
    returnTo,
  );
}

/**
 * O administrador acompanha. O botão abre um só lugar:
 * o diagnóstico, a visão do plano ou as ações da seção.
 */
export function resolveAdminRecommendationPrimaryAction(
  item: AdminRecommendationItem,
  returnTo: string,
): RecommendationPrimaryAction {
  if (item.recommendationStatus === "dismissed") {
    return {
      label: RECOMMENDATION_PRIMARY_ACTION_LABELS.consultRecommendation,
      href: adminPlanOverviewHref(item, returnTo),
      variant: "secondary",
    };
  }

  if (item.recommendationStatus === "completed") {
    return {
      label: RECOMMENDATION_PRIMARY_ACTION_LABELS.viewActions,
      href: adminActionsHref(item, returnTo),
      variant: "secondary",
    };
  }

  if (item.recommendationStatus === "generated" && item.plans.length === 0) {
    if (!item.canCreateActionPlan) {
      return {
        label: RECOMMENDATION_PRIMARY_ACTION_LABELS.followDiagnosis,
        href: withAdminReturnPath(
          `/admin/ciclos/${encodeURIComponent(item.cycleId)}`,
          returnTo,
        ),
        variant: "secondary",
      };
    }
    return {
      label: RECOMMENDATION_PRIMARY_ACTION_LABELS.consultRecommendation,
      href: adminPlanOverviewHref(item, returnTo),
      variant: "primary",
    };
  }

  if (
    item.recommendationStatus === "in_action_plan" ||
    item.recommendationStatus === "adjustment_requested" ||
    item.recommendationStatus === "awaiting_approval" ||
    item.recommendationStatus === "exception_requested" ||
    item.plans.length > 0
  ) {
    return {
      label: RECOMMENDATION_PRIMARY_ACTION_LABELS.followActions,
      href: adminActionsHref(item, returnTo),
      variant:
        item.recommendationStatus === "in_action_plan" ||
        item.recommendationStatus === "adjustment_requested"
          ? "primary"
          : "secondary",
    };
  }

  return {
    label: RECOMMENDATION_PRIMARY_ACTION_LABELS.consultRecommendation,
    href: adminPlanOverviewHref(item, returnTo),
    variant: "secondary",
  };
}

export function toAdminRecommendationCardViewModel(
  item: AdminRecommendationItem,
  recommendationDisplayCode: string,
  options: {
    returnTo: string;
    showOrganization: boolean;
  },
): AdminRecommendationCardViewModel {
  return {
    recommendationId: item.recommendationId,
    recommendationDisplayCode,
    formLabel: buildFormLabel({
      formName: item.formName,
      periodLabel: item.periodLabel,
    }),
    formVersionLabel: buildFormVersionLabel(item.formVersion),
    organizationName: options.showOrganization ? item.organizationName : null,
    originQuestion: item.questionPrompt.trim(),
    recommendationText: item.recommendationText.trim(),
    situationLabel: STATUS_META[item.recommendationStatus].label,
    actionCountLabel: actionCountLabel(item.plans.length),
    progress: item.progress,
    isOverdue: item.isOverdue,
    primaryAction: resolveAdminRecommendationPrimaryAction(item, options.returnTo),
  };
}
