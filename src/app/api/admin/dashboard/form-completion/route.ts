import { NextResponse } from "next/server";
import { z } from "zod";
import { withRoute } from "@/infrastructure/api/with-route";
import { countOrganizationsThatCompletedForm } from "@/features/dashboard/form-completion";
import { createSupabaseServiceRoleClient } from "@/infrastructure/supabase/server";

const querySchema = z.object({
  formId: z.string().uuid().optional(),
  organizationId: z.string().uuid().optional(),
});

function optionalParam(value: string | null): string | undefined {
  if (value == null || value.trim().length === 0) return undefined;
  return value;
}

export const GET = withRoute(
  {
    roles: ["admin"],
    route: "/api/admin/dashboard/form-completion",
    logMessage: "Failed to count organizations that completed a form",
    internalErrorMessage: "Falha ao contar órgãos que realizaram o formulário.",
  },
  async ({ request }) => {
    const url = new URL(request.url);
    const parsed = querySchema.safeParse({
      formId: optionalParam(url.searchParams.get("formId")),
      organizationId: optionalParam(url.searchParams.get("organizationId")),
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Selecione um formulário ou um órgão válido." },
        { status: 400 },
      );
    }

    const organizationCount = await countOrganizationsThatCompletedForm(
      createSupabaseServiceRoleClient(),
      parsed.data,
    );
    return NextResponse.json({ organizationCount });
  },
);
