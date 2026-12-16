"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, FileText, Link2 } from "lucide-react";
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

function statusBadgeClass(status: ActionPlanDocument["fileValidationStatus"]): string {
  if (status === "valid") return formSurface.badge.success;
  if (status === "rejected") return formSurface.badge.danger;
  if (status === "removed") return formSurface.badge.neutral;
  return formSurface.badge.info;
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

function documentDetail(document: ActionPlanDocument): string | null {
  if (document.kind === "link" && document.externalLink) {
    try {
      return new URL(document.externalLink).hostname;
    } catch {
      return null;
    }
  }
  if (document.kind === "file" && document.originalFilename) {
    return document.originalFilename;
  }
  return null;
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
    <PanelSection
      title="Comprovações da execução"
      description={documents.length > 0 ? summary.line ?? undefined : undefined}
      size="compact"
    >
      {loadingDocuments && documents.length === 0 ? (
        <p className={typography.auxiliary}>Carregando comprovações…</p>
      ) : documents.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center text-sm text-slate-600">
          Nenhuma comprovação anexada nesta ação.
        </p>
      ) : (
        <ul className="space-y-2">
          {documents.map((document) => {
            const href = documentHref(document);
            const title = documentTitle(document);
            const detail = documentDetail(document);
            const KindIcon = document.kind === "file" ? FileText : Link2;
            return (
              <li
                key={document.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                    <KindIcon className="h-4 w-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
                    <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                      <time dateTime={document.createdAt}>{formatLocalDate(document.createdAt)}</time>
                      {detail ? (
                        <>
                          <span aria-hidden>·</span>
                          <span className="min-w-0 truncate">{detail}</span>
                        </>
                      ) : null}
                    </p>
                    <p className="mt-2">
                      <span className={`${formSurface.badge.base} ${statusBadgeClass(document.fileValidationStatus)}`}>
                        {ACTION_DOCUMENT_STATUS_LABEL[document.fileValidationStatus]}
                      </span>
                    </p>
                  </div>
                </div>
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className={`${formSurface.secondaryButtonSm} w-full sm:w-auto`}
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    Abrir
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {consultLink ? <div className="mt-3">{consultLink}</div> : null}
    </PanelSection>
  );
}
