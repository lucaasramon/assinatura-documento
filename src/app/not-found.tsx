import Link from "next/link";
import { Publica } from "@/components/Site";

export default function NaoEncontrada() {
  return <Publica><div className="largura artigo"><h1>Página não encontrada</h1><p>O endereço pode ter mudado ou sido digitado errado.</p><p><Link className="botao" href="/">Ir para o início</Link></p></div></Publica>;
}
