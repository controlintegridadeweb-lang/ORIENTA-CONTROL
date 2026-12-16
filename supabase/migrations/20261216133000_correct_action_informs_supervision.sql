-- A correção devolvida e a resposta à supervisão seguem na mesma transação.
-- O texto de "o que foi corrigido" vira a providência informada das notas abertas.

create or replace function public.correct_respondent_action_plan(
  p_actor_user_id uuid,
  p_organization_id uuid,
  p_plan_id uuid,
  p_recommendation_id uuid,
  p_action_text text,
  p_due_date date,
  p_start_date date,
  p_responsible_sector text,
  p_responsible_user_id uuid,
  p_progress_percentage integer,
  p_cancelled boolean,
  p_expected_revision bigint,
  p_execution_notes text,
  p_progress_update_description text,
  p_supervision_note_ids uuid[]
)
returns table(plan_id uuid, mode text, revision bigint)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_requested integer;
  v_open integer;
begin
  if nullif(btrim(coalesce(p_progress_update_description, '')), '') is null then
    raise exception 'supervision_response_required' using errcode = '23514';
  end if;
  v_requested := coalesce(cardinality(p_supervision_note_ids), 0);
  if v_requested < 1 or v_requested > 25 then
    raise exception 'supervision_response_required' using errcode = '23514';
  end if;
  if (
    select count(distinct note_id)
    from unnest(p_supervision_note_ids) as requested(note_id)
  ) <> v_requested then
    raise exception 'supervision_request_not_open' using errcode = '23514';
  end if;

  perform 1
  from public.action_plan_supervision_notes note
  where note.id = any (p_supervision_note_ids)
  for update;

  select count(*)
    into v_open
  from public.action_plan_supervision_notes note
  where note.id = any (p_supervision_note_ids)
    and note.recommendation_id = p_recommendation_id
    and note.note_type in ('adjustment_request', 'pending')
    and note.lifecycle_status = 'open'::public.supervision_note_lifecycle_status
    and (note.action_plan_id is null or note.action_plan_id = p_plan_id);

  if v_open <> v_requested then
    raise exception 'supervision_request_not_open' using errcode = '23514';
  end if;

  return query
  select saved.plan_id, saved.mode, saved.revision
  from public.save_respondent_action_plan(
    p_actor_user_id,
    p_organization_id,
    p_plan_id,
    p_recommendation_id,
    p_action_text,
    p_due_date,
    p_start_date,
    p_responsible_sector,
    p_responsible_user_id,
    p_progress_percentage,
    coalesce(p_cancelled, false),
    p_expected_revision,
    p_execution_notes,
    p_progress_update_description
  ) as saved;

  update public.action_plan_supervision_notes
  set lifecycle_status = 'acknowledged'::public.supervision_note_lifecycle_status,
      response_body = btrim(p_progress_update_description),
      responded_by = p_actor_user_id,
      responded_at = now()
  where id = any (p_supervision_note_ids);
end;
$$;

comment on function public.correct_respondent_action_plan(
  uuid, uuid, uuid, uuid, text, date, date, text, uuid, integer, boolean, bigint, text, text, uuid[]
) is
  'Grava a correção da ação e informa a supervisão com o mesmo texto, na mesma transação.';

revoke all on function public.correct_respondent_action_plan(
  uuid, uuid, uuid, uuid, text, date, date, text, uuid, integer, boolean, bigint, text, text, uuid[]
) from public;

grant execute on function public.correct_respondent_action_plan(
  uuid, uuid, uuid, uuid, text, date, date, text, uuid, integer, boolean, bigint, text, text, uuid[]
) to service_role;

notify pgrst, 'reload schema';
