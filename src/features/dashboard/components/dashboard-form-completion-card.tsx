"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { fetchDashboardFormCompletion } from "@/features/dashboard/client";
import {
  formCompletionSummary,
  type DashboardFilterChoice,
} from "@/features/dashboard/form-completion";
import { InlineLoader } from "@/shared/ui/components/loading";
import { MetricCard } from "@/shared/ui/components/metric-card";
import { formSurface } from "@/shared/layout/form-surface";

type Props = {
  forms: DashboardFilterChoice[];
  organizations: DashboardFilterChoice[];
  initialCount: number;
};

export function DashboardFormCompletionCard({
  forms,
  organizations,
  initialCount,
}: Props) {
  const [formId, setFormId] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [count, setCount] = useState(initialCount);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const skipInitialLoad = useRef(true);
  const requestId = useRef(0);

  useEffect(() => {
    if (skipInitialLoad.current) {
      skipInitialLoad.current = false;
      return;
    }
    const current = requestId.current + 1;
    requestId.current = current;
    setLoading(true);
    setError(null);
    void fetchDashboardFormCompletion({ formId, organizationId })
      .then((result) => {
        if (requestId.current !== current) return;
        setCount(result.organizationCount);
      })
      .catch((cause: unknown) => {
        if (requestId.current !== current) return;
        setError(cause instanceof Error ? cause.message : "Falha ao atualizar o indicador.");
      })
      .finally(() => {
        if (requestId.current === current) setLoading(false);
      });
  }, [formId, organizationId]);

  const formLabel = forms.find((form) => form.id === formId)?.label ?? null;
  const organizationLabel =
    organizations.find((organization) => organization.id === organizationId)?.label ?? null;
  const answersHref = formId
    ? `/admin/formularios/${formId}/respostas`
    : "/admin/formularios";

  return (
    <MetricCard
      label="Órgãos que realizaram o formulário"
      value={count}
      icon={ClipboardCheck}
      variant="info"
      className="min-h-0"
      secondary={formCompletionSummary({ count, formLabel, organizationLabel })}
      htmlTitle="Órgãos com o formulário completo, submetido ou em complementação. Cada órgão entra uma vez."
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={formSurface.fieldGroup}>
          <span className={formSurface.label}>Formulário</span>
          <select
            value={formId}
            onChange={(event) => setFormId(event.target.value)}
            className={formSurface.inputSelect}
          >
            <option value="">Todos os formulários</option>
            {forms.map((form) => (
              <option key={form.id} value={form.id}>
                {form.label}
              </option>
            ))}
          </select>
        </label>
        <label className={formSurface.fieldGroup}>
          <span className={formSurface.label}>Órgão</span>
          <select
            value={organizationId}
            onChange={(event) => setOrganizationId(event.target.value)}
            className={formSurface.inputSelect}
          >
            <option value="">Todos os órgãos</option>
            {organizations.map((organization) => (
              <option key={organization.id} value={organization.id}>
                {organization.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        {loading ? (
          <InlineLoader
            label="Atualizando…"
            className="inline-flex items-center gap-2 text-sm text-slate-500"
          />
        ) : (
          <span />
        )}
        <Link href={answersHref} className={formSurface.secondaryButtonSm}>
          {formId ? "Ver respostas deste formulário" : "Abrir formulários"}
        </Link>
      </div>
      {error ? <p className="mt-2 text-sm text-rose-600">{error}</p> : null}
    </MetricCard>
  );
}
