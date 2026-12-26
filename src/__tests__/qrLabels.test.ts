import type { EquipmentRow } from "../services/database.types";
import {
  buildPrintableQrSheetHtml,
  buildQrMatrix,
  buildQrSvgMarkup,
} from "../services/qrLabels";

const sampleEquipment: EquipmentRow = {
  id: "eq-1",
  asset_code: "FIDES-NET-001",
  name: 'MikroTik <Router> & "Switch"',
  category: "Jaringan",
  description: "Router 5-port Gigabit Ethernet.",
  image_url: null,
  status: "available",
  created_at: "2026-12-26T00:00:00Z",
};

describe("qrLabels", () => {
  it("builds a valid square QR matrix and rejects blank values", () => {
    const matrix = buildQrMatrix("FIDES-NET-001");
    expect(matrix.size).toBeGreaterThanOrEqual(21);
    expect(matrix.modules).toHaveLength(matrix.size * matrix.size);
    expect(matrix.modules.some(Boolean)).toBe(true);
    expect(matrix.modules.some((cell) => !cell)).toBe(true);

    expect(() => buildQrMatrix("   ")).toThrow("Kode alat tidak boleh kosong.");
  });

  it("generates inline SVG markup with rect modules", () => {
    const svg = buildQrSvgMarkup("FIDES-NET-001");
    expect(svg).toContain("<svg");
    expect(svg).toContain("<rect");
  });

  it("builds printable A4 HTML sheet with escaped metadata and inline SVG", () => {
    const html = buildPrintableQrSheetHtml([sampleEquipment]);
    expect(html).toContain("FIDES LAB");
    expect(html).toContain("FIDES-NET-001");
    expect(html).toContain("MikroTik &lt;Router&gt; &amp; &quot;Switch&quot;");
    expect(html).toContain("<svg");
    expect(html).toContain("size: A4");
  });
});
