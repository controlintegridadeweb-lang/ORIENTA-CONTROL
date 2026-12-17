-- O gatilho e a função ainda se chamavam como se aposentassem o aceite.
-- A regra vigente leva o aceite vigente para a revisão corrente.

alter function public.supersede_action_plan_approval_after_change()
  rename to carry_forward_action_plan_approval_on_revision;

alter trigger action_plans_supersede_stale_approval on public.action_plans
  rename to action_plans_carry_forward_approval;

comment on function public.carry_forward_action_plan_approval_on_revision() is
  'Leva o aceite vigente para a revisão corrente quando a ação muda. Não aposenta o aceite.';

comment on trigger action_plans_carry_forward_approval on public.action_plans is
  'Leva o aceite vigente para a revisão corrente quando a revisão muda, inclusive se o incremento ocorreu só no gatilho BEFORE.';
