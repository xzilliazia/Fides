import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";
import {
  fetchLabDocumentsAsync,
  formatFileSize,
  openLabDocumentAsync,
} from "../services/labDocuments";
import { getSupabaseClient } from "../services/supabase";

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(),
}));

jest.mock("react-native", () => ({
  Linking: { openURL: jest.fn() },
}));

jest.mock("../services/supabase", () => ({
  getSupabaseClient: jest.fn(),
}));

describe("labDocuments service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("formats file sizes across null, bytes, KB, and MB", () => {
    expect(formatFileSize(null)).toBe("Ukuran tidak tersedia");
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2.0 KB");
    expect(formatFileSize(1024 * 1024 * 2.5)).toBe("2.5 MB");
  });

  it("fetches lab documents ordered by updated_at desc", async () => {
    const sampleRows = [
      {
        id: "doc-1",
        title: "SOP Mikroskop",
        category: "sop",
        description: "Prosedur penggunaan",
        file_url: "https://example.com/sop.pdf",
        file_size_bytes: 1024,
        updated_at: "2026-12-25T10:00:00.000Z",
      },
    ];
    const order = jest.fn().mockResolvedValue({ data: sampleRows, error: null });
    const select = jest.fn().mockReturnValue({ order });
    const from = jest.fn().mockReturnValue({ select });
    (getSupabaseClient as jest.Mock).mockReturnValue({ from });

    const rows = await fetchLabDocumentsAsync();
    expect(from).toHaveBeenCalledWith("lab_documents");
    expect(order).toHaveBeenCalledWith("updated_at", { ascending: false });
    expect(rows).toEqual(sampleRows);
  });

  it("throws when Supabase returns an error loading lab documents", async () => {
    const order = jest
      .fn()
      .mockResolvedValue({ data: null, error: new Error("permission denied") });
    const select = jest.fn().mockReturnValue({ order });
    const from = jest.fn().mockReturnValue({ select });
    (getSupabaseClient as jest.Mock).mockReturnValue({ from });

    await expect(fetchLabDocumentsAsync()).rejects.toThrow("permission denied");
  });

  it("rejects non-HTTP(S) document URLs", async () => {
    await expect(openLabDocumentAsync("javascript:alert(1)")).rejects.toThrow(
      "Tautan dokumen tidak valid.",
    );
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  });

  it("opens valid HTTPS document URLs in WebBrowser and falls back to Linking", async () => {
    (WebBrowser.openBrowserAsync as jest.Mock).mockResolvedValueOnce({ type: "opened" });
    await openLabDocumentAsync("https://example.com/panduan.pdf");
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
      "https://example.com/panduan.pdf",
    );

    (WebBrowser.openBrowserAsync as jest.Mock).mockRejectedValueOnce(new Error("no browser"));
    await openLabDocumentAsync("https://example.com/praktikum.pdf");
    expect(Linking.openURL).toHaveBeenCalledWith("https://example.com/praktikum.pdf");
  });
});
