-- ============================================================================
-- Verificação de integração: editar a ação sem citar revision mantém o aceite
-- vigente na revisão nova e leva a comprovação ativa junto.
-- Pré: _seed_minimal.sql. Saída esperada: "ACTION PLAN APPROVAL FOLLOWS REVISION: OK".
-- ============================================================================
begin;

set local session_replication_role = replica;
insert into auth.users(id, email)
values ('00000000-0000-0000-0000-0000000000ab','respondent-approval-revision@orienta.test')
on conflict do nothing;
insert into public.profiles(user_id, role, organization_id, full_name)
values (
  '00000000-0000-0000-0000-0000000000ab',
  'respondent',
  '00000000-0000-0000-0000-0000000000b1',
  'Respondente Aceite'
)
on conflict (user_id) do update
  set role = excluded.role,
      organization_id = excluded.organization_id;
insert into public.cycles(id, form_version_id, organization_id, period_id, period_label, state)
values (
  '00000000-0000-0000-0000-000000000ccb',
  '00000000-0000-0000-0000-000000000bb1',
  '00000000-0000-0000-0000-0000000000b1',
  (public.ensure_form_period(
    '00000000-0000-0000-0000-000000000bb1',
    'approval-revision',
    'approval-revision'
  )).id,
  'approval-revision',
  'validated'
)
on conflict (id) do update set state = 'validated', period_id = excluded.period_id;
insert into public.cycle_processings(id, cycle_id, processing_version, status, fami_policy_version, completed_at)
values (
  '00000000-0000-0000-0000-000000000eeb',
  '00000000-0000-0000-0000-000000000ccb',
  1,
  'completed',
  'v7',
  now()
)
on conflict (id) do update set status = 'completed', completed_at = now();
insert into public.recommendations(id, cycle_id, cycle_processing_id, question_version_id, tipo, text)
values (
  '00000000-0000-0000-0000-000000000b9b',
  '00000000-0000-0000-0000-000000000ccb',
  '00000000-0000-0000-0000-000000000eeb',
  '00000000-0000-0000-0000-0000000000f1',
  'nao_implementacao',
  'Recomendação para teste de aceite que acompanha a revisão'
)
on conflict (id) do nothing;
insert into public.action_plans(
  id, recommendation_id, axis_id, action_text, start_date, due_date,
  responsible_user_id, responsible_label, progress_percentage, status, revision, completed_at
)
select
  '00000000-0000-0000-0000-000000000a9b',
  '00000000-0000-0000-0000-000000000b9b',
  qv.axis_id,
  'Executar a ação aceita na revisão inicial',
  current_date,
  current_date + 30,
  '00000000-0000-0000-0000-0000000000ab',
  'Integridade — Respondente Aceite',
  100,
  'done',
  1,
  now()
from public.question_versions qv
where qv.id = '00000000-0000-0000-0000-0000000000f1'
on conflict (id) do update
  set action_text = excluded.action_text,
      progress_percentage = 100,
      status = 'done',
      revision = 1,
      completed_at = now();
set local session_replication_role = origin;

do $$
declare
  v_plan_id constant uuid := '00000000-0000-0000-0000-000000000a9b';
  v_revision bigint;
  v_approval public.supervision_note_lifecycle_status;
  v_document_revision bigint;
  v_status text;
begin
  -- A comprovação entra antes do aceite. Inserir o documento com o aceite
  -- já efetivo na mesma revisão é recusado por action_plan_document_approval_effective.
  insert into public.action_plan_documents (
    id,
    action_plan_id,
    organization_id,
    action_revision,
    kind,
    title,
    external_link,
    uploaded_by
  ) values (
    '00000000-0000-0000-0000-000000000d9b',
    v_plan_id,
    '00000000-0000-0000-0000-0000000000b1',
    1,
    'link',
    'Página institucional',
    'https://example.com/evidencia-aceite',
    '00000000-0000-0000-0000-0000000000ab'
  );

  insert into public.action_plan_supervision_notes (
    recommendation_id,
    action_plan_id,
    action_revision,
    author_id,
    author_role,
    note_type,
    lifecycle_status,
    body
  ) values (
    '00000000-0000-0000-0000-000000000b9b',
    v_plan_id,
    1,
    '00000000-0000-0000-0000-0000000000ab',
    'admin',
    'approval',
    'effective',
    'Comprovação aceita na revisão inicial.'
  );

  update public.action_plans
  set action_text = 'Executar a ação aceita na revisão inicial'
  where id = v_plan_id;

  select revision into v_revision from public.action_plans where id = v_plan_id;
  select lifecycle_status into v_approval
  from public.action_plan_supervision_notes
  where action_plan_id = v_plan_id
    and note_type = 'approval';

  if v_revision is distinct from 1 or v_approval is distinct from 'effective' then
    raise exception
      'FALHOU(same-text): revisão % e aceite %; o texto igual não pode aposentar o aceite',
      v_revision, v_approval;
  end if;

  update public.action_plans
  set action_text = 'Executar a ação com o texto alterado depois do aceite'
  where id = v_plan_id;

  select revision into v_revision from public.action_plans where id = v_plan_id;
  select lifecycle_status into v_approval
  from public.action_plan_supervision_notes
  where action_plan_id = v_plan_id
    and note_type = 'approval';
  select action_revision into v_document_revision
  from public.action_plan_documents
  where id = '00000000-0000-0000-0000-000000000d9b';
  select recommendation_status into v_status
  from public.current_recommendation_read_model
  where recommendation_id = '00000000-0000-0000-0000-000000000b9b';

  if v_revision is distinct from 2 then
    raise exception 'FALHOU(revision): revisão esperada 2, obtida %', v_revision;
  end if;
  if v_approval is distinct from 'effective' then
    raise exception 'FALHOU(approval): aceite esperado effective, obtido %', v_approval;
  end if;
  if v_document_revision is distinct from 2 then
    raise exception 'FALHOU(document): comprovação esperada na revisão 2, obtida %', v_document_revision;
  end if;
  if v_status is distinct from 'completed' then
    raise exception 'FALHOU(status): situação esperada completed, obtida %', v_status;
  end if;
end $$;

set local session_replication_role = replica;
delete from public.action_plan_documents where id = '00000000-0000-0000-0000-000000000d9b';
delete from public.action_plan_supervision_notes where action_plan_id = '00000000-0000-0000-0000-000000000a9b';
delete from public.action_plans where id = '00000000-0000-0000-0000-000000000a9b';
delete from public.recommendations where id = '00000000-0000-0000-0000-000000000b9b';
delete from public.cycle_processings where id = '00000000-0000-0000-0000-000000000eeb';
delete from public.cycles where id = '00000000-0000-0000-0000-000000000ccb';
delete from public.profiles where user_id = '00000000-0000-0000-0000-0000000000ab';
delete from auth.users where id = '00000000-0000-0000-0000-0000000000ab';
set local session_replication_role = origin;

do $$ begin raise notice 'ACTION PLAN APPROVAL FOLLOWS REVISION: OK'; end $$;

commit;
