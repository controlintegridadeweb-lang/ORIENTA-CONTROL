-- ============================================================================
-- Verificação: "Solicitar novo ajuste" abre outro pedido e a conclusão
-- deixa de ficar aguardando aceite.
-- Pré: _seed_minimal.sql. Saída esperada: "NEW ADJUSTMENT REOPENS REQUEST: OK".
-- ============================================================================
begin;

insert into auth.users(id, email)
values ('00000000-0000-0000-0000-0000000000ac', 'respondent-new-adjustment@orienta.test')
on conflict do nothing;
insert into public.profiles(user_id, role, organization_id, full_name)
values (
  '00000000-0000-0000-0000-0000000000ac',
  'respondent',
  '00000000-0000-0000-0000-0000000000b1',
  'Respondente Novo Ajuste'
)
on conflict (user_id) do update
  set role = excluded.role,
      organization_id = excluded.organization_id;

insert into public.cycles(id, form_version_id, organization_id, period_id, period_label, state)
values (
  '00000000-0000-0000-0000-000000000ccc',
  '00000000-0000-0000-0000-000000000bb1',
  '00000000-0000-0000-0000-0000000000b1',
  (public.ensure_form_period(
    '00000000-0000-0000-0000-000000000bb1',
    'new-adjustment',
    'new-adjustment'
  )).id,
  'new-adjustment',
  'validated'
)
on conflict (id) do update set state = 'validated', period_id = excluded.period_id;

insert into public.cycle_processings(id, cycle_id, processing_version, status, fami_policy_version, completed_at)
values (
  '00000000-0000-0000-0000-000000000eec',
  '00000000-0000-0000-0000-000000000ccc',
  1,
  'completed',
  'v7',
  now()
)
on conflict (id) do update set status = 'completed', completed_at = now();

insert into public.recommendations(id, cycle_id, cycle_processing_id, question_version_id, tipo, text)
values (
  '00000000-0000-0000-0000-000000000b9c',
  '00000000-0000-0000-0000-000000000ccc',
  '00000000-0000-0000-0000-000000000eec',
  '00000000-0000-0000-0000-0000000000f1',
  'nao_implementacao',
  'Recomendação para teste de novo ajuste'
)
on conflict (id) do nothing;

insert into public.action_plans(
  id, recommendation_id, axis_id, action_text, start_date, due_date,
  responsible_user_id, responsible_label, progress_percentage, status, revision, completed_at
)
select
  '00000000-0000-0000-0000-000000000a9c',
  '00000000-0000-0000-0000-000000000b9c',
  qv.axis_id,
  'Executar a ação enviada a 100 por cento',
  current_date,
  current_date + 30,
  '00000000-0000-0000-0000-0000000000ac',
  'Integridade — Respondente Novo Ajuste',
  100,
  'done',
  1,
  now()
from public.question_versions qv
where qv.id = '00000000-0000-0000-0000-0000000000f1'
on conflict (id) do update
  set progress_percentage = 100,
      status = 'done',
      revision = 1,
      completed_at = now();

insert into public.action_plan_supervision_notes (
  id, recommendation_id, action_plan_id, author_id, author_role, note_type, lifecycle_status, body
)
values (
  '00000000-0000-0000-0000-000000000d9c',
  '00000000-0000-0000-0000-000000000b9c',
  '00000000-0000-0000-0000-000000000a9c',
  '00000000-0000-0000-0000-0000000000a1',
  'admin',
  'adjustment_request',
  'recorded',
  'Atualizar o percentual conforme a execução real.'
)
on conflict (id) do nothing;

update public.action_plan_supervision_notes
set lifecycle_status = 'acknowledged',
    response_body = 'O percentual informado foi 100%.',
    responded_by = '00000000-0000-0000-0000-0000000000ac',
    responded_at = now()
where id = '00000000-0000-0000-0000-000000000d9c'
  and lifecycle_status = 'open';

select public.decide_action_plan_supervision_request(
  '00000000-0000-0000-0000-000000000d9c',
  '00000000-0000-0000-0000-0000000000a1',
  'cancelled',
  'Recomenda-se atualizar o percentual de progresso.'
);

do $$
declare
  v_open integer;
  v_body text;
  v_status text;
begin
  select count(*), min(body)
    into v_open, v_body
  from public.action_plan_supervision_notes
  where action_plan_id = '00000000-0000-0000-0000-000000000a9c'
    and note_type = 'adjustment_request'
    and lifecycle_status = 'open';

  if v_open <> 1 or v_body <> 'Recomenda-se atualizar o percentual de progresso.' then
    raise exception 'novo ajuste não foi aberto (abertos=%, texto=%)', v_open, v_body;
  end if;

  select recommendation_status into v_status
  from public.current_recommendation_read_model
  where recommendation_id = '00000000-0000-0000-0000-000000000b9c';

  if v_status is distinct from 'adjustment_requested' then
    raise exception 'situação permaneceu %, esperada adjustment_requested', v_status;
  end if;
end $$;

do $$ begin raise notice 'NEW ADJUSTMENT REOPENS REQUEST: OK'; end $$;

rollback;
