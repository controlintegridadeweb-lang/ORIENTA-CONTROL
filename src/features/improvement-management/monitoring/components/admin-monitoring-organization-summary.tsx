const summaryTag =
  "inline-flex min-h-6 items-center rounded-md px-2 py-1 text-xs font-medium leading-none";

type Props = {
  total: number;
  singular: string;
  plural: string;
  averageProgress: number;
  withoutPlan: number;
  overdue?: number;
  exceptionRequested?: number;
  dismissed?: number;
};

export function AdminMonitoringOrganizationSummary({
  total,
  singular,
  plural,
  averageProgress,
  withoutPlan,
  overdue = 0,
  exceptionRequested = 0,
  dismissed = 0,
}: Props) {
  const progress = Math.min(100, Math.max(0, averageProgress));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={`${summaryTag} bg-slate-100 text-slate-700`}>
        {total} {total === 1 ? singular : plural}
      </span>
      <span className={`${summaryTag} bg-brand-100 text-brand-800`}>
        Progresso médio {progress}%
      </span>
      {withoutPlan > 0 ? (
        <span className={`${summaryTag} bg-amber-100 text-amber-800`}>
          {withoutPlan} aguardando ação
        </span>
      ) : null}
      {exceptionRequested > 0 ? (
        <span className={`${summaryTag} bg-amber-100 text-amber-800`}>
          {exceptionRequested}{" "}
          {exceptionRequested === 1 ? "exceção em análise" : "exceções em análise"}
        </span>
      ) : null}
      {dismissed > 0 ? (
        <span className={`${summaryTag} bg-slate-100 text-slate-600`}>
          {dismissed} dispensada{dismissed === 1 ? "" : "s"}
        </span>
      ) : null}
      {overdue > 0 ? (
        <span className={`${summaryTag} bg-rose-100 text-rose-800`}>
          {overdue} atrasada{overdue === 1 ? "" : "s"}
        </span>
      ) : null}
    </div>
  );
}
