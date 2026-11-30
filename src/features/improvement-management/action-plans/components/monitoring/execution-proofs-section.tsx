"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, FileText, Link2 } from "lucide-react";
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
import { statusPillBase } from "@/shared/ui/components/status-pill";

type Props = {
  plan: ActionPlanAction;
  consultHref: string | null;
  role?: "admin" | "respondent";
};

function statusBadgeClass(
  status: ActionPlanDocument["fileValidationStatus"],
): string {
  if (status === "valid") return formSurface.badge.success;
  if (status === "rejected") return formSurface.badge.danger;
  if (status === "removed") return formSurface.badge.muted;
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
          <ul className="space-y-2">
            {documents.map((document) => {
              const KindIcon = document.kind === "file" ? FileText : Link2;
              const href = documentHref(document);
              const title = documentTitle(document);
              return (
                <li
                  key={document.id}
                  className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3"
                >
                  <span
                    className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-800"
                    aria-hidden
                  >
                    <KindIcon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{title}</p>
                    <p className={`mt-0.5 truncate ${typography.meta}`}>
                      {documentMeta(document)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <span
                      className={`${statusPillBase} ${statusBadgeClass(document.fileValidationStatus)}`}
                    >
                      {ACTION_DOCUMENT_STATUS_LABEL[document.fileValidationStatus]}
                    </span>
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className={formSurface.secondaryButtonSm}
                      >
                        Abrir
                      </a>
                    ) : null}
                  </div>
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
