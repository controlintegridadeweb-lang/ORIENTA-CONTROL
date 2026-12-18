// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { saveBrowserDownload } from "./browser-download";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("saveBrowserDownload", () => {
  it("não revoga a blob URL no mesmo tick do clique", () => {
    vi.useFakeTimers();
    const revoke = vi.fn();
    const create = vi.fn(() => "blob:relatorio");
    vi.stubGlobal("URL", { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.fn();
    vi.spyOn(document, "createElement").mockReturnValue({
      click,
      remove: vi.fn(),
      rel: "",
      href: "",
      download: "",
    } as unknown as HTMLAnchorElement);
    vi.spyOn(document.body, "appendChild").mockImplementation((node) => node);

    saveBrowserDownload(new Blob(["pdf"]), "relatorio-plano.pdf");

    expect(click).toHaveBeenCalledOnce();
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(59_999);
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revoke).toHaveBeenCalledWith("blob:relatorio");
  });
});
