import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migrationsDir = join(process.cwd(), "supabase", "migrations");
const read = (name: string) => readFileSync(join(migrationsDir, name), "utf8");
const compactSql = (value: string) => value.replace(/\s+/g, "").toLowerCase();
const schema = compactSql(read("20260812000200_schema.sql"));
const functions = compactSql(read("20260812000500_functions.sql"));
const triggers = compactSql(read("20260812000600_triggers.sql"));

describe("contrato canônico da supervisão do plano de integridade e compliance", () => {
  it("versiona alterações materiais e preserva rastreabilidade", () => {
    expect(schema).toContain("revisionbigintnotnulldefault1");
    expect(functions).toContain("new.revision:=old.revision+1");
  });

  it("vincula o parecer à ação e preserva a revisão analisada", () => {
    expect(schema).toContain("action_plan_iduuidreferencespublic.action_plans(id)ondeleterestrict");
    expect(functions).toContain("functionpublic.lock_supervision_cycle");
    expect(functions).toContain("functionpublic.create_action_plan_supervision_note");
  });

  it("exige ação concluída, sem solicitação aberta e com aceite vigente", () => {
    expect(functions).toContain("supervision_approval_requires_completed_action");
    expect(functions).toContain("supervision_approval_has_open_request");
    expect(functions).toContain("close_requires_completed_and_approved_action_plans");
    expect(functions).toContain("functionpublic.cycle_action_plan_supervision_blockers");
  });

  it("reclassifica parecer, encaminhamento e pendência e deixa só os tipos atuais", () => {
    const dropped = compactSql(read("20261217130000_drop_retired_supervision_note_types.sql"));
    expect(dropped).toContain("setnote_type='adjustment_request'wherenote_type='pending'");
    expect(dropped).toContain("setnote_type='comment'wherenote_typein('opinion','forwarding')");
    expect(dropped).toContain("note_typein('comment','adjustment_request','approval')");
    expect(dropped).not.toContain("note_typein('adjustment_request','pending')");
    expect(dropped).not.toContain("note_typein('comment','opinion','forwarding')");
  });

  it("mantém a comprovação da execução opcional no aceite, no encerramento e na situação da recomendação", () => {
    const optionalEvidence = compactSql(
      read("20260824120000_optional_action_plan_execution_evidence.sql"),
    );
    const recommendationStatus = compactSql(
      read("20260824143000_recommendation_status_optional_execution_evidence.sql"),
    );
    expect(optionalEvidence).toContain("functionpublic.enforce_action_plan_supervision_note");
    expect(optionalEvidence).toContain("functionpublic.cycle_action_plan_supervision_blockers");
    expect(optionalEvidence).not.toContain("supervision_approval_requires_execution_evidence");
    expect(optionalEvidence).not.toContain("missing_execution_evidence");
    expect(optionalEvidence).toContain("action_not_approved");
    expect(recommendationStatus).toContain("current_recommendation_read_model");
    expect(recommendationStatus).toContain("all_completed_approved");
    expect(recommendationStatus).not.toContain("file_validation_status='valid'");
  });

  it("confirma o arquivo sem ambiguidade entre colunas OUT e campos do registro", () => {
    const fix = compactSql(read("20261124140000_commit_action_plan_document_column_reference.sql"));
    expect(fix).toContain("functionpublic.commit_action_plan_document_upload");
    expect(fix).toContain("#variable_conflictuse_column");
    expect(fix).toContain("(v_document).id");
    expect(fix).toContain("(v_pending).storage_path");
  });

  it("promove uploads diretos por RPC atômica, idempotente e com limpeza durável", () => {
    expect(schema).toContain("pending_action_plan_document_uploads");
    expect(functions).toContain("functionpublic.initialize_action_plan_document_upload");
    expect(functions).toContain("functionpublic.commit_action_plan_document_upload");
    expect(functions).toContain("functionpublic.discard_pending_action_plan_document_upload");
    expect(functions).toContain("insertintopublic.action_plan_storage_cleanup_queue");
  });

  it("remove comprovações por desativação auditável e outbox transacional", () => {
    expect(schema).toContain("action_plan_storage_cleanup_queue");
    expect(functions).toContain("functionpublic.deactivate_action_plan_document");
    expect(functions).toContain("action_plan_document_approval_effective");
  });

  it("remove e descarta comprovação sem ambiguidade da coluna storage_path", () => {
    const fix = compactSql(read("20261127120000_action_plan_document_storage_path_reference.sql"));
    expect(fix).toContain("functionpublic.deactivate_action_plan_document");
    expect(fix).toContain("functionpublic.discard_pending_action_plan_document_upload");
    expect(fix).toContain("#variable_conflictuse_column");
    expect(fix).toContain("onconflictonconstraintaction_plan_storage_cleanup_queue_pkey");
  });

  it("direciona notificações ao responsável e mantém triggers de supervisão", () => {
    expect(functions).toContain("action_plan_supervision_acknowledged");
    expect(functions).toContain("action_plan_supervision_decided");
    expect(triggers).toContain("action_plan_supervision_notes_notify_respondents");
  });
});
