import { redirectAdminSectionToMonitoring } from "@/features/improvement-management/action-plans/components/section/section-action-plan-route-page";

type Props = {
  params: Promise<{ sectionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Page({ params, searchParams }: Props) {
  const [{ sectionId }, sp] = await Promise.all([params, searchParams]);
  redirectAdminSectionToMonitoring(sectionId, sp);
}
