-- A resposta do ajuste grava o texto mesmo quando o percentual não muda.
-- Essa linha não é gravação nova: "Ajuste atendido" ainda tira a ação de concluída.

create or replace function public.decide_action_plan_supervision_request(
  p_note_id uuid,
  p_actor_user_id uuid,
  p_decision public.supervision_note_lifecycle_status,
  p_resolution_body text
)
returns public.action_plan_supervision_notes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_note public.action_plan_supervision_notes%rowtype;
  v_plan public.action_plans%rowtype;
begin
  if p_decision not in (
    'resolved'::public.supervision_note_lifecycle_status,
    'cancelled'::public.supervision_note_lifecycle_status
  ) then
    raise exception 'supervision_decision_invalid' using errcode = '23514';
  end if;
  if nullif(btrim(p_resolution_body), '') is null then
    raise exception 'supervision_resolution_required' using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.user_id = p_actor_user_id
      and p.role = 'admin'::public.app_user_role
  ) then
    raise exception 'supervision_decision_not_authorized' using errcode = '42501';
  end if;

  perform public.set_audit_actor(p_actor_user_id);

  select * into v_note
  from public.action_plan_supervision_notes
  where id = p_note_id
  for update;

  if not found then
    raise exception 'supervision_note_not_found' using errcode = 'P0002';
  end if;
  if v_note.note_type not in ('adjustment_request', 'pending')
     or v_note.lifecycle_status not in (
       'open'::public.supervision_note_lifecycle_status,
       'acknowledged'::public.supervision_note_lifecycle_status
     ) then
    raise exception 'supervision_request_not_pending' using errcode = '23514';
  end if;
  if p_decision = 'resolved'::public.supervision_note_lifecycle_status
     and v_note.lifecycle_status <> 'acknowledged'::public.supervision_note_lifecycle_status then
    raise exception 'supervision_resolution_requires_response' using errcode = '23514';
  end if;

  perform public.lock_supervision_cycle(v_note.recommendation_id);

  -- Ainda com o pedido reconhecido, para o piso do percentual permitir a queda.
  if p_decision = 'resolved'::public.supervision_note_lifecycle_status
     and v_note.note_type = 'adjustment_request'
     and v_note.action_plan_id is not null
     and not exists (
       select 1
       from public.action_plan_progress_updates progress
       where progress.action_plan_id = v_note.action_plan_id
         and progress.created_at > v_note.created_at
         and progress.new_percentage is distinct from progress.previous_percentage
     )
  then
    select * into v_plan
    from public.action_plans
    where id = v_note.action_plan_id
    for update;

    if found
       and v_plan.status <> 'cancelled'::public.action_plan_status
       and (
         v_plan.progress_percentage <> 0
         or v_plan.status <> 'todo'::public.action_plan_status
       )
    then
      update public.action_plans
      set progress_percentage = 0,
          status = 'todo'::public.action_plan_status,
          completed_at = null
      where id = v_plan.id;

      insert into public.action_plan_progress_updates (
        action_plan_id,
        previous_percentage,
        new_percentage,
        previous_status,
        new_status,
        description,
        created_by
      ) values (
        v_plan.id,
        v_plan.progress_percentage,
        0,
        v_plan.status,
        'todo'::public.action_plan_status,
        'O percentual anterior deixa de valer porque o ajuste foi atendido sem nova gravação.',
        p_actor_user_id
      );
    end if;
  end if;

  update public.action_plan_supervision_notes
  set lifecycle_status = p_decision,
      resolution_body = btrim(p_resolution_body),
      resolved_by = p_actor_user_id,
      resolved_at = now()
  where id = p_note_id
  returning * into v_note;

  if p_decision = 'cancelled'::public.supervision_note_lifecycle_status
     and v_note.note_type = 'adjustment_request'
     and v_note.action_plan_id is not null then
    perform public.create_action_plan_supervision_note(
      v_note.recommendation_id,
      v_note.action_plan_id,
      p_actor_user_id,
      'adjustment_request',
      v_note.resolution_body
    );
  end if;

  return v_note;
end;
$$;

comment on function public.decide_action_plan_supervision_request(
  uuid, uuid, public.supervision_note_lifecycle_status, text
) is
  'Encerra a solicitação. Considerar atendida mantém o registro fechado. Sem percentual diferente gravado depois do pedido, o valor anterior deixa de valer e a ação sai de concluída. Resposta com o mesmo percentual não conta como gravação nova. Solicitar novo ajuste abre outro pedido com a justificativa.';

-- Ações já marcadas como atendidas, sem percentual diferente depois do pedido
-- e ainda concluídas, perdem o valor que não volta a valer. Linha com o mesmo
-- percentual é só a resposta do órgão. O piso está fechado, então o reparo
-- passa por fora dele. A notificação de atualização da organização não se aplica.
alter table public.action_plans disable trigger action_plans_guard_progress_monotonic;
alter table public.action_plans disable trigger action_plans_notify_admin;

do $$
declare
  v_note public.action_plan_supervision_notes%rowtype;
  v_plan public.action_plans%rowtype;
  v_actor uuid;
begin
  for v_note in
    select note.*
    from public.action_plan_supervision_notes note
    join public.action_plans plan on plan.id = note.action_plan_id
    join public.recommendations recommendation on recommendation.id = plan.recommendation_id
    join public.cycles cycle on cycle.id = recommendation.cycle_id
    where note.note_type = 'adjustment_request'
      and note.lifecycle_status = 'resolved'::public.supervision_note_lifecycle_status
      and note.action_plan_id is not null
      and note.resolved_at is not null
      and cycle.state = 'validated'::public.cycle_state
      and plan.status <> 'cancelled'::public.action_plan_status
      and (
        plan.progress_percentage <> 0
        or plan.status <> 'todo'::public.action_plan_status
      )
      and not exists (
        select 1
        from public.action_plan_supervision_notes open_note
        where open_note.action_plan_id = note.action_plan_id
          and open_note.note_type = 'adjustment_request'
          and open_note.lifecycle_status in (
            'open'::public.supervision_note_lifecycle_status,
            'acknowledged'::public.supervision_note_lifecycle_status
          )
      )
      and not exists (
        select 1
        from public.action_plan_supervision_notes later
        where later.action_plan_id = note.action_plan_id
          and later.note_type = 'adjustment_request'
          and later.id <> note.id
          and later.lifecycle_status in (
            'resolved'::public.supervision_note_lifecycle_status,
            'cancelled'::public.supervision_note_lifecycle_status
          )
          and later.resolved_at > note.resolved_at
      )
      and not exists (
        select 1
        from public.action_plan_progress_updates progress
        where progress.action_plan_id = note.action_plan_id
          and progress.created_at > note.created_at
          and progress.new_percentage is distinct from progress.previous_percentage
      )
  loop
    v_actor := coalesce(v_note.resolved_by, v_note.author_id);
    perform public.set_audit_actor(v_actor);

    select * into v_plan
    from public.action_plans
    where id = v_note.action_plan_id
    for update;

    if not found
       or v_plan.status = 'cancelled'::public.action_plan_status
       or (
         v_plan.progress_percentage = 0
         and v_plan.status = 'todo'::public.action_plan_status
       )
    then
      continue;
    end if;

    update public.action_plans
    set progress_percentage = 0,
        status = 'todo'::public.action_plan_status,
        completed_at = null
    where id = v_plan.id;

    insert into public.action_plan_progress_updates (
      action_plan_id,
      previous_percentage,
      new_percentage,
      previous_status,
      new_status,
      description,
      created_by
    ) values (
      v_plan.id,
      v_plan.progress_percentage,
      0,
      v_plan.status,
      'todo'::public.action_plan_status,
      'O percentual anterior deixa de valer porque o ajuste foi atendido sem nova gravação.',
      v_actor
    );
  end loop;
end $$;

alter table public.action_plans enable trigger action_plans_guard_progress_monotonic;
alter table public.action_plans enable trigger action_plans_notify_admin;
