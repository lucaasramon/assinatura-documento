import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, beforeEach, test } from "node:test";
import { avisarErro, avisarPagamento } from "../src/lib/servidor/avisos";

let recebidos: string[] = [];
const slack = createServer((req, res) => {
  let corpo = "";
  req.on("data", (d) => (corpo += d)).on("end", () => { recebidos.push(corpo); res.end("ok"); });
});
before(async () => {
  await new Promise<void>((ok) => slack.listen(0, "127.0.0.1", ok));
  process.env.SLACK_WEBHOOK_URL = `http://127.0.0.1:${(slack.address() as { port: number }).port}`;
});
beforeEach(() => { recebidos = []; process.env.VERCEL_ENV = "production"; });
after(() => slack.close());

test("avisa o pagamento confirmado", async () => {
  await avisarPagamento({ codigo: "A-TESTE", valorCentavos: 190, provedor: "pix" });
  assert.equal(recebidos.length, 1);
  assert.match(recebidos[0], /Pagamento confirmado · R\$\s1,90/);
  assert.match(recebidos[0], /A-TESTE/);
});

test("não vaza e-mail, código do documento nem parâmetros de consulta", async () => {
  await avisarErro({ titulo: "Falha A", erro: new Error("payer ana@exemplo.com <b>"), onde: "GET /api/documentos/abcdefghijklmnopqrstuv/arquivo" });
  await avisarErro({ titulo: "Falha B", erro: new Error("Failed query: insert params: segredo", { cause: new Error("SQLITE_BUSY") }) });
  const tudo = recebidos.join();
  assert.doesNotMatch(tudo, /ana@|abcdefghijklmnop|segredo|<b>/);
  assert.match(tudo, /SQLITE_BUSY/);
});

test("erro repetido vira um aviso só", async () => {
  for (let i = 0; i < 5; i++) await avisarErro({ titulo: "Repetido", erro: "igual" });
  assert.equal(recebidos.length, 1);
});

test("fora da Vercel não envia, e Slack fora do ar não lança", async () => {
  delete process.env.VERCEL_ENV;
  await avisarPagamento({ codigo: "A-LOCAL", valorCentavos: 190, provedor: "teste" });
  assert.equal(recebidos.length, 0);
  process.env.VERCEL_ENV = "production";
  const url = process.env.SLACK_WEBHOOK_URL;
  process.env.SLACK_WEBHOOK_URL = "http://127.0.0.1:1";
  await avisarPagamento({ codigo: "A-FORA", valorCentavos: 190, provedor: "pix" });
  process.env.SLACK_WEBHOOK_URL = url;
});
