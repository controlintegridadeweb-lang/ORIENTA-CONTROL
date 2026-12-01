import "server-only";

import { DomainConflictError } from "@/infrastructure/api/domain-errors";
import { databaseErrorSqlState, hasDatabaseErrorCode } from "@/infrastructure/supabase/database-error";
import { ActionPlansNotFoundError, ActionPlansValidationError } from "./access";

function errorMessage(error: unknown): string {
  return error && typeof error === "object" && "message" in error
    ? String((error as { message?: unknown }).message ?? "")
    : "";
}

export function throwDocumentWriteError(error: unknown): never {
  const message = errorMessage(error);
  if (
    hasDatabaseErrorCode(message, "action_plan_document_revision_conflict") ||
    hasDatabaseErrorCode(message, "pending_action_plan_document_revision_conflict")
  ) {
    throw new DomainConflictError(
      "A ação foi alterada. Recarregue os dados antes de modificar as comprovações.",
    );
  }
  if (
    hasDatabaseErrorCode(message, "action_plan_document_cycle_not_editable") ||
    hasDatabaseErrorCode(message, "pending_action_plan_document_cycle_not_editable")
  ) {
    throw new DomainConflictError(
      "Comprovações só podem ser alteradas enquanto o plano de integridade e compliance estiver em execução.",
    );
  }
  if (
    hasDatabaseErrorCode(message, "action_plan_document_action_cancelled") ||
    hasDatabaseErrorCode(message, "pending_action_plan_document_action_cancelled")
  ) {
    throw new DomainConflictError(
      "Não é possível adicionar comprovações a uma ação cancelada.",
    );
  }
  if (hasDatabaseErrorCode(message, "action_plan_document_approval_effective")) {
    throw new DomainConflictError(
      "O conjunto aprovado é imutável. Atualize primeiro a ação para criar uma nova revisão antes de alterar as comprovações.",
    );
  }
  if (
    hasDatabaseErrorCode(message, "action_plan_document_action_not_found") ||
    hasDatabaseErrorCode(message, "action_plan_document_not_found") ||
    hasDatabaseErrorCode(message, "action_plan_document_actor_not_authorized") ||
    hasDatabaseErrorCode(message, "pending_action_plan_document_action_not_found") ||
    hasDatabaseErrorCode(message, "pending_action_plan_document_not_found") ||
    hasDatabaseErrorCode(message, "pending_action_plan_document_expired")
  ) {
    throw new ActionPlansNotFoundError("Upload temporário, comprovação ou ação não encontrado.");
  }
  if (
    hasDatabaseErrorCode(message, "pending_action_plan_document_invalid_metadata") ||
    hasDatabaseErrorCode(message, "action_plan_document_verified_mime_required") ||
    hasDatabaseErrorCode(message, "action_plan_document_invalid_deactivation_reason")
  ) {
    throw new ActionPlansValidationError([
      { path: "file", message: "Os dados da comprovação são inválidos." },
    ]);
  }
  throw error;
}

/**
 * `commit_action_plan_document_upload` devolve colunas chamadas `id`, `title`
 * e outras que também são variáveis OUT. Enquanto a migração que qualifica
 * essas referências não estiver aplicada, o PostgreSQL aborta com 42702 e o
 * arquivo fica só no Storage.
 */
export function isAmbiguousCommitTargetError(error: unknown): boolean {
  if (databaseErrorSqlState(error) === "42702") return true;
  return /column reference ["']?\w+["']? is ambiguous/i.test(errorMessage(error));
}

export function isTransientStorageVerificationError(error: unknown): boolean {
  const message = errorMessage(error);
  return (
    message.startsWith("storage_object_download_failed:") ||
    message.startsWith("storage_signature_fetch_failed:") ||
    message === "storage_signature_body_missing"
  );
}
