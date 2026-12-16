import { Download, Eye } from "lucide-react";
import type { ActionPlanDocument } from "@/features/improvement-management/action-plans/domain-model";
import { formSurface } from "@/shared/layout/form-surface";

export function actionPlanDocumentViewHref(document: ActionPlanDocument): string | null {
  if (document.kind === "link") return document.externalLink;
  if (document.fileValidationStatus !== "valid") return null;
  return `/api/action-plan-documents/${encodeURIComponent(document.id)}/file`;
}

export function actionPlanDocumentDownloadHref(document: ActionPlanDocument): string | null {
  if (document.kind !== "file" || document.fileValidationStatus !== "valid") return null;
  return `/api/action-plan-documents/${encodeURIComponent(document.id)}/file?download=1`;
}

export function ActionPlanDocumentFileActions({
  document,
  className = "",
}: {
  document: ActionPlanDocument;
  className?: string;
}) {
  const viewHref = actionPlanDocumentViewHref(document);
  const downloadHref = actionPlanDocumentDownloadHref(document);
  if (!viewHref && !downloadHref) return null;

  return (
    <div className={`flex flex-wrap gap-2 ${className}`.trim()}>
      {viewHref ? (
        <a
          href={viewHref}
          target="_blank"
          rel="noreferrer"
          className={formSurface.secondaryButtonSm}
          aria-label={`Visualizar ${document.title}`}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden />
          Visualizar
        </a>
      ) : null}
      {downloadHref ? (
        <a
          href={downloadHref}
          className={formSurface.secondaryButtonSm}
          aria-label={`Baixar ${document.title}`}
        >
          <Download className="h-3.5 w-3.5" aria-hidden />
          Baixar
        </a>
      ) : null}
    </div>
  );
}
