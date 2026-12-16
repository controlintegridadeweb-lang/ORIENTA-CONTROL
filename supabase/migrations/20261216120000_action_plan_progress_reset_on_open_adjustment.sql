-- Enquanto a recomendação tem ajuste aberto, o percentual anterior deixa de ser piso.
-- O respondente informa o progresso de novo a partir de 0%.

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
         and n.note_type in ('adjustment_request', 'pending')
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

notify pgrst, 'reload schema';
