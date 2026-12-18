-- ============================================================================
-- Verificação: "Ajuste atendido" sem percentual diferente tira a ação de concluída.
-- Resposta que repete o mesmo percentual não conta. Percentual diferente permanece.
-- Pré: _seed_minimal.sql. Saída esperada: "ATTENDED ADJUSTMENT DROPS UNRECORDED PROGRESS: OK".
-- ============================================================================
begin;

insert into auth.users(id, email)
values ('00000000-0000-0000-0000-0000000000ad', 'respondent-attended-adjustment@orienta.test')
on conflict do nothing;
insert into public.profiles(user_id, role, organization_id, full_name)
values (
  '00000000-0000-0000-0000-0000000000ad',
  'respondent',
  '00000000-0000-0000-0000-0000000000b1',
  'Respondente Ajuste Atendido'
)
on conflict (user_id) do update
  set role = excluded.role,
      organization_id = excluded.organization_id;

insert into public.cycles(id, form_version_id, organization_id, period_id, period_label, state)
values (
  '00000000-0000-0000-0000-000000000ccd',
  '00000000-0000-0000-0000-000000000bb1',
  '00000000-0000-0000-0000-0000000000b1',
  (public.ensure_form_period(
    '00000000-0000-0000-0000-000000000bb1',
    'attended-adjustment-drop',
    'attended-adjustment-drop'
  )).id,
  'attended-adjustment-drop',
  'validated'
), (
  '00000000-0000-0000-0000-000000000cce',
  '00000000-0000-0000-0000-000000000bb1',
  '00000000-0000-0000-0000-0000000000b1',
  (public.ensure_form_period(
    '00000000-0000-0000-0000-000000000bb1',
    'attended-adjustment-keep',
    'attended-adjustment-keep'
  )).id,
  'attended-adjustment-keep',
  'validated'
)
on conflict (id) do update
  set state = 'validated',
      period_id = excluded.period_id;

insert into public.cycle_processings(id, cycle_id, processing_version, status, fami_policy_version, completed_at)
values
  ('00000000-0000-0000-0000-000000000eed', '00000000-0000-0000-0000-000000000ccd', 1, 'completed', 'v7', now()),
  ('00000000-0000-0000-0000-000000000eee', '00000000-0000-0000-0000-000000000cce', 1, 'completed', 'v7', now())
on conflict (id) do update set status = 'completed', completed_at = now();

insert into public.recommendations(id, cycle_id, cycle_processing_id, question_version_id, tipo, text)
values
  (
    '00000000-0000-0000-0000-000000000b9d',
    '00000000-0000-0000-0000-000000000ccd',
    '00000000-0000-0000-0000-000000000eed',
    '00000000-0000-0000-0000-0000000000f1',
    'nao_implementacao',
    'Recomendação sem gravação depois do ajuste'
  ),
  (
    '00000000-0000-0000-0000-000000000b9e',
    '00000000-0000-0000-0000-000000000cce',
    '00000000-0000-0000-0000-000000000eee',
    '00000000-0000-0000-0000-0000000000f1',
    'nao_implementacao',
    'Recomendação com gravação depois do ajuste'
  )
on conflict (id) do nothing;

insert into public.action_plans(
  id, recommendation_id, axis_id, action_text, start_date, due_date,
  responsible_user_id, responsible_label, progress_percentage, status, revision, completed_at
)
select
  plan.id,
  plan.recommendation_id,
  qv.axis_id,
  plan.action_text,
  current_date,
  current_date + 30,
  '00000000-0000-0000-0000-0000000000ad',
  'Integridade — Respondente Ajuste Atendido',
  100,
  'done',
  1,
  now()
from (
  values
    (
      '00000000-0000-0000-0000-000000000a9d'::uuid,
      '00000000-0000-0000-0000-000000000b9d'::uuid,
      'Executar a ação cujo percentual antigo não vale'
    ),
    (
      '00000000-0000-0000-0000-000000000a9e'::uuid,
      '00000000-0000-0000-0000-000000000b9e'::uuid,
      'Executar a ação regravada depois do pedido'
    )
) as plan(id, recommendation_id, action_text)
join public.question_versions qv on qv.id = '00000000-0000-0000-0000-0000000000f1'
on conflict (id) do update
  set progress_percentage = 100,
      status = 'done',
      revision = 1,
      completed_at = now();

insert into public.action_plan_supervision_notes (
  id, recommendation_id, action_plan_id, author_id, author_role, note_type, lifecycle_status, body
)
values
  (
    '00000000-0000-0000-0000-000000000d9d',
    '00000000-0000-0000-0000-000000000b9d',
    '00000000-0000-0000-0000-000000000a9d',
    '00000000-0000-0000-0000-0000000000a1',
    'admin',
    'adjustment_request',
    'recorded',
    'Atualizar o percentual conforme a execução real.'
  ),
  (
    '00000000-0000-0000-0000-000000000d9e',
    '00000000-0000-0000-0000-000000000b9e',
    '00000000-0000-0000-0000-000000000a9e',
    '00000000-0000-0000-0000-0000000000a1',
    'admin',
    'adjustment_request',
    'recorded',
    'Atualizar o percentual conforme a execução real.'
  )
on conflict (id) do nothing;

update public.action_plan_supervision_notes
set lifecycle_status = 'acknowledged',
    response_body = 'A descrição foi atualizada.',
    responded_by = '00000000-0000-0000-0000-0000000000ad',
    responded_at = clock_timestamp(),
    created_at = clock_timestamp() - interval '10 minutes'
where id in (
  '00000000-0000-0000-0000-000000000d9d',
  '00000000-0000-0000-0000-000000000d9e'
)
  and lifecycle_status = 'open';

insert into public.action_plan_progress_updates (
  id,
  action_plan_id,
  previous_percentage,
  new_percentage,
  previous_status,
  new_status,
  description,
  created_by,
  created_at
)
values (
  '00000000-0000-0000-0000-000000000f9d',
  '00000000-0000-0000-0000-000000000a9d',
  100,
  100,
  'done',
  'done',
  'Resposta do órgão sem alterar o percentual.',
  '00000000-0000-0000-0000-0000000000ad',
  clock_timestamp() - interval '5 minutes'
),
(
  '00000000-0000-0000-0000-000000000f9e',
  '00000000-0000-0000-0000-000000000a9e',
  100,
  40,
  'done',
  'doing',
  'Percentual diferente gravado depois do pedido.',
  '00000000-0000-0000-0000-0000000000ad',
  clock_timestamp() - interval '5 minutes'
)
on conflict (id) do nothing;

select public.decide_action_plan_supervision_request(
  '00000000-0000-0000-0000-000000000d9d',
  '00000000-0000-0000-0000-0000000000a1',
  'resolved',
  'Ajuste considerado atendido.'
);

select public.decide_action_plan_supervision_request(
  '00000000-0000-0000-0000-000000000d9e',
  '00000000-0000-0000-0000-0000000000a1',
  'resolved',
  'Ajuste considerado atendido com o percentual regravado.'
);

do $$
declare
  v_progress integer;
  v_status public.action_plan_status;
  v_completed_at timestamptz;
  v_recommendation_status text;
  v_cleared integer;
  v_kept integer;
begin
  select progress_percentage, status, completed_at
    into v_progress, v_status, v_completed_at
  from public.action_plans
  where id = '00000000-0000-0000-0000-000000000a9d';

  if v_progress <> 0 or v_status <> 'todo' or v_completed_at is not null then
    raise exception
      'ação sem gravação nova permaneceu %/% (concluída em %)',
      v_progress, v_status, v_completed_at;
  end if;

  select count(*) into v_cleared
  from public.action_plan_progress_updates
  where action_plan_id = '00000000-0000-0000-0000-000000000a9d'
    and new_percentage = 0
    and new_status = 'todo'
    and description = 'O percentual anterior deixa de valer porque o ajuste foi atendido sem nova gravação.';

  if v_cleared <> 1 then
    raise exception 'registro da queda do percentual antigo ausente (encontrados=%)', v_cleared;
  end if;

  select recommendation_status into v_recommendation_status
  from public.current_recommendation_read_model
  where recommendation_id = '00000000-0000-0000-0000-000000000b9d';

  if v_recommendation_status is distinct from 'in_action_plan' then
    raise exception
      'situação sem gravação nova permaneceu %, esperada in_action_plan',
      v_recommendation_status;
  end if;

  select progress_percentage, status
    into v_progress, v_status
  from public.action_plans
  where id = '00000000-0000-0000-0000-000000000a9e';

  if v_progress <> 100 or v_status <> 'done' then
    raise exception
      'ação regravada foi alterada para %/%',
      v_progress, v_status;
  end if;

  select count(*) into v_kept
  from public.action_plan_progress_updates
  where action_plan_id = '00000000-0000-0000-0000-000000000a9e'
    and new_percentage = 0;

  if v_kept <> 0 then
    raise exception 'percentual regravado foi descartado';
  end if;

  select recommendation_status into v_recommendation_status
  from public.current_recommendation_read_model
  where recommendation_id = '00000000-0000-0000-0000-000000000b9e';

  if v_recommendation_status is distinct from 'awaiting_approval' then
    raise exception
      'situação regravada permaneceu %, esperada awaiting_approval',
      v_recommendation_status;
  end if;
end $$;

do $$ begin raise notice 'ATTENDED ADJUSTMENT DROPS UNRECORDED PROGRESS: OK'; end $$;

rollback;
