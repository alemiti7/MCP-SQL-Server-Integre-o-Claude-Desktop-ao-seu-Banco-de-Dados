#!/usr/bin/env node
// Servidor MCP de demonstração: acesso somente leitura a um SQL Server.
//
// A proteção de verdade é a permissão do usuário no banco (ver sql/banco_exemplo.sql).
// As verificações feitas aqui são apenas uma camada extra.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import sql from "mssql";
import { z } from "zod";

const LIMITE_PADRAO = 100;
const LIMITE_MAXIMO = 1000;
const TEMPO_LIMITE_MS = 15000;

const textoConexao = process.env.MSSQL_CONNECTION_STRING;
if (!textoConexao) {
  console.error("Defina a variável de ambiente MSSQL_CONNECTION_STRING.");
  process.exit(1);
}

let conexao;
function conectar() {
  if (!conexao) {
    const config = sql.ConnectionPool.parseConnectionString(textoConexao);
    config.requestTimeout = TEMPO_LIMITE_MS;
    conexao = new sql.ConnectionPool(config).connect().catch((erro) => {
      conexao = undefined; // permite tentar de novo na próxima chamada
      throw erro;
    });
  }
  return conexao;
}

// Executa a consulta e interrompe a leitura ao atingir o limite de linhas.
async function executar(comando, limite, parametros = {}) {
  const pool = await conectar();
  const requisicao = pool.request();
  for (const [nome, valor] of Object.entries(parametros)) {
    requisicao.input(nome, sql.NVarChar(128), valor);
  }
  requisicao.stream = true;

  return new Promise((resolve, reject) => {
    const linhas = [];
    let truncado = false;
    let falha;

    requisicao.on("row", (linha) => {
      if (linhas.length < limite) {
        linhas.push(linha);
      } else if (!truncado) {
        truncado = true;
        requisicao.cancel();
      }
    });
    requisicao.on("error", (erro) => {
      if (!(truncado && erro.code === "ECANCEL")) falha = erro;
    });
    requisicao.on("done", () => (falha ? reject(falha) : resolve({ linhas, truncado })));
    requisicao.query(comando);
  });
}

function responder(dados) {
  return { content: [{ type: "text", text: JSON.stringify(dados, null, 2) }] };
}

// Devolve o erro ao Claude, para que ele possa corrigir a consulta.
function protegido(funcao) {
  return async (argumentos) => {
    try {
      return responder(await funcao(argumentos));
    } catch (erro) {
      return { isError: true, content: [{ type: "text", text: `Erro: ${erro.message}` }] };
    }
  };
}

const servidor = new McpServer({ name: "mcp-sql-server-demo", version: "1.0.0" });
const somenteLeitura = { readOnlyHint: true };

servidor.registerTool(
  "listar_tabelas",
  {
    description: "Lista as tabelas e views que o usuário do banco pode consultar.",
    annotations: somenteLeitura,
  },
  protegido(async () =>
    executar(
      `SELECT TABLE_SCHEMA AS esquema, TABLE_NAME AS nome, TABLE_TYPE AS tipo
       FROM INFORMATION_SCHEMA.TABLES
       ORDER BY TABLE_SCHEMA, TABLE_NAME`,
      LIMITE_MAXIMO,
    ),
  ),
);

servidor.registerTool(
  "descrever_tabela",
  {
    description: "Mostra as colunas de uma tabela ou view.",
    inputSchema: {
      esquema: z.string().max(128).describe("Nome do schema, por exemplo: ia"),
      nome: z.string().max(128).describe("Nome da tabela ou view"),
    },
    annotations: somenteLeitura,
  },
  protegido(async ({ esquema, nome }) =>
    executar(
      `SELECT COLUMN_NAME AS coluna, DATA_TYPE AS tipo, IS_NULLABLE AS aceita_nulo
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = @esquema AND TABLE_NAME = @nome
       ORDER BY ORDINAL_POSITION`,
      LIMITE_MAXIMO,
      { esquema, nome },
    ),
  ),
);

servidor.registerTool(
  "consultar",
  {
    description:
      "Executa uma consulta de leitura (SELECT ou WITH) em T-SQL e devolve as linhas. " +
      "Use listar_tabelas e descrever_tabela antes, para conhecer o banco.",
    inputSchema: {
      consulta: z.string().min(1).max(10000).describe("Comando SELECT em T-SQL"),
      limite: z.number().int().min(1).max(LIMITE_MAXIMO).default(LIMITE_PADRAO),
    },
    annotations: somenteLeitura,
  },
  protegido(async ({ consulta, limite }) => {
    if (!/^\s*(select|with)\b/i.test(consulta)) {
      throw new Error("Somente consultas iniciadas por SELECT ou WITH são aceitas.");
    }
    return executar(consulta, limite);
  }),
);

await servidor.connect(new StdioServerTransport());
