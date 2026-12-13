# 🔌 Conector MCP para SQL Server (demonstração)

[![teste](https://github.com/alemiti7/MCP-SQL-Server-Integre-o-Claude-Desktop-ao-seu-Banco-de-Dados/actions/workflows/teste.yml/badge.svg)](https://github.com/alemiti7/MCP-SQL-Server-Integre-o-Claude-Desktop-ao-seu-Banco-de-Dados/actions/workflows/teste.yml)

Exemplo de como ligar o **Claude Desktop** a um **Microsoft SQL Server** pelo
**Model Context Protocol (MCP)**, com acesso **somente leitura**.

```
Claude Desktop  ──(MCP/stdio)──▶  server.js  ──(TCP 1433)──▶  SQL Server
```

> Projeto didático, para usar com dados fictícios. O resultado das consultas é enviado ao Claude.

## Ferramentas

| Ferramenta | O que faz |
|---|---|
| `listar_tabelas` | Lista tabelas e views que o usuário pode consultar |
| `descrever_tabela` | Mostra as colunas de uma tabela ou view |
| `consultar` | Executa um `SELECT`, com limite de 100 linhas (máximo de 1.000) e tempo limite de 15 s |

## Pré-requisitos

- Node.js 22 ou superior
- SQL Server (Express, Developer ou contêiner Docker) com:
  - protocolo **TCP/IP** habilitado (no Express ele costuma vir desligado);
  - autenticação **mista** (SQL Server e Windows)
- [Claude Desktop](https://claude.ai/download)

## Instalação

```bash
git clone https://github.com/alemiti7/MCP-SQL-Server-Integre-o-Claude-Desktop-ao-seu-Banco-de-Dados.git mcp-sql
cd mcp-sql
npm ci
```

## Banco de exemplo

Troque a senha em [`sql/banco_exemplo.sql`](sql/banco_exemplo.sql) e execute o script como
administrador, no SSMS ou com `sqlcmd`. Ele cria:

- o banco `mcp_demo`, com atas, itens e consumos fictícios;
- as views `ia.saldo_atas` e `ia.consumos`;
- o login `claude_leitura`, que só tem `SELECT` no schema `ia`.

## Configuração do Claude Desktop

Abra o arquivo `claude_desktop_config.json`:

| Sistema | Caminho |
|---|---|
| Windows | `%APPDATA%\Claude\claude_desktop_config.json` |
| macOS | `~/Library/Application Support/Claude/claude_desktop_config.json` |

```json
{
  "mcpServers": {
    "sql-server-demo": {
      "command": "node",
      "args": ["C:/caminho/para/mcp-sql/server.js"],
      "env": {
        "MSSQL_CONNECTION_STRING": "Server=localhost,1433;Database=mcp_demo;User Id=claude_leitura;Password=SUA_SENHA;Encrypt=true;TrustServerCertificate=true"
      }
    }
  }
}
```

Feche o Claude Desktop por completo e abra novamente.

`TrustServerCertificate=true` serve para o certificado local de testes. Não use em produção.

## Perguntas para testar

- "Quais tabelas você consegue ver?"
- "Quais atas vencem nos próximos 60 dias e qual o saldo de cada item?"
- "Quais itens já consumiram mais de 80% da quantidade registrada?"
- "Qual o valor do saldo por fornecedor?"

## Segurança

- A proteção principal é a **permissão no banco**: use um login próprio, só com `SELECT` no que for necessário. Nunca use `sa` ou `db_owner`.
- O servidor recusa comandos que não começam com `SELECT` ou `WITH`, mas isso é só um filtro extra, que não substitui a permissão.
- Textos gravados no banco podem conter instruções maliciosas. Revise o que o Claude pretende executar.
- Não envie ao GitHub o `claude_desktop_config.json` nem arquivos com senha.

## Testes

```bash
npm test
```

Sem a variável `MSSQL_CONNECTION_STRING`, os testes que dependem do banco são pulados.
O GitHub Actions executa todos contra um SQL Server 2022 temporário.

## Para uso real

Avalie o [SQL MCP Server da Microsoft](https://learn.microsoft.com/en-us/sql/mcp/), parte do Data API builder.

## Licença

[MIT](LICENSE)

## Contato

**Alexandre Mitsuru Nikaitow**: [alemiti@gmail.com](mailto:alemiti@gmail.com)
