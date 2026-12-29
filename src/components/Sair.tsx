import type { ComponentProps } from "react";

/**
 * Link das telas do documento para as páginas públicas. É um <a> comum, e não o Link do Next: a navegação completa garante
 * que os scripts das páginas públicas (Clarity) e os dados do documento nunca convivam na mesma página.
 */
export const Sair = ({ children, ...p }: ComponentProps<"a">) => <a {...p}>{children}</a>;
