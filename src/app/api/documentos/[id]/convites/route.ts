import { z } from "zod";
import { limparNomePessoa } from "@/lib/servidor/assinatura";
import { criarConvite } from "@/lib/servidor/convite";
import { abrirPronto, estadoDe } from "@/lib/servidor/documentos";
import { ErroPublico, lerJson, limitar, responder, rota } from "@/lib/servidor/http";

const Entrada = z.object({ nome: z.string().max(400) });

/** Cria um link de uso único para uma pessoa assinar em outro aparelho. */
export const POST = rota<{ id: string }>(async (req, { id }) => {
  await limitar(req, "convidar", 60);
  const { acesso, codigo } = await abrirPronto(id);
  const r = Entrada.safeParse(await lerJson(req));
  if (!r.success) throw new ErroPublico("Dados inválidos.");
  await criarConvite(acesso, codigo, r.data.nome.trim() && limparNomePessoa(r.data.nome));
  return responder(await estadoDe(id), 201);
});
