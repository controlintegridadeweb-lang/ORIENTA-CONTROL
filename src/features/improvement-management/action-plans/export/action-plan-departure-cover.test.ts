import { beforeEach, describe, expect, it, vi } from "vitest";

const readFile = vi.hoisted(() =>
  vi.fn(async () => {
    const error = new Error("arquivo ausente") as NodeJS.ErrnoException;
    error.code = "ENOENT";
    throw error;
  }),
);

vi.mock("node:fs/promises", () => ({
  readFile,
}));

import { generateActionPlanPdf } from "./action-plan-export-pdf";
import { getActionPlanExportData } from "./get-action-plan-export-data";

describe("capa do relatório quando o arquivo público não está no deploy", () => {
  beforeEach(() => {
    readFile.mockClear();
  });

  it("usa a capa embutida e ainda gera o PDF", async () => {
    const file = await generateActionPlanPdf({
      ...getActionPlanExportData([], "2026-08-14"),
      variant: "departure",
    });

    expect(readFile).toHaveBeenCalled();
    expect(Buffer.from(file.content).subarray(0, 4).toString()).toBe("%PDF");
  });
});
