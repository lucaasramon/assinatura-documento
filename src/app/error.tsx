"use client";
import { TelaErro } from "@/components/Erros";

export default function Erro(props: { error: unknown; retry: () => void }) {
  return <TelaErro {...props} />;
}
