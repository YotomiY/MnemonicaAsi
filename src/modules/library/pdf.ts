"use client";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import type { Chapter } from "./model";
import { guessOffset, sampleSheets, titleFromFile, usefulTitle, type Sample } from "./pages";

const load = () => import("pdfjs-dist/legacy/build/pdf.mjs").then((m) => { m.GlobalWorkerOptions.workerSrc = "/pdfjs/worker.mjs"; return m; });

/** Reads only the parts of the file it needs, so a large scan doesn't fill the memory. */
export async function openPdf(file: Blob): Promise<PDFDocumentProxy> {
  const lib = await load();
  class Range extends lib.PDFDataRangeTransport {
    requestDataRange(a: number, b: number) {
      void file.slice(a, b).arrayBuffer().then((x) => this.onDataRange(a, new Uint8Array(x)));
    }
  }
  return lib.getDocument({
    range: new Range(file.size, null), disableAutoFetch: true, disableStream: true,
    cMapUrl: "/pdfjs/cmaps/", standardFontDataUrl: "/pdfjs/standard_fonts/", wasmUrl: "/pdfjs/wasm/", iccUrl: "/pdfjs/iccs/",
  }).promise;
}

/** The outer lines of a sheet, where page numbers are printed. */
async function edges(page: PDFPageProxy): Promise<string[]> {
  const { items } = await page.getTextContent();
  const rows = new Map<number, { x: number; s: string }[]>();
  for (const i of items) {
    if (!("str" in i) || !i.str.trim()) continue;
    const y = Math.round(i.transform[5] / 4);
    const at = [y, y - 1, y + 1].find((k) => rows.has(k)) ?? y;
    rows.set(at, [...(rows.get(at) ?? []), { x: i.transform[4], s: i.str }]);
  }
  const lines = [...rows].sort((a, b) => b[0] - a[0]).map(([, r]) => r.sort((a, b) => a.x - b.x).map((c) => c.s).join(" ").replace(/\s+/g, " ").trim());
  return lines.length > 4 ? [...lines.slice(0, 2), ...lines.slice(-2)] : lines;
}

async function picture(page: PDFPageProxy): Promise<string | undefined> {
  const one = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: 220 / one.width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width); canvas.height = Math.floor(viewport.height);
  await page.render({ canvas, viewport }).promise;
  const url = canvas.toDataURL("image/jpeg", 0.72);
  return url.length > 200_000 ? undefined : url;
}

export interface BookFile {
  title: string;
  /** From the PDF's own properties. */
  author?: string;
  pages: number;
  perSheet: 1 | 2;
  offset?: number;
  contents: Chapter[];
  cover?: string;
}
/** Everything a PDF says about itself. Throws when it can't be opened. */
export async function inspect(file: File): Promise<BookFile> {
  const pdf = await openPdf(file);
  try {
    const info = ((await pdf.getMetadata().catch(() => null))?.info ?? {}) as { Title?: string; Author?: string };
    const labels = await pdf.getPageLabels().catch(() => null);
    const samples: Sample[] = [];
    let wide = 0;
    for (const sheet of sampleSheets(pdf.numPages)) {
      const page = await pdf.getPage(sheet), v = page.getViewport({ scale: 1 });
      if (v.width > v.height * 1.15) wide++;
      samples.push({ sheet, lines: await edges(page).catch(() => []), label: labels?.[sheet - 1] });
      page.cleanup();
    }
    const perSheet = wide > samples.length / 2 ? 2 : 1;
    const contents: Chapter[] = [];
    for (const o of (await pdf.getOutline().catch(() => null)) ?? []) {
      try {
        const dest = typeof o.dest === "string" ? await pdf.getDestination(o.dest) : o.dest;
        if (dest?.[0] && o.title.trim()) contents.push({ title: o.title.trim(), sheet: typeof dest[0] === "number" ? dest[0] + 1 : (await pdf.getPageIndex(dest[0])) + 1 });
      } catch { /* a broken bookmark is skipped */ }
    }
    return {
      title: usefulTitle(info.Title) ?? titleFromFile(file.name), author: info.Author?.trim() || undefined,
      pages: pdf.numPages, perSheet, offset: guessOffset(samples, perSheet), contents: contents.slice(0, 200),
      cover: await picture(await pdf.getPage(1)).catch(() => undefined),
    };
  } finally { void pdf.loadingTask.destroy(); }
}
