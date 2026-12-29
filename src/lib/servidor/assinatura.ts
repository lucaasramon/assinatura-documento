import "server-only";
import { LIMITES } from "@/lib/site";
import { ErroPublico, lerBytes } from "./http";
import { limparAssinatura } from "./inspecao";

/** Tira caracteres invisíveis e de direção, junta espaços e confere o tamanho. */
export function limparNomePessoa(nome: string) {
  const limpo = nome.normalize("NFC").replace(/\s/g, " ").replace(/\p{C}/gu, "").replace(/ +/g, " ").trim();
  const tamanho = [...limpo].length;
  if (tamanho < 2 || tamanho > LIMITES.nomeAssinante) throw new ErroPublico("Digite o nome completo de quem assina.");
  return limpo;
}

function lerNome(req: Request) {
  let nome = "";
  try {
    nome = decodeURIComponent(req.headers.get("x-nome") ?? "");
  } catch { /* codificação inválida: cai na mensagem de nome */ }
  return limparNomePessoa(nome);
}

/** Lê do pedido o nome de quem assina e a imagem da assinatura, já conferida e regravada. */
export async function lerAssinatura(req: Request) {
  const nome = lerNome(req);
  const png = await limparAssinatura(await lerBytes(req, LIMITES.assinaturaBytes));
  if (png.length > LIMITES.parteBytes) throw new ErroPublico("Assinatura grande demais.", 413);
  return { nome, png };
}
