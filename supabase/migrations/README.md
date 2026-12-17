# Migrations do ORIENTA

Este diretório contém **40 migrations SQL timestampadas**: as 10 primeiras formam a baseline canônica validada da primeira implantação e permanecem imutáveis; as seguintes são evoluções pós-baseline.

A baseline não contém patches nem backfills. Evoluções posteriores podem alinhar registros já gravados à regra vigente. Não há carga de dados reais neste diretório. A sequência atual vai de `20260812000100` a `20261217160000`.

## Ordem canônica

| Migration | Responsabilidade |
|---|---|
| `20260812000100_extensions_types.sql` | Extensões, enums e tipos finais. |
| `20260812000200_schema.sql` | Tabelas, constraints locais e índices no estado final. |
| `20260812000300_relations.sql` | FKs/constraints que fecham dependências cíclicas entre agregados. |
| `20260812000400_read_models.sql` | Helpers puros e views/read models finais, todos com `security_invoker = true`. |
| `20260812000500_functions.sql` | Funções/RPCs finais; helpers de autorização privilegiados vivem em `app_private`. |
| `20260812000600_triggers.sql` | Triggers finais e integração Realtime. |
| `20260812000700_storage.sql` | Buckets privados e configuração estrutural do Storage. |
| `20260812000800_security_rls.sql` | Grants, revokes, RLS e policies finais. |
| `20260812000900_comments.sql` | Comentários de catálogo/documentação do banco. |
| `20260812001000_contract_checks.sql` | Asserts de contrato da baseline e reload do schema PostgREST. |
| `20260812001100_action_plan_deadline_change_requests.sql` | Solicitação, decisão administrativa, RLS e auditoria para alteração do prazo de conclusão de ações. |
| `20260813000100_fami_preliminary_open_period_and_close.sql` | Cálculo do FAMI preliminar no período aberto, snapshot imutável no corte e fechamento automático. |
| `20260814000100_action_plan_monitoring_export_fields.sql` | Inclui início da ação e ordem oficial de seção/pergunta na RPC de monitoramento do plano de integridade e compliance. |
| `20260819000100_repair_cycles_manual_fami_workspace.sql` | Reparo da carga 2026: processamentos ausentes, FAMI oficial só por validação manual e prazo do período. |
| `20260819120000_list_organization_respondents_profiles.sql` | Lista responsáveis do órgão a partir de `public.profiles`, sem depender do RLS de `auth.users`. |
| `20260820120000_action_plan_progress_monotonic.sql` | Impede redução do percentual persistido da ação; o andamento só avança. |
| `20260821190000_report_closure_emission_integrity.sql` | Coordena encerramento, emissão oficial, falhas auditáveis e bloqueio de reabertura sem documento preservado. |
| `20260822190000_validation_draft_reads_cycle_state.sql` | O rascunho de validação lê ciclo e alvo sem `FOR UPDATE`, para o autosave não serializar com o veredito. |
| `20260824120000_optional_action_plan_execution_evidence.sql` | Torna a comprovação da execução opcional: aceite e encerramento não dependem do anexo. |
| `20260824143000_recommendation_status_optional_execution_evidence.sql` | Situação `completed` da recomendação segue o aceite vigente, não a comprovação da execução. |
| `20260826120000_bimonthly_tracking_and_prelim_v2.sql` | Relatório bimestral imutável do plano de integridade e compliance e FAMI preliminar `prelim_v2` por critério efetivamente concluído. |
| `20260901140000_report_catalog_entries.sql` | Inclui os relatórios bimestrais gerados no catálogo de histórico, ao lado do relatório anual oficial. |
| `20260902120000_report_history_latest_catalog.sql` | Consolida o histórico visível na emissão mais recente de cada grupo do catálogo (formulário/ano/bimestre ou anual). |
| `20260913200000_action_plan_created_at_in_read_model.sql` | Inclui `created_at` no JSON das ações do read model da recomendação, para numeração estável A1/A2. |
| `20261007120000_respondent_appointment.sql` | Registra se a pessoa vinculada ao órgão é titular ou suplente. |
| `20261007150000_suspended_form_unpublish_delete.sql` | Permite despublicar ou excluir um formulário cuja coleta está totalmente suspensa. |
| `20261008120000_action_plan_start_date_change.sql` | Solicitação e decisão administrativa para alteração do prazo inicial da ação. |
| `20261106120000_exercise_2026_interim_exclusion.sql` | Exercício 2026 sem relatório de monitoramento nem FAMI preliminar; o resultado oficial permanece no fechamento do diagnóstico. |
| `20261124140000_commit_action_plan_document_column_reference.sql` | Qualifica as colunas da confirmação do comprovante para o arquivo não permanecer só no Storage. |
| `20261127120000_action_plan_document_storage_path_reference.sql` | Qualifica `storage_path` na remoção e no descarte do comprovante para a operação não abortar por ambiguidade. |
| `20261211121000_action_plan_monitoring_deadline_change_view.sql` | A situação de solicitação de alteração de prazo filtra o pedido do prazo final ainda sem decisão. |
| `20261214130000_action_plan_monitoring_result_units.sql` | A lista do plano pagina a unidade que a tela mostra: seção, ação ou organização. |
| `20261216120000_action_plan_progress_reset_on_open_adjustment.sql` | Enquanto a recomendação tem ajuste aberto, o percentual anterior deixa de ser piso e o progresso volta a ser informado a partir de 0%. |
| `20261216133000_correct_action_informs_supervision.sql` | Grava a correção da ação e informa a supervisão com o mesmo texto, na mesma transação. |
| `20261217100000_admin_situation_filter_split.sql` | Separa a situação da recomendação da execução do plano. |
| `20261217110000_retire_redundant_supervision_note_types.sql` | Impede criar parecer, encaminhamento e pendência. O histórico antigo continua legível. |
| `20261217130000_drop_retired_supervision_note_types.sql` | Reclassifica o histórico e deixa só comentário, solicitação de ajuste e aceite. |
| `20261217140000_approval_follows_action_revision.sql` | Dispara o acompanhamento quando a revisão muda só no gatilho anterior e leva as comprovações ativas. |
| `20261217150000_approval_remains_effective_on_revision.sql` | O aceite vigente acompanha a revisão corrente e deixa de ser aposentado por essa mudança. |
| `20261217160000_rename_approval_carry_forward.sql` | Renomeia a função e o gatilho para o efeito vigente: levar o aceite com a revisão. |

## Regras

- migrations usam timestamp de 14 dígitos, compatível com o histórico do Supabase CLI;
- schema vigente nasce diretamente com FAMI oficial `v7`;
- `cycle_processings` continua aceitando identificadores históricos `v3`–`v7` e pesos congelados 1,5/2 para importação sem recalcular o passado;
- FAMI preliminar permanece em tabelas/RPC próprios e não altera `fami_results`;
- `evidence_kind` já nasce com `text`;
- `action_plan_documents` já nasce com `file_validation_status`; não existe `malware_scan_*`;
- `action_plans` já nasce com `start_date` e concorrência por `revision`;
- a carga inicial real de 2026 entra somente por `data/bootstrap-2026/` + `scripts/bootstrap/import-2026.mjs`;
- seeds em `supabase/seeds/` são apenas para desenvolvimento/reset e não participam do cutover histórico.

## Aplicação e validação

```bash
npm run db:audit:migrations
supabase db reset --local
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run gen:types
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run check:generated-types
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run db:verify
```

Na primeira implantação com os dados reais de 2026, **não use seeds de desenvolvimento**. Aplique o schema em banco novo e execute `npm run bootstrap:2026`.

As 10 migrations da baseline (`20260812000100`–`20260812001000`) são imutáveis. Evoluções futuras seguem como migrations incrementais timestampadas posteriores; a primeira é `20260812001100_action_plan_deadline_change_requests.sql`.
