"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ArrowRight, CircleCheck, Download, Eye, FileText, Link2, MoreVertical } from "lucide-react";
import type { ActionPlanAction, ActionPlanDocument } from "@/features/improvement-management/action-plans/domain-model";
import {
  listActionPlanDocuments,
  listRespondentActionPlanDocuments,
} from "@/features/improvement-management/action-plans/client";
import { ACTION_DOCUMENT_STATUS_LABEL } from "@/features/improvement-management/action-plans/monitoring/summarize-action-documents";
import {
  actionPlanDocumentDownloadHref,
  actionPlanDocumentViewHref,
} from "@/features/improvement-management/action-plans/components/action-plan-document-file-actions";
import { actionPlanRowMenuFixedStyle } from "@/features/improvement-management/action-plans/components/execution/action-plan-row-options-menu";
import { formatPlatformDateTime } from "@/shared/datetime/platform-date-time";
import { countLabel } from "@/shared/format/count-label";
import { PanelSection } from "@/shared/ui/components/panel-section";
import { formSurface } from "@/shared/layout/form-surface";
import { typography } from "@/shared/layout/design-system";

type Props = {
  plan: ActionPlanAction;
  consultHref: string | null;
  role?: "admin" | "respondent";
};

function statusClass(status: ActionPlanDocument["fileValidationStatus"]): string {
  if (status === "valid" || status === "not_applicable") return "text-emerald-600";
  if (status === "rejected") return "text-rose-600";
  return "text-slate-500";
}

function documentKindLabel(document: ActionPlanDocument): string {
  if (document.kind === "link") return "Link";
  if (document.mimeType === "application/pdf") return "PDF";
  if (document.mimeType === "image/png") return "PNG";
  if (document.mimeType === "image/jpeg") return "JPEG";
  if (document.mimeType === "image/webp") return "WEBP";
  return "Arquivo";
}

function documentSubtitle(document: ActionPlanDocument): string {
  const when = formatPlatformDateTime(document.createdAt, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return `${documentKindLabel(document)} · ${when}`;
}

function documentTitle(document: ActionPlanDocument): string {
  return document.title.trim() || document.originalFilename || "Comprovação";
}

function consultableDocuments(documents: ActionPlanDocument[]): ActionPlanDocument[] {
  return documents
    .filter((document) => document.fileValidationStatus !== "removed")
    .slice()
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

function DocumentOptionsMenu({
  proof,
  title,
}: {
  proof: ActionPlanDocument;
  title: string;
}) {
  const viewHref = actionPlanDocumentViewHref(proof);
  const downloadHref = actionPlanDocumentDownloadHref(proof);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const items = [
    viewHref
      ? { key: "view", label: "Visualizar", href: viewHref, icon: Eye, external: proof.kind === "link" }
      : null,
    downloadHref
      ? { key: "download", label: "Baixar", href: downloadHref, icon: Download, external: false }
      : null,
  ].filter((item) => item !== null);

  useEffect(() => {
    if (!open) return;
    function syncAnchor(): void {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (rect) setAnchor(rect);
    }
    syncAnchor();
    function closeWhenOutside(event: MouseEvent): void {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent): void {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("resize", syncAnchor);
    window.addEventListener("scroll", syncAnchor, true);
    document.addEventListener("mousedown", closeWhenOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("resize", syncAnchor);
      window.removeEventListener("scroll", syncAnchor, true);
      document.removeEventListener("mousedown", closeWhenOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  if (items.length === 0) return null;

  const menu =
    open && anchor ? (
      <div
        ref={menuRef}
        id={menuId}
        role="menu"
        style={actionPlanRowMenuFixedStyle(anchor, items.length, window)}
        className="rounded-lg border border-slate-200 bg-white py-1 text-left shadow-lg"
      >
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <a
              key={item.key}
              href={item.href}
              role="menuitem"
              target={item.external || item.key === "view" ? "_blank" : undefined}
              rel="noreferrer"
              aria-label={`${item.label} ${title}`}
              className="flex w-full items-center gap-2 whitespace-nowrap px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
              onClick={() => setOpen(false)}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {item.label}
            </a>
          );
        })}
      </div>
    ) : null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-300"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Opções de ${title}`}
        onClick={() => {
          if (open) {
            setOpen(false);
            return;
          }
          const rect = buttonRef.current?.getBoundingClientRect();
          if (rect) setAnchor(rect);
          setOpen(true);
        }}
      >
        <MoreVertical className="h-4 w-4" aria-hidden />
      </button>
      {menu && typeof document !== "undefined" ? createPortal(menu, document.body) : null}
    </>
  );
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
      size="compact"
      actions={
        documents.length > 0 ? (
          <span className="text-sm text-slate-500">
            {countLabel(documents.length, "documento", "documentos")}
          </span>
        ) : null
      }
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
            const title = documentTitle(document);
            const KindIcon = document.kind === "file" ? FileText : Link2;
            return (
              <li
                key={document.id}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <KindIcon className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{documentSubtitle(document)}</p>
                </div>
                <p className={`flex shrink-0 items-center gap-1.5 text-sm font-medium ${statusClass(document.fileValidationStatus)}`}>
                  <CircleCheck className="h-4 w-4" aria-hidden />
                  {ACTION_DOCUMENT_STATUS_LABEL[document.fileValidationStatus]}
                </p>
                <DocumentOptionsMenu proof={document} title={title} />
              </li>
            );
          })}
        </ul>
      )}
      {consultLink ? <div className="mt-3">{consultLink}</div> : null}
    </PanelSection>
  );
}
