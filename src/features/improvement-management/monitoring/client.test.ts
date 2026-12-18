// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { exportAdminIntegrityPlanReport } from "./client";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("exportAdminIntegrityPlanReport", () => {
  it("mantém o PDF disponível até o navegador iniciar o download", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const revoke = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:plano"),
      revokeObjectURL: revoke,
    });
    const click = vi.fn();
    vi.spyOn(document, "createElement").mockReturnValue({
      click,
      remove: vi.fn(),
      rel: "",
      href: "",
      download: "",
    } as unknown as HTMLAnchorElement);
    vi.spyOn(document.body, "appendChild").mockImplementation((node) => node);
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(new Uint8Array([37, 80, 68, 70]), {
            status: 200,
            headers: {
              "Content-Type": "application/pdf",
              "Content-Disposition": 'attachment; filename="relatorio-plano.pdf"',
            },
          }),
      ),
    );

    await exportAdminIntegrityPlanReport({}, "pdf");

    expect(click).toHaveBeenCalledOnce();
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(revoke).toHaveBeenCalledWith("blob:plano");
  });
});
