"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import type { ActionPlanAction, ActionPlanDocument } from "@/features/improvement-management/action-plans/domain-model";
import {
  listActionPlanDocuments,
  listRespondentActionPlanDocuments,
} from "@/features/improvement-management/action-plans/client";
import {
  ACTION_DOCUMENT_STATUS_LABEL,
  summarizeActionDocuments,
} from "@/features/improvement-management/action-plans/monitoring/summarize-action-documents";
import { formatLocalDate } from "@/shared/datetime/business-date";
import { PanelSection } from "@/shared/ui/components/panel-section";
import { formSurface } from "@/shared/layout/form-surface";
import { typography } from "@/shared/layout/design-system";

type Props = {
  plan: ActionPlanAction;
  consultHref: string | null;
  role?: "admin" | "respondent";
};

function statusTextClass(status: ActionPlanDocument["fileValidationStatus"]): string {
  if (status === "valid") return "font-medium text-brand-700";
  if (status === "rejected") return "font-medium text-rose-700";
  if (status === "removed") return "font-medium text-slate-600";
  return "font-medium text-sky-800";
}

function documentTitle(document: ActionPlanDocument): string {
  return document.title.trim() || document.originalFilename || "Comprovação";
}

function documentHref(document: ActionPlanDocument): string | null {
  if (document.kind === "link") return document.externalLink;
  if (document.fileValidationStatus !== "valid") return null;
  return `/api/action-plan-documents/${encodeURIComponent(document.id)}/file?download=1`;
}

function consultableDocuments(documents: ActionPlanDocument[]): ActionPlanDocument[] {
  return documents
    .filter((document) => document.fileValidationStatus !== "removed")
    .slice()
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

function documentMeta(document: ActionPlanDocument): string {
  const date = formatLocalDate(document.createdAt);
  if (document.kind === "link" && document.externalLink) {
    try {
      return `${date} · ${new URL(document.externalLink).hostname}`;
    } catch {
      return date;
    }
  }
  if (document.kind === "file" && document.originalFilename) {
    return `${date} · ${document.originalFilename}`;
  }
  return date;
}

export function ExecutionProofsSection({ plan, consultHref, role }: Props) {
  const [storedDocuments, setStoredDocuments] = useState<ActionPlanDocument[] | null>(null);
  const [loadingDocuments, setLoadingDocuments] = useState(Boolean(role));

  useEffect(() => {
    if (!role) return;
    let cancelled = false;
    const load = role === "admin" ? listActionPlanDocuments : listRespondentActionPlanDocuments;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Inicia a leitura assíncrona da API para a ação atual; os demais setters ficam na continuação da requisição.
    setLoadingDocuments(true);
    void load(plan.id)
      .then((items) => {
        if (!cancelled) setStoredDocuments(items);
      })
      .catch(() => {
        if (!cancelled) setStoredDocuments(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDocuments(false);
      });
    return () => {
      cancelled = true;
    };
  }, [plan.id, role]);

  const source = storedDocuments ?? plan.documents;
  const summary = summarizeActionDocuments(source);
  const documents = consultableDocuments(source);
  const consultLink = consultHref ? (
    <Link href={consultHref} className={formSurface.secondaryButtonSm}>
      Consultar comprovações
      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
    </Link>
  ) : null;

  return (
    <PanelSection title="Comprovações da execução" size="compact">
      {loadingDocuments && documents.length === 0 ? (
        <p className={typography.auxiliary}>Carregando comprovações…</p>
      ) : documents.length === 0 ? (
        <p className={typography.auxiliary}>Nenhuma comprovação anexada nesta ação.</p>
      ) : (
        <div className="space-y-3">
          {summary.line ? <p className={typography.meta}>{summary.line}</p> : null}
          <ul>
            {documents.map((document) => {
              const href = documentHref(document);
              const title = documentTitle(document);
              return (
                <li
                  key={document.id}
                  className="flex items-start justify-between gap-3 border-b border-slate-100 py-3 first:pt-0 last:border-b-0 last:pb-0"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="truncate text-sm font-medium text-slate-900">{title}</p>
                    <p className="truncate text-xs text-slate-500">{documentMeta(document)}</p>
                    <p className={`text-sm ${statusTextClass(document.fileValidationStatus)}`}>
                      {ACTION_DOCUMENT_STATUS_LABEL[document.fileValidationStatus]}
                    </p>
                  </div>
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-sky-700 hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                      Abrir
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {consultLink ? <div className="mt-3">{consultLink}</div> : null}
    </PanelSection>
  );
}
