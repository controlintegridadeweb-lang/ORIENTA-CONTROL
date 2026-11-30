import { recommendationCardType } from "@/features/improvement-management/recommendations/components/recommendation-card-typography";
import type { SectionOriginQuestion } from "@/features/improvement-management/action-plans/section-action-plan-model";

type Props = {
  questions: readonly SectionOriginQuestion[];
};

/** Perguntas no mesmo texto corrido do card de recomendação. */
export function OriginQuestionList({ questions }: Props) {
  if (questions.length === 0) {
    return <p className={recommendationCardType.content}>—</p>;
  }

  return (
    <ol className="space-y-3">
      {questions.map((question, index) => (
        <li
          key={question.id}
          className={`${recommendationCardType.content} whitespace-pre-wrap`}
        >
          {questions.length > 1 ? (
            <span className="mr-2 tabular-nums text-slate-500">{index + 1}.</span>
          ) : null}
          {question.prompt || "—"}
        </li>
      ))}
    </ol>
  );
}
