import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { parseUuidParam } from "@/shared/validation/uuid";

type Props = {
  children: ReactNode;
  params: Promise<{ recommendationId: string }>;
};

/** O workspace por recomendação saiu. Cada página redireciona para o documento ou para a seção. */
export default async function AdminPlanoAcaoDetailLayout({ children, params }: Props) {
  const { recommendationId: rawId } = await params;
  if (!parseUuidParam(rawId)) {
    redirect("/admin/plano-acao");
  }

  return children;
}
