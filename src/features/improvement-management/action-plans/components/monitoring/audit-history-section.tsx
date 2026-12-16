"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, FileText, Link2 } from "lucide-react";
import {
  ActionPlanAuditFeed,
  type AuditFeedItem,
} from "@/features/improvement-management/recommendations/components/hub/action-plan-audit-feed";
import type { ActionPlanDocument } from "@/features/improvement-management/action-plans/domain-model";
import { progressUpdateHistoryText } from "@/features/improvement-management/action-plans/progress-update-presentation";
import type { ActionPlanProgressUpdate } from "@/features/improvement-management/action-plans/types";
import { formatActivityRelative } from "@/features/improvement-management/action-plans/audit-presentation";
import { AsyncErrorState } from "@/shared/ui/components/async-error-state";
import { InlineLoader } from "@/shared/ui/components/loading";
import { formatPlatformDateTime } from "@/shared/datetime/platform-date-time";
import { formSurface } from "@/shared/layout/form-surface";
import { typography } from "@/shared/layout/design-system";

type Props = {
  items: AuditFeedItem[];
  loading: boolean;
  error: string | null;
  total: number;
  offset: number;
  pageSize: number;
  hasMore: boolean;
  onRetry: () => void;
  onPrevious: () => void;
  onNext: () => void;
  documents?: ActionPlanDocument[];
  documentsLoading?: boolean;
  updates?: ActionPlanProgressUpdate[];
};

function documentName(document: ActionPlanDocument): string {
  return document.title.trim() || document.originalFilename || "Comprovação";
}

function documentFileName(document: ActionPlanDocument): string | null {
  const filename = document.originalFilename?.trim();
  if (!filename || filename === document.title.trim()) return null;
  return filename;
}

function documentHref(document: ActionPlanDocument): string | null {
  if (document.kind === "link") return document.externalLink;
  if (document.fileValidationStatus !== "valid") return null;
  return `/api/action-plan-documents/${encodeURIComponent(document.id)}/file?download=1`;
}

function updateForDocument(
  document: ActionPlanDocument,
  updates: readonly ActionPlanProgressUpdate[],
): ActionPlanProgressUpdate | null {
  const documentTime = Date.parse(document.createdAt);
  if (!Number.isFinite(documentTime) || updates.length === 0) return updates[0] ?? null;
  return updates.reduce((closest, update) => {
    const closestDistance = Math.abs(Date.parse(closest.createdAt) - documentTime);
    const updateDistance = Math.abs(Date.parse(update.createdAt) - documentTime);
    return updateDistance < closestDistance ? update : closest;
  });
}

function DocumentUpdates({
  documents,
  loading,
  updates,
}: {
  documents: ActionPlanDocument[];
  loading: boolean;
  updates: ActionPlanProgressUpdate[];
}) {
  const visible = documents
    .filter((document) => document.fileValidationStatus !== "removed")
    .slice()
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));

  if (loading && visible.length === 0) {
    return <InlineLoader label="Carregando documentos…" />;
  }
  if (visible.length === 0) {
    return (
      <p className={typography.auxiliary}>Nenhum documento anexado nesta ação.</p>
    );
  }

  return (
    <ol className="relative ml-1 space-y-3 border-l border-slate-200 pl-5">
      {visible.map((document) => {
        const update = updateForDocument(document, updates);
        const filename = documentFileName(document);
        const href = documentHref(document);
        const KindIcon = document.kind === "file" ? FileText : Link2;
        return (
          <li key={document.id} className="relative">
            <span
              aria-hidden
              className="absolute -left-[calc(1.25rem+10px)] top-3 flex h-5 w-5 items-center justify-center rounded-full bg-slate-600 text-white"
            >
              <KindIcon className="h-3 w-3" strokeWidth={2.25} />
            </span>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-semibold text-slate-900">{documentName(document)}</p>
                <time
                  className="shrink-0 text-micro tabular-nums text-slate-400"
                  dateTime={document.createdAt}
                  title={formatPlatformDateTime(document.createdAt, {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                >
                  {formatActivityRelative(document.createdAt)}
                </time>
              </div>
              {filename ? (
                <p className="mt-1.5 text-sm leading-relaxed text-slate-800">{filename}</p>
              ) : null}
              {update ? (
                <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                  {progressUpdateHistoryText(update)}
                </p>
              ) : null}
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className={`${formSurface.secondaryButtonSm} mt-3`}
                >
                  Abrir
                </a>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function AuditHistorySection({
  items,
  loading,
  error,
  total,
  offset,
  pageSize,
  hasMore,
  onRetry,
  onPrevious,
  onNext,
  documents,
  documentsLoading = false,
  updates = [],
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const showsDocuments = documents !== undefined;
  const openLabel = showsDocuments ? "Ver documentos e atualizações" : "Ver auditoria da ação";
  const closeLabel = showsDocuments ? "Ocultar documentos e atualizações" : "Ocultar auditoria da ação";

  return (
    <div className="pt-1">
      {!expanded ? (
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
          onClick={() => setExpanded(true)}
        >
          <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden />
          {openLabel}
        </button>
      ) : (
        <div className="space-y-4">
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
            onClick={() => setExpanded(false)}
          >
            <ChevronUp className="h-4 w-4 text-slate-500" aria-hidden />
            {closeLabel}
          </button>
          {showsDocuments ? (
            <DocumentUpdates
              documents={documents}
              loading={documentsLoading}
              updates={updates}
            />
          ) : error ? (
            <AsyncErrorState
              compact
              title={items.length > 0 ? "A auditoria pode estar incompleta" : undefined}
              message={error}
              onRetry={onRetry}
              retrying={loading}
            />
          ) : null}
          {!showsDocuments && loading && items.length === 0 ? (
            <InlineLoader label="Carregando registros de auditoria…" />
          ) : null}
          {!showsDocuments && (!error || items.length > 0) ? (
            <ActionPlanAuditFeed
              items={items}
              emptyMessage="Nenhuma alteração registrada nesta ação ainda."
            />
          ) : null}
          {!showsDocuments && total > pageSize ? (
            <nav
              className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"
              aria-label="Paginação da auditoria da ação"
            >
              <p className={typography.meta}>
                {Math.min(offset + 1, total)}–{Math.min(offset + pageSize, total)} de {total}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={formSurface.secondaryButtonSm}
                  disabled={loading || offset === 0}
                  onClick={onPrevious}
                >
                  Anterior
                </button>
                <button
                  type="button"
                  className={formSurface.secondaryButtonSm}
                  disabled={loading || !hasMore}
                  onClick={onNext}
                >
                  Próxima
                </button>
              </div>
            </nav>
          ) : null}
        </div>
      )}
    </div>
  );
}
