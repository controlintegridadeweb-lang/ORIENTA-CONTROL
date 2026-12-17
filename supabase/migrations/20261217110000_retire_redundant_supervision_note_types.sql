-- Parecer, encaminhamento e pendência deixam de ser criados.
-- O check da tabela continua aceitando esses valores para o histórico já gravado.
-- Pendência aberta continua bloqueando o aceite e aceitando resposta do órgão.

create or replace function public.enforce_action_plan_supervision_note()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action public.action_plans%rowtype;
begin
  if new.note_type in ('opinion', 'forwarding', 'pending') then
    raise exception 'supervision_note_type_retired' using errcode = '23514';
  end if;

  if new.author_role <> 'admin'::public.app_user_role then
    raise exception 'supervision_note_requires_admin_author' using errcode = '42501';
  end if;

  -- Ação e ciclo usam a mesma ordem de bloqueio das mutações do plano:
  -- primeiro a ação, depois o ciclo. Isso evita aceite obsoleto e deadlocks
  -- com edição ou encerramento concorrente.
  if new.action_plan_id is not null then
    select ap.* into v_action
    from public.action_plans ap
    where ap.id = new.action_plan_id
    for update;

    if not found then
      raise exception 'supervision_action_not_found' using errcode = 'P0002';
    end if;
    if v_action.recommendation_id <> new.recommendation_id then
      raise exception 'supervision_action_recommendation_mismatch' using errcode = '23514';
    end if;
  end if;

  perform public.lock_supervision_cycle(new.recommendation_id);

  if new.action_plan_id is null then
    if new.note_type in ('adjustment_request', 'approval') then
      raise exception 'supervision_note_action_required' using errcode = '23514';
    end if;
    new.action_revision := null;
    new.action_snapshot := '{}'::jsonb;
    new.lifecycle_status := 'recorded'::public.supervision_note_lifecycle_status;
    return new;
  end if;

  if new.note_type in ('adjustment_request', 'approval')
     and v_action.status = 'cancelled'::public.action_plan_status then
    raise exception 'supervision_cancelled_action_not_allowed' using errcode = '23514';
  end if;
  if new.note_type = 'approval' and v_action.status <> 'done'::public.action_plan_status then
    raise exception 'supervision_approval_requires_completed_action' using errcode = '23514';
  end if;
  if new.note_type = 'approval' and exists (
    select 1
    from public.action_plan_supervision_notes pending_note
    where pending_note.action_plan_id = v_action.id
      and pending_note.note_type in ('adjustment_request', 'pending')
      and pending_note.lifecycle_status in ('open', 'acknowledged')
  ) then
    raise exception 'supervision_approval_has_open_request' using errcode = '23514';
  end if;

  new.action_revision := v_action.revision;
  new.action_snapshot := jsonb_build_object(
    'id', v_action.id,
    'revision', v_action.revision,
    'actionText', v_action.action_text,
    'dueDate', v_action.due_date,
    'responsibleUserId', v_action.responsible_user_id,
    'responsibleLabel', v_action.responsible_label,
    'status', v_action.status,
    'completedAt', v_action.completed_at,
    'executionNotes', v_action.execution_notes,
    'updatedAt', v_action.updated_at
  );

  if new.note_type = 'adjustment_request' then
    new.lifecycle_status := 'open'::public.supervision_note_lifecycle_status;
    update public.action_plan_supervision_notes
    set lifecycle_status = 'superseded'::public.supervision_note_lifecycle_status
    where action_plan_id = v_action.id
      and note_type = 'approval'
      and lifecycle_status = 'effective'::public.supervision_note_lifecycle_status;
  elsif new.note_type = 'approval' then
    new.lifecycle_status := 'effective'::public.supervision_note_lifecycle_status;
    update public.action_plan_supervision_notes
    set lifecycle_status = 'superseded'::public.supervision_note_lifecycle_status
    where action_plan_id = v_action.id
      and note_type = 'approval'
      and lifecycle_status = 'effective'::public.supervision_note_lifecycle_status;
  else
    new.lifecycle_status := 'recorded'::public.supervision_note_lifecycle_status;
  end if;

  return new;
end;
$$;

comment on function public.enforce_action_plan_supervision_note() is
  'Valida o registro de supervisão. Comentário, solicitação de ajuste e aceite podem ser criados. Parecer, encaminhamento e pendência ficam restritos ao histórico. O aceite exige ação concluída e sem solicitação ou pendência aberta; comprovação da execução é opcional.';
