-- A revisão da ação sobe em BEFORE UPDATE, sem a coluna revision no SET.
-- No PostgreSQL, o gatilho limitado à coluna revision não dispara quando o
-- valor muda só nesse gatilho anterior. O aceite ficava efetivo na revisão
-- antiga e a recomendação voltava a aguardar aceite.

drop trigger if exists action_plans_supersede_stale_approval on public.action_plans;
drop trigger if exists action_plans_carry_forward_documents on public.action_plans;

create trigger action_plans_supersede_stale_approval
after update on public.action_plans
for each row
when (old.revision is distinct from new.revision)
execute function public.supersede_action_plan_approval_after_change();

create trigger action_plans_carry_forward_documents
after update on public.action_plans
for each row
when (old.revision is distinct from new.revision)
execute function public.carry_forward_action_plan_documents_on_revision();

comment on trigger action_plans_supersede_stale_approval on public.action_plans is
  'Aposenta o aceite vigente quando a revisão muda, inclusive se o incremento ocorreu só no gatilho BEFORE.';

comment on trigger action_plans_carry_forward_documents on public.action_plans is
  'Leva as comprovações ativas para a revisão corrente quando a revisão muda, inclusive se o incremento ocorreu só no gatilho BEFORE.';

-- Aceites que permaneceram efetivos depois que a revisão da ação já tinha mudado.
update public.action_plan_supervision_notes as note
set lifecycle_status = 'superseded'::public.supervision_note_lifecycle_status
from public.action_plans as plan
where note.action_plan_id = plan.id
  and note.note_type = 'approval'
  and note.lifecycle_status = 'effective'::public.supervision_note_lifecycle_status
  and note.action_revision is distinct from plan.revision;

-- Comprovações ativas que ficaram na revisão anterior e não há aceite da revisão corrente.
update public.action_plan_documents as document
set action_revision = plan.revision
from public.action_plans as plan
join public.recommendations as recommendation on recommendation.id = plan.recommendation_id
join public.cycles as cycle on cycle.id = recommendation.cycle_id
where document.action_plan_id = plan.id
  and document.deactivated_at is null
  and document.action_revision is distinct from plan.revision
  and cycle.state = 'validated'::public.cycle_state
  and not exists (
    select 1
    from public.action_plan_supervision_notes as current_approval
    where current_approval.action_plan_id = plan.id
      and current_approval.note_type = 'approval'
      and current_approval.lifecycle_status = 'effective'::public.supervision_note_lifecycle_status
      and current_approval.action_revision = plan.revision
  );
