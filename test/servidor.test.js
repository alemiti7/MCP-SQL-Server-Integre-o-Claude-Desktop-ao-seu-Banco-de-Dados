// Teste de integração: precisa de um SQL Server com sql/banco_exemplo.sql carregado
// e da variável MSSQL_CONNECTION_STRING. Sem ela, os testes de banco são pulados.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const real = process.env.MSSQL_CONNECTION_STRING;
const semBanco = real ? false : "MSSQL_CONNECTION_STRING não definida";
const cliente = new Client({ name: "teste", version: "1.0.0" });

before(async () => {
  await cliente.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../server.js", import.meta.url))],
      env: {
        MSSQL_CONNECTION_STRING:
          real ?? "Server=localhost,1;Database=x;User Id=x;Password=x;Encrypt=false",
      },
    }),
  );
});
after(() => cliente.close());

async function chamar(name, args = {}) {
  const resposta = await cliente.callTool({ name, arguments: args });
  const texto = resposta.content[0].text;
  return { erro: Boolean(resposta.isError), texto, dados: resposta.isError ? null : JSON.parse(texto) };
}

test("expõe as três ferramentas", async () => {
  const { tools } = await cliente.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ["consultar", "descrever_tabela", "listar_tabelas"]);
});

test("recusa comando que não seja SELECT", async () => {
  const r = await chamar("consultar", { consulta: "DELETE FROM dbo.atas" });
  assert.ok(r.erro);
  assert.match(r.texto, /SELECT ou WITH/);
});

test("lista somente as views liberadas", { skip: semBanco }, async () => {
  const r = await chamar("listar_tabelas");
  assert.deepEqual(r.dados.linhas.map((l) => `${l.esquema}.${l.nome}`), ["ia.consumos", "ia.saldo_atas"]);
});

test("descreve as colunas", { skip: semBanco }, async () => {
  const r = await chamar("descrever_tabela", { esquema: "ia", nome: "saldo_atas" });
  assert.ok(r.dados.linhas.some((l) => l.coluna === "saldo"));
});

test("consulta o saldo", { skip: semBanco }, async () => {
  const r = await chamar("consultar", { consulta: "SELECT saldo FROM ia.saldo_atas WHERE item = 'Papel A4 (resma)'" });
  assert.deepEqual(r.dados.linhas, [{ saldo: 150 }]);
});

test("respeita o limite de linhas e continua funcionando", { skip: semBanco }, async () => {
  const muitas = "SELECT a.name FROM sys.all_objects a CROSS JOIN sys.all_objects b";
  const r = await chamar("consultar", { consulta: muitas, limite: 5 });
  assert.equal(r.dados.linhas.length, 5);
  assert.equal(r.dados.truncado, true);
  const depois = await chamar("consultar", { consulta: "SELECT 1 AS um" });
  assert.deepEqual(depois.dados, { linhas: [{ um: 1 }], truncado: false });
});

test("o banco nega acesso à tabela original", { skip: semBanco }, async () => {
  const r = await chamar("consultar", { consulta: "SELECT * FROM dbo.atas" });
  assert.ok(r.erro);
  assert.match(r.texto, /permission/i);
});

test("o banco nega escrita mesmo depois de um SELECT", { skip: semBanco }, async () => {
  const r = await chamar("consultar", { consulta: "SELECT 1; DELETE FROM dbo.consumos" });
  assert.ok(r.erro);
  assert.match(r.texto, /permission/i);
});
