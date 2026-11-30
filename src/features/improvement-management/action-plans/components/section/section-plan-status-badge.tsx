import {
  sectionPlanStatusFromMetrics,
  sectionPlanStatusFromSection,
  type SectionPlanStatus,
} from "@/features/improvement-management/action-plans/section-action-plan-status";

export {
  sectionPlanStatusFromMetrics,
  sectionPlanStatusFromSection,
  type SectionPlanStatus,
};

/** Mesmo selo de contorno do card de recomendação. */
const CHIP =
  "inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-xs font-normal leading-none";

const PRESENTATION: Record<SectionPlanStatus, { label: string; tone: string }> = {
  empty: { label: "Sem ações ativas", tone: "border-slate-300 bg-slate-50 text-slate-700" },
  not_started: { label: "Não iniciado", tone: "border-slate-300 bg-slate-50 text-slate-700" },
  in_progress: { label: "Em execução", tone: "border-amber-300 bg-amber-50 text-amber-900" },
  attention: { label: "Requer atenção", tone: "border-rose-300 bg-rose-50 text-rose-800" },
  awaiting_acceptance: {
    label: "Execução concluída · aguardando aceite",
    tone: "border-amber-300 bg-amber-50 text-amber-900",
  },
  completed: { label: "Concluído", tone: "border-emerald-300 bg-emerald-50 text-emerald-800" },
};

export function sectionPlanStatusLabel(status: SectionPlanStatus): string {
  return PRESENTATION[status].label;
}

export function SectionPlanStatusBadge({ status }: { status: SectionPlanStatus }) {
  const meta = PRESENTATION[status];
  return (
    <span className={`${CHIP} ${meta.tone}`} aria-label={`Situação do plano da seção: ${meta.label}`}>
      {meta.label}
    </span>
  );
}
