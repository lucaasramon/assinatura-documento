import { and, eq } from "drizzle-orm";
import { db, documentos } from "@/db";
import { apagarArquivo, guardarArquivo, lerArquivo } from "@/lib/servidor/cofre";
import { abrirDocumento, apagarDocumento } from "@/lib/servidor/documentos";
import { ErroPublico, responder, rota } from "@/lib/servidor/http";
import { inspecionar } from "@/lib/servidor/inspecao";

export const maxDuration = 60;

/** Inspeciona o arquivo recebido, guarda a versão reconstruída e apaga o original. Se for recusado, apaga tudo. */
export const POST = rota<{ id: string }>(async (_, { id }) => {
  const { doc, acesso } = await abrirDocumento(id);
  const vez = await db.update(documentos).set({ status: "processando" })
    .where(and(eq(documentos.id, id), eq(documentos.status, "enviando"))).returning({ id: documentos.id });
  if (!vez.length) throw new ErroPublico("Este envio já foi concluído.", 409);
  try {
    const recebido = await lerArquivo(acesso, "recebido");
    if (recebido?.length !== doc.tamanho) throw new ErroPublico("O envio ficou incompleto. Tente de novo.");
    const { pdf, paginas, avisos } = await inspecionar(recebido, doc.tipo);
    await guardarArquivo(acesso, "base", pdf);
    await apagarArquivo(id, "recebido");
    // Se o documento foi apagado durante a inspeção, continua apagado.
    const pronto = await db.update(documentos).set({ status: "pronto", paginas, avisos })
      .where(and(eq(documentos.id, id), eq(documentos.status, "processando"))).returning({ id: documentos.id });
    if (!pronto.length) throw new ErroPublico("Este documento foi apagado.", 404);
    return responder({ ok: true });
  } catch (e) {
    await apagarDocumento(id);
    throw e;
  }
});
