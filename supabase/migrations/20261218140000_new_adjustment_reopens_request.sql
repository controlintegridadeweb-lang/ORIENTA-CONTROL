-- "Solicitar novo ajuste" encerrava a solicitação e deixava a ação concluída.
-- Sem ajuste aberto, a recomendação voltava para aguardando aceite mesmo com o
-- percentual anterior já recusado. A justificativa passa a ser o novo pedido.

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
  'Encerra a solicitação. Considerar atendida mantém o registro fechado. Solicitar novo ajuste abre outro pedido com a justificativa, para a conclusão não voltar a aguardar aceite.';

-- Ações que já ficaram concluídas depois de "Solicitar novo ajuste", sem
-- percentual gravado em seguida e sem outro pedido, recebem o ajuste aberto.
do $$
declare
  v_note public.action_plan_supervision_notes%rowtype;
begin
  for v_note in
    select note.*
    from public.action_plan_supervision_notes note
    join public.action_plans plan on plan.id = note.action_plan_id
    where note.note_type = 'adjustment_request'
      and note.lifecycle_status = 'cancelled'::public.supervision_note_lifecycle_status
      and note.action_plan_id is not null
      and note.resolved_at is not null
      and nullif(btrim(note.resolution_body), '') is not null
      and plan.status <> 'cancelled'::public.action_plan_status
      and not exists (
        select 1
        from public.action_plan_supervision_notes later
        where later.action_plan_id = note.action_plan_id
          and later.note_type = 'adjustment_request'
          and later.id <> note.id
          and later.created_at > note.resolved_at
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
        from public.action_plan_progress_updates progress
        where progress.action_plan_id = note.action_plan_id
          and progress.created_at > note.resolved_at
      )
  loop
    perform public.set_audit_actor(v_note.resolved_by);
    perform public.create_action_plan_supervision_note(
      v_note.recommendation_id,
      v_note.action_plan_id,
      v_note.resolved_by,
      'adjustment_request',
      v_note.resolution_body
    );
  end loop;
end $$;
