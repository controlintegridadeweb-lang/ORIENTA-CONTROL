/**
 * Dispara o download de um arquivo já carregado na memória.
 * A blob URL precisa continuar válida até o navegador iniciar o arquivo;
 * revogá-la no mesmo tick cancela o download e deixa só um temporário.
 */
export function saveBrowserDownload(blob: Blob, filename: string): void {
  const downloadUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = downloadUrl;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 60_000);
}
