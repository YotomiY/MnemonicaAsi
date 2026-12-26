// Copies the parts of pdf.js that the browser loads by address: the worker, and the fonts and
// image decoders that scanned books need. Runs before `next dev` and `next build`.
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const from = dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json")), to = "public/pdfjs";
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const d of ["cmaps", "standard_fonts", "wasm", "iccs"]) cpSync(join(from, d), join(to, d), { recursive: true });
cpSync(join(from, "legacy/build/pdf.worker.min.mjs"), join(to, "worker.mjs"));
