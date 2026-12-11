import { formSurface } from "@/shared/layout/form-surface";

export function DeadlineChangeRequestTag() {
  return (
    <span className={`${formSurface.badge.base} ${formSurface.badge.warning}`}>
      Solicitação de alteração de prazo
    </span>
  );
}
