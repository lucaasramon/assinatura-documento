# Assinar Documentos

Assinatura eletrônica de documentos: enviar, desenhar a assinatura, pagar R$ 1,90 no Pix, posicionar e baixar o PDF. Sem cadastro.
Nome, preço e limites ficam em `src/lib/site.ts`.

```bash
npm install
cp .env.example .env.local   # preencha ARQUIVOS_SEGREDO; sem token do Mercado Pago aparece "Simular pagamento"
npm run dev                  # http://localhost:3000
npm test                     # inspeção de arquivos (maliciosos, girados, danificados)
```

A CI (`.github/workflows/ci.yml`) roda tipos, lint, testes e build a cada push na `main` e em pull requests, sem segredos reais.

Next.js 16, React 19, Drizzle + libSQL (SQLite local, Turso em produção), pdf-lib, sharp, pdf.js.

## Segurança dos arquivos

1. O servidor só aceita PDF, JPG, PNG e WebP, e decide pelo conteúdo. Word e texto viram PDF no navegador, em um iframe sem scripts.
2. PDFs com JavaScript, Launch, anexos, mídia, senha, camadas ocultas ou bomba de descompressão são recusados (`src/lib/servidor/inspecao.ts`).
3. O que passa é reconstruído: PDF novo só com as páginas; imagem decodificada e regravada. O original é apagado.
4. Cada documento tem chave AES-256-GCM própria, derivada de `ARQUIVOS_SEGREDO` + código que só existe no cookie (`cofre.ts`).
   Trocar `ARQUIVOS_SEGREDO` torna ilegíveis os documentos em andamento.
5. Prazo de 24 h, limites por IP no banco, verificação de origem, CSP sem domínios externos nas telas do documento.

Não há antivírus por assinaturas: a proteção é recusar conteúdo ativo e reconstruir o arquivo.

## Assinar em outro aparelho

Na etapa da assinatura, "Gerar QR code e link" cria `/convite/<id>#<código>`. Cada pessoa recebe um link próprio, de uso
único: lê o documento, digita o nome e assina. Também dá para várias pessoas assinarem no mesmo aparelho. O total por documento é
`LIMITES.assinantes`. Pagar, posicionar e baixar continuam só com quem enviou. O código fica depois do `#` (não chega aos registros do servidor)
e é diferente do código do cookie (`src/lib/servidor/convite.ts`).

O PDF final pode ter a página "Registro de assinaturas" (opcional, marcada por padrão): nome, data e hora de Brasília, se a pessoa
assinou por link ou no navegador de quem enviou, e o SHA-256 do documento reconstruído, antes das assinaturas (não é o do arquivo original). O nome é informado por quem assina; a
identidade não é verificada. Nomes e assinaturas ficam cifrados e são apagados com o documento.

Em desenvolvimento, o QR code usa o IP do computador na rede local: o celular precisa estar no mesmo Wi-Fi e o firewall do Windows
precisa permitir o Node.js.

## Pagamento

Mesma conta da Central de Sistemas; os pedidos daqui começam com `A-`. O status vem sempre da API do Mercado Pago, com
conferência de código e valor. O navegador consulta a cada poucos segundos e o webhook (`/api/webhooks/mercadopago`) faz o mesmo.

## Avisos no Slack

Mesmo formato da Central (`src/lib/servidor/avisos.ts`): pagamento confirmado, erros do servidor e do navegador e falhas do
Mercado Pago. Sem dados pessoais, e o mesmo erro só se repete após 10 minutos. Precisa de `SLACK_WEBHOOK_URL`; só envia na
Vercel. Para testar no computador, use `AVISOS_LOCAL=1`.

## Estatísticas (Microsoft Clarity)

Com `NEXT_PUBLIC_CLARITY_ID`, o Clarity registra cliques e grava a tela nas páginas públicas listadas em `src/lib/clarity.ts`, só em
produção. Ele nunca pode rodar em `/assinar` nem `/convite`:

- entrar e sair dessas telas é sempre navegação completa (`window.location` ou `Sair.tsx`), nunca `router.push` ou `Link`;
- a CSP só libera o Clarity nas páginas da lista;
- ao escolher um arquivo, a gravação é encerrada antes de o documento ser lido (`pararClarity`).

O consentimento é enviado como negado, sem cookies. No painel do Clarity, mantenha o mascaramento em "Rígido" (Strict).

## Publicar (Vercel + Turso)

1. Crie um banco Turso **separado** do da Central.
2. Configure `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `ARQUIVOS_SEGREDO`, `NEXT_PUBLIC_SITE_URL` (domínio real, com https),
   `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`, `CRON_SECRET`, `SLACK_WEBHOOK_URL`, `NEXT_PUBLIC_CONTATO_EMAIL` e, se quiser,
   `NEXT_PUBLIC_CLARITY_ID` (só no ambiente Production; mudou, publique de novo).
3. O build aplica as migrações. O cron de `vercel.json` apaga os vencidos todo dia (além da limpeza a cada envio).
4. Cadastre o site e o `/sitemap.xml` no Google Search Console.
