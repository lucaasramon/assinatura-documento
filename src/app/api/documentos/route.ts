import { after } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { db, documentos } from "@/db";
import { LIMITES } from "@/lib/site";
import { avisarErro, semParametros } from "@/lib/servidor/avisos";
import { abrirAcesso, guardarBloco, hash, novoCodigoAcesso, novoId } from "@/lib/servidor/cofre";
import { limparVencidos, nomeCookie, opcoesCookie } from "@/lib/servidor/documentos";
import { ErroPublico, lerJson, limitar, limitarGeral, responder, rota } from "@/lib/servidor/http";

const Entrada = z.object({
  nome: z.string().max(400),
  tipo: z.enum(["pdf", "imagem"]),
  tamanho: z.number().int().min(20).max(LIMITES.arquivoBytes),
});

/** Remove caminho, caracteres de controle e de direção (usados para disfarçar extensões) do nome. */
const limparNome = (nome: string) =>
  nome.normalize("NFC").replace(/^.*[\\/]/, "").replace(/[\p{C}<>:"|?*]/gu, "").replace(/\.[^.]{1,8}$/, "").trim().slice(0, 120) || "documento";

export const POST = rota(async (req) => {
  await limitar(req, "enviar", 30);
  const r = Entrada.safeParse(await lerJson(req));
  if (!r.success) throw new ErroPublico(`Envie um arquivo de até ${LIMITES.arquivoBytes / 1048576} MB.`);
  await limitarGeral("enviar", 10_000);
  const id = novoId();
  const codigo = novoCodigoAcesso();
  await db.insert(documentos).values({
    id, acessoHash: hash(codigo), tipo: r.data.tipo, tamanho: r.data.tamanho,
    expiraEm: new Date(Date.now() + LIMITES.horasDisponivel * 3_600_000),
  });
  await guardarBloco(abrirAcesso(id, codigo), "nome", 0, Buffer.from(limparNome(r.data.nome)));
  (await cookies()).set(nomeCookie(id), codigo, opcoesCookie);
  after(() => limparVencidos(20).catch(async (e) => {
    console.error("[limpeza]", semParametros(e));
    await avisarErro({ nivel: "aviso", titulo: "Falha ao apagar documentos vencidos", erro: e });
  }));
  return responder({ id }, 201);
});
