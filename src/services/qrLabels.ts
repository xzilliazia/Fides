import * as Print from "expo-print";
import { Platform } from "react-native";
import QRCode from "qrcode";
import type { EquipmentRow } from "./database.types";
import { runWithBackgroundLockSuspended } from "./sessionLockGuard";

export interface QrMatrix {
  size: number;
  modules: boolean[];
}

const DEFAULT_QUIET_ZONE = 2;
const DARK_COLOR = "#101827";
const LIGHT_COLOR = "#FFFFFF";

/**
 * Converts an asset code into a square boolean QR module matrix.
 */
export function buildQrMatrix(value: string): QrMatrix {
  const normalizedValue = value.trim();
  if (!normalizedValue) {
    throw new Error("Kode alat tidak boleh kosong.");
  }

  const qr = QRCode.create(normalizedValue, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  const modules = Array.from(qr.modules.data, (cell) => cell === 1);
  return { size, modules };
}

/**
 * Escapes user- or database-supplied text before embedding in printable HTML.
 */
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Builds crisp inline SVG markup for a QR code suitable for A4 printing.
 */
export function buildQrSvgMarkup(
  value: string,
  quietZone: number = DEFAULT_QUIET_ZONE,
): string {
  const { size, modules } = buildQrMatrix(value);
  const viewBoxSize = size + quietZone * 2;
  const rects: string[] = [];

  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (!modules[row * size + col]) {
        continue;
      }
      rects.push(
        `<rect x="${col + quietZone}" y="${row + quietZone}" width="1" height="1" fill="${DARK_COLOR}" />`,
      );
    }
  }

  return [
    `<svg viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" role="img" aria-label="QR ${escapeHtml(value.trim())}">`,
    `<rect width="${viewBoxSize}" height="${viewBoxSize}" fill="${LIGHT_COLOR}" />`,
    rects.join(""),
    `</svg>`,
  ].join("");
}

function buildLabelCardHtml(item: EquipmentRow): string {
  const categoryHtml = item.category
    ? `<p class="category">${escapeHtml(item.category)}</p>`
    : "";

  return [
    `<article class="label-card">`,
    `<p class="brand">FIDES LAB</p>`,
    `<div class="qr-box">${buildQrSvgMarkup(item.asset_code)}</div>`,
    `<h2 class="name">${escapeHtml(item.name)}</h2>`,
    categoryHtml,
    `<p class="code">${escapeHtml(item.asset_code)}</p>`,
    `</article>`,
  ].join("");
}

/**
 * Builds an A4 printable HTML sheet arranged in a 2-column cuttable grid.
 */
export function buildPrintableQrSheetHtml(items: EquipmentRow[]): string {
  const cardsHtml = items.map(buildLabelCardHtml).join("\n");

  return `<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Label QR Alat Fides Lab</title>
    <style>
      @page {
        size: A4;
        margin: 12mm;
      }
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0;
        padding: 0;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        color: #101827;
        background: #FFFFFF;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 10mm;
      }
      .label-card {
        border: 1px dashed #94A3B8;
        border-radius: 8px;
        padding: 14px;
        text-align: center;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .brand {
        margin: 0 0 8px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        color: #0D47A1;
      }
      .qr-box {
        width: 148px;
        height: 148px;
        margin: 0 auto 10px;
      }
      .qr-box svg {
        display: block;
        width: 100%;
        height: 100%;
      }
      .name {
        margin: 0;
        font-size: 14px;
        font-weight: 700;
        line-height: 1.3;
      }
      .category {
        margin: 4px 0 0;
        font-size: 11px;
        color: #475569;
      }
      .code {
        margin: 8px 0 0;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.04em;
      }
    </style>
  </head>
  <body>
    <main class="grid">
      ${cardsHtml}
    </main>
  </body>
</html>`;
}

/**
 * Opens the native or web print dialog for one or more equipment QR labels.
 */
export async function printEquipmentQrLabels(items: EquipmentRow[]): Promise<void> {
  if (items.length === 0) {
    throw new Error("Tidak ada data alat untuk dicetak.");
  }

  const html = buildPrintableQrSheetHtml(items);

  if (Platform.OS === "web" && typeof window !== "undefined") {
    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.open();
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
      return;
    }
  }

  await runWithBackgroundLockSuspended(() => Print.printAsync({ html }));
}
