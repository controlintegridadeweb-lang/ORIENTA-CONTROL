-- Mudar a revisão da ação não apaga o aceite.
-- A comparação com a revisão antiga devolvia a recomendação para aguardando aceite
-- mesmo com a execução concluída. O aceite vigente passa a valer na revisão corrente.

create or replace function public.supersede_action_plan_approval_after_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.revision is distinct from old.revision then
    update public.action_plan_supervision_notes
    set action_revision = new.revision
    where action_plan_id = new.id
      and note_type = 'approval'
      and lifecycle_status = 'effective'::public.supervision_note_lifecycle_status;
  end if;
  return new;
end;
$$;

comment on function public.supersede_action_plan_approval_after_change() is
  'Leva o aceite vigente para a revisão corrente quando a ação muda. Não aposenta o aceite.';

-- Aceite que continuou efetivo na revisão anterior.
update public.action_plan_supervision_notes as note
set action_revision = plan.revision
from public.action_plans as plan
where note.action_plan_id = plan.id
  and note.note_type = 'approval'
  and note.lifecycle_status = 'effective'::public.supervision_note_lifecycle_status
  and note.action_revision is distinct from plan.revision;

-- Aceite aposentado só pela mudança de revisão, sem solicitação de ajuste posterior
-- e sem outro aceite vigente.
update public.action_plan_supervision_notes as note
set
  lifecycle_status = 'effective'::public.supervision_note_lifecycle_status,
  action_revision = plan.revision
from public.action_plans as plan
where note.action_plan_id = plan.id
  and plan.status = 'done'::public.action_plan_status
  and note.note_type = 'approval'
  and note.lifecycle_status = 'superseded'::public.supervision_note_lifecycle_status
  and not exists (
    select 1
    from public.action_plan_supervision_notes as current_approval
    where current_approval.action_plan_id = plan.id
      and current_approval.note_type = 'approval'
      and current_approval.lifecycle_status = 'effective'::public.supervision_note_lifecycle_status
  )
  and not exists (
    select 1
    from public.action_plan_supervision_notes as later_adjustment
    where later_adjustment.action_plan_id = plan.id
      and later_adjustment.note_type = 'adjustment_request'
      and later_adjustment.created_at > note.created_at
  )
  and note.id = (
    select latest.id
    from public.action_plan_supervision_notes as latest
    where latest.action_plan_id = plan.id
      and latest.note_type = 'approval'
      and latest.lifecycle_status = 'superseded'::public.supervision_note_lifecycle_status
    order by latest.created_at desc, latest.id desc
    limit 1
  );
