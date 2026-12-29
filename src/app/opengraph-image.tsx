import { ImageResponse } from "next/og";
import { PRECO_TEXTO, site } from "@/lib/site";

export const alt = "Assine seu documento pela internet";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Imagem() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#fff", color: "#14233a", padding: 80, borderBottom: "24px solid #1d4482" }}>
      <div style={{ fontSize: 40, fontWeight: 700, color: "#1d4482" }}>{site.nome}</div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.1, maxWidth: 900 }}>Assine seu documento pela internet</div>
        <svg width="440" height="110" viewBox="0 0 220 80" style={{ marginTop: 24 }}><path d="M12 56C26 50 44 14 54 12c9-1-14 46-6 48 7 1 15-25 23-25 6 0-5 20 2 21 6 1 9-17 16-17 6 0-3 16 3 17 8 1 12-34 21-38 7-2-10 36-4 38 6 1 10-15 17-15 5 0-1 13 4 14 7 1 11-12 18-13 8 0 1 12 8 12 12 0 26-9 50-14" fill="none" stroke="#12357e" strokeWidth="3" strokeLinecap="round" /></svg>
      </div>
      <div style={{ fontSize: 36, color: "#465672" }}>{`${PRECO_TEXTO} por documento, sem cadastro`}</div>
    </div>, size);
}
