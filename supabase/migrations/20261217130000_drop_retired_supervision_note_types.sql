-- Parecer e encaminhamento passam a ser comentário.
-- Pendência passa a ser solicitação de ajuste.
-- O texto, as datas e o ciclo de vida permanecem.

update public.action_plan_supervision_notes
set note_type = 'adjustment_request'
where note_type = 'pending';

update public.action_plan_supervision_notes
set note_type = 'comment'
where note_type in ('opinion', 'forwarding');

do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'action_plan_supervision_notes'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%note_type%'
  loop
    execute format(
      'alter table public.action_plan_supervision_notes drop constraint %I',
      constraint_name
    );
  end loop;
end $$;

alter table public.action_plan_supervision_notes
  add constraint action_plan_supervision_notes_note_type_check
  check (note_type in ('comment', 'adjustment_request', 'approval'));

alter table public.action_plan_supervision_notes
  add constraint action_plan_supervision_action_required_check
  check (note_type not in ('adjustment_request', 'approval') or action_plan_id is not null);

alter table public.action_plan_supervision_notes
  add constraint action_plan_supervision_lifecycle_check
  check (
    (note_type = 'adjustment_request'
      and lifecycle_status in ('open', 'acknowledged', 'resolved', 'cancelled'))
    or (note_type = 'approval' and lifecycle_status in ('effective', 'superseded'))
    or (note_type = 'comment' and lifecycle_status = 'recorded')
  );

create or replace function public.enforce_action_plan_supervision_note()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action public.action_plans%rowtype;
begin
  if new.author_role <> 'admin'::public.app_user_role then
    raise exception 'supervision_note_requires_admin_author' using errcode = '42501';
  end if;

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
    from public.action_plan_supervision_notes open_request
    where open_request.action_plan_id = v_action.id
      and open_request.note_type = 'adjustment_request'
      and open_request.lifecycle_status in ('open', 'acknowledged')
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
  'Valida o registro de supervisão. Comentário, solicitação de ajuste e aceite podem ser criados. O aceite exige ação concluída e sem solicitação de ajuste aberta; comprovação da execução é opcional.';

create or replace function public.guard_action_plan_progress_monotonic()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.progress_percentage < old.progress_percentage
     and not exists (
       select 1
       from public.action_plan_supervision_notes n
       where n.recommendation_id = new.recommendation_id
         and n.note_type = 'adjustment_request'
         and n.lifecycle_status in ('open', 'acknowledged')
     )
  then
    raise exception 'action_plan_progress_cannot_decrease' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

comment on function public.guard_action_plan_progress_monotonic() is
  'Impede redução de action_plans.progress_percentage, exceto enquanto a recomendação tem ajuste aberto. Nesse caso o percentual anterior deixa de valer.';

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
    and note.note_type = 'adjustment_request'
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

create or replace function public.cycle_action_plan_supervision_blockers(p_cycle_id uuid)
returns table (
  recommendation_id uuid,
  action_plan_id uuid,
  blocker text
)
language sql
security definer
set search_path = public
stable
as $$
  with latest_processing as (
    select cp.id
    from public.cycle_processings cp
    where cp.cycle_id = p_cycle_id
      and cp.status = 'completed'::public.cycle_processing_status
    order by cp.processing_version desc
    limit 1
  ), applicable_recommendations as (
    select r.id
    from public.recommendations r
    join public.cycles c on c.id = r.cycle_id
    join public.question_versions qv on qv.id = r.question_version_id
    where r.cycle_id = p_cycle_id
      and r.cycle_processing_id = (select id from latest_processing)
      and not exists (
        select 1 from public.processing_waiver_snapshots pws
        where pws.cycle_processing_id = r.cycle_processing_id
          and pws.question_id = qv.question_id
      )
      and not exists (
        select 1 from public.recommendation_exceptions ex
        where ex.recommendation_id = r.id
          and ex.status = 'approved'
      )
  ), active_actions as (
    select ap.*
    from public.action_plans ap
    join applicable_recommendations ar on ar.id = ap.recommendation_id
    where ap.status <> 'cancelled'::public.action_plan_status
  )
  select ar.id, null::uuid, 'exception_pending'::text
  from applicable_recommendations ar
  where exists (
    select 1 from public.recommendation_exceptions ex
    where ex.recommendation_id = ar.id
      and ex.status = 'requested'
      and (ex.prazo is null or ex.prazo >= current_date)
  )
  union all
  select ar.id, null::uuid, 'missing_active_action'::text
  from applicable_recommendations ar
  where not exists (
    select 1 from public.recommendation_exceptions ex
    where ex.recommendation_id = ar.id
      and ex.status = 'requested'
      and (ex.prazo is null or ex.prazo >= current_date)
  )
    and not exists (
      select 1 from active_actions ap where ap.recommendation_id = ar.id
    )
  union all
  select ap.recommendation_id, ap.id, 'action_not_completed'::text
  from active_actions ap
  where ap.status <> 'done'::public.action_plan_status
  union all
  select ap.recommendation_id, ap.id, 'open_supervision_request'::text
  from active_actions ap
  where exists (
    select 1 from public.action_plan_supervision_notes n
    where n.action_plan_id = ap.id
      and n.note_type = 'adjustment_request'
      and n.lifecycle_status in ('open', 'acknowledged')
  )
  union all
  select ap.recommendation_id, ap.id, 'action_not_approved'::text
  from active_actions ap
  where ap.status = 'done'::public.action_plan_status
    and not exists (
      select 1 from public.action_plan_supervision_notes open_request
      where open_request.action_plan_id = ap.id
        and open_request.note_type = 'adjustment_request'
        and open_request.lifecycle_status in ('open', 'acknowledged')
    )
    and not exists (
      select 1 from public.action_plan_supervision_notes n
      where n.action_plan_id = ap.id
        and n.note_type = 'approval'
        and n.lifecycle_status = 'effective'::public.supervision_note_lifecycle_status
        and n.action_revision = ap.revision
    );
$$;

comment on function public.cycle_action_plan_supervision_blockers(uuid) is
  'Bloqueios de encerramento do ciclo no plano de integridade e compliance. Comprovação da execução não é pré-requisito.';

-- A situação da recomendação considera somente solicitação de ajuste.

create or replace view public.current_recommendation_read_model
with (security_invoker = true)
as
with official_processing as (
  select distinct on (cp.cycle_id)
    cp.id as cycle_processing_id,
    cp.cycle_id
  from public.cycle_processings cp
  join public.cycles c on c.id = cp.cycle_id
  where cp.status = 'completed'
    and c.state in ('validated', 'completed')
  order by cp.cycle_id, cp.processing_version desc, cp.id desc
)
select
  r.id as recommendation_id,
  r.cycle_id,
  r.cycle_processing_id,
  r.question_version_id,
  r.tipo::text as recommendation_type,
  r.text as recommendation_text,
  r.source,
  r.origin,
  r.created_at as recommendation_created_at,
  c.state as cycle_state,
  c.period_label,
  c.organization_id,
  o.name as organization_name,
  fv.form_id,
  f.name as form_name,
  fv.version as form_version,
  qv.question_id,
  qv.prompt as question_prompt,
  qv.section_id,
  qv.section_name,
  qv.section_order,
  qv.axis_id,
  qv.axis_name,
  coalesce(fq.order_index, 0) as question_order,
  coalesce(ps.action_plans, '[]'::jsonb) as action_plans,
  coalesce(ps.plan_count, 0) > 0 as has_action_plan,
  case
    when (
      case
        when c.state in ('validated', 'completed') then exists (
          select 1
          from public.processing_waiver_snapshots pws
          where pws.cycle_processing_id = r.cycle_processing_id
            and pws.question_id = qv.question_id
        )
        else exists (
          select 1
          from public.question_organization_waivers qow
          where qow.organization_id = c.organization_id
            and qow.question_id = qv.question_id
        )
      end
    ) or coalesce(ex.has_approved, false) then 'dismissed'
    when coalesce(ex.has_pending, false) then 'exception_requested'
    when coalesce(ps.plan_count, 0) = 0 then 'generated'
    when coalesce(ps.only_cancelled, false) then 'generated'
    when coalesce(ps.has_open_adjustment, false) then 'adjustment_requested'
    when coalesce(ps.has_active, false) then 'in_action_plan'
    when coalesce(ps.has_completed, false)
      and coalesce(ps.all_completed_approved, false) then 'completed'
    when coalesce(ps.has_completed, false) then 'awaiting_approval'
    else 'generated'
  end as recommendation_status
from public.recommendations r
join official_processing op
  on op.cycle_id = r.cycle_id
 and op.cycle_processing_id = r.cycle_processing_id
join public.cycles c on c.id = r.cycle_id
join public.organizations o on o.id = c.organization_id
join public.form_versions fv on fv.id = c.form_version_id
join public.forms f on f.id = fv.form_id
join public.question_versions qv on qv.id = r.question_version_id
left join public.form_questions fq
  on fq.form_version_id = c.form_version_id
 and fq.question_version_id = r.question_version_id
left join lateral (
  select
    count(*)::integer as plan_count,
    bool_or(ap.status in ('todo', 'doing')) as has_active,
    bool_or(ap.status = 'done') as has_completed,
    bool_and(ap.status = 'cancelled') as only_cancelled,
    bool_or(exists (
      select 1
      from public.action_plan_supervision_notes n
      where n.action_plan_id = ap.id
        and n.note_type = 'adjustment_request'
        and n.lifecycle_status in ('open', 'acknowledged')
    )) as has_open_adjustment,
    bool_and(
      ap.status = 'cancelled'
      or (
        ap.status = 'done'
        and exists (
          select 1
          from public.action_plan_supervision_notes n
          where n.action_plan_id = ap.id
            and n.note_type = 'approval'
            and n.lifecycle_status = 'effective'
            and n.action_revision = ap.revision
        )
        and not exists (
          select 1
          from public.action_plan_supervision_notes n
          where n.action_plan_id = ap.id
            and n.note_type = 'adjustment_request'
            and n.lifecycle_status in ('open', 'acknowledged')
        )
      )
    ) as all_completed_approved,
    jsonb_agg(
      jsonb_build_object(
        'id', ap.id,
        'action_text', ap.action_text,
        'start_date', ap.start_date,
        'due_date', ap.due_date,
        'responsible_user_id', ap.responsible_user_id,
        'responsible_label', ap.responsible_label,
        'progress_percentage', ap.progress_percentage,
        'status', ap.status,
        'execution_notes', ap.execution_notes,
        'created_at', ap.created_at,
        'updated_at', ap.updated_at,
        'revision', ap.revision,
        'documents', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', d.id,
              'action_revision', d.action_revision,
              'kind', d.kind,
              'title', d.title,
              'external_link', d.external_link,
              'original_filename', d.original_filename,
              'mime_type', d.mime_type,
              'size_bytes', d.size_bytes,
              'file_validation_status', d.file_validation_status,
              'created_at', d.created_at
            ) order by d.created_at desc, d.id desc
          )
          from public.action_plan_documents d
          where d.action_plan_id = ap.id
            and d.deactivated_at is null
        ), '[]'::jsonb)
      ) order by ap.created_at asc, ap.id asc
    ) as action_plans
  from public.action_plans ap
  where ap.recommendation_id = r.id
) ps on true
left join lateral (
  select
    bool_or(ex.status = 'approved') as has_approved,
    bool_or(
      ex.status = 'requested'
      and (ex.prazo is null or ex.prazo >= current_date)
    ) as has_pending
  from public.recommendation_exceptions ex
  where ex.recommendation_id = r.id
) ex on true;

comment on view public.current_recommendation_read_model is
  'Situação da recomendação derivada de dispensa, exceção, ações e aceite vigente. Comprovação da execução é opcional. Ações ordenadas pela criação.';

notify pgrst, 'reload schema';
