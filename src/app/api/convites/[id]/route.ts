import { lerArquivo } from "@/lib/servidor/cofre";
import { abrirConvite, nomeSugerido } from "@/lib/servidor/convite";
import { responder, rota } from "@/lib/servidor/http";

export const GET = rota<{ id: string }>(async (req, { id }) => {
  const { acesso, doc, cid } = await abrirConvite(id, req.headers.get("x-convite"));
  return responder({
    nome: (await lerArquivo(acesso, "nome"))?.toString("utf8") ?? "documento",
    expiraEm: doc.expiraEm.getTime(),
    para: await nomeSugerido(acesso, cid),
  });
});
