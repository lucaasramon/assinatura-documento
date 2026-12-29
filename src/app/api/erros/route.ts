import { userAgent } from "next/server";
import { z } from "zod";
import { avisarErro } from "@/lib/servidor/avisos";
import { ErroPublico, lerJson, limitar, limitarGeral, rota } from "@/lib/servidor/http";

const Entrada = z.object({
  mensagem: z.string().trim().min(1).max(500),
  /** Arquivo:linha:coluna ou o começo da pilha. */
  origem: z.string().max(500).optional(),
  caminho: z.string().max(300),
  tipo: z.enum(["janela", "promessa", "tela"]),
});
const ROTULO = { janela: "Erro no navegador", promessa: "Erro assíncrono no navegador", tela: "Tela quebrou no navegador" };
const vazio = () => new Response(null, { status: 204 });

/** Recebe os erros do navegador (src/lib/cliente/erros.ts) e repassa ao Slack. */
export const POST = rota(async (req) => {
  const ua = userAgent(req);
  if (ua.isBot) return vazio();
  let r;
  try {
    await limitar(req, "erros", 20);
    r = Entrada.safeParse(await lerJson(req, 8 * 1024));
    if (r.success) await limitarGeral("erros", 1000);
  } catch (e) {
    if (e instanceof ErroPublico && e.status === 429) return vazio(); // um navegador em loop não enche o Slack
    throw e;
  }
  if (!r.success) throw new ErroPublico("Dados inválidos.");
  const { mensagem, origem, caminho, tipo } = r.data;
  const aparelho = [ua.browser.name, ua.browser.version?.split(".")[0], ua.os.name, ua.device.type ?? "desktop"].filter(Boolean).join(" ");
  await avisarErro({ titulo: ROTULO[tipo], erro: origem ? `${mensagem}\n${origem}` : mensagem, onde: `${caminho} · ${aparelho}` });
  return vazio();
});
