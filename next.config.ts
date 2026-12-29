import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";
import { CLARITY_ID, PAGINAS_CLARITY } from "./src/lib/clarity";

const dev = process.env.NODE_ENV !== "production";

/**
 * Nas telas do documento, nada é carregado nem enviado para outros sites: mesmo que algum conteúdo indevido chegasse
 * à página, connect-src/img-src/form-action impedem que documentos saiam daqui. A única exceção do site é o Clarity,
 * só nas páginas públicas (src/lib/clarity.ts) e só com NEXT_PUBLIC_CLARITY_ID. As imagens dele (c.clarity.ms e c.bing.com)
 * ficam bloqueadas de propósito: servem para sincronizar cookies de publicidade.
 */
const montarCsp = (clarity = false) => [
  "default-src 'self'",
  // 'unsafe-inline' é exigido pelas páginas estáticas do Next; 'wasm-unsafe-eval' pelo leitor de PDF.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${clarity ? " https://www.clarity.ms https://scripts.clarity.ms" : ""}${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data: blob:",
  `connect-src 'self' data: blob:${clarity ? " https://*.clarity.ms" : ""}${dev ? " ws:" : ""}`,
  "worker-src 'self' blob:",
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  // Em desenvolvimento, deixa o celular da mesma rede abrir o link de assinatura pelo IP deste computador.
  allowedDevOrigins: dev ? Object.values(networkInterfaces()).flatMap((l) => l ?? []).filter((i) => i.family === "IPv4" && !i.internal).map((i) => i.address) : [],
  serverExternalPackages: ["sharp", "@libsql/client"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: montarCsp() },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
      // Para o mesmo cabeçalho, vale a última regra que combina: aqui só entram os endereços exatos das páginas públicas.
      ...(CLARITY_ID ? PAGINAS_CLARITY : []).map((source) => ({ source, headers: [{ key: "Content-Security-Policy", value: montarCsp(true) }] })),
      { source: "/assinar/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/convite/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

export default config;
