-- Banco de demonstração com dados FICTÍCIOS.
-- Execute como administrador (SSMS ou sqlcmd). Troque a senha antes de usar.
CREATE DATABASE mcp_demo;
GO
USE mcp_demo;
GO

CREATE TABLE dbo.atas (
    id           INT PRIMARY KEY,
    numero       NVARCHAR(20)  NOT NULL,
    fornecedor   NVARCHAR(100) NOT NULL,
    fim_vigencia DATE          NOT NULL
);

CREATE TABLE dbo.ata_itens (
    id             INT PRIMARY KEY,
    ata_id         INT           NOT NULL REFERENCES dbo.atas(id),
    descricao      NVARCHAR(100) NOT NULL,
    quantidade     INT           NOT NULL,
    preco_unitario DECIMAL(12,2) NOT NULL
);

CREATE TABLE dbo.consumos (
    id          INT PRIMARY KEY,
    ata_item_id INT  NOT NULL REFERENCES dbo.ata_itens(id),
    data        DATE NOT NULL,
    quantidade  INT  NOT NULL
);
GO

-- Datas relativas a hoje, para as perguntas de exemplo funcionarem em qualquer época
DECLARE @hoje DATE = CAST(GETDATE() AS DATE);

INSERT INTO dbo.atas VALUES
    (1, N'001/EXEMPLO', N'Fornecedor Alfa',  DATEADD(DAY, 45,  @hoje)),
    (2, N'002/EXEMPLO', N'Fornecedor Beta',  DATEADD(DAY, 200, @hoje)),
    (3, N'003/EXEMPLO', N'Fornecedor Gama',  DATEADD(DAY, 20,  @hoje));

INSERT INTO dbo.ata_itens VALUES
    (1, 1, N'Papel A4 (resma)', 1000,  24.90),
    (2, 1, N'Caneta azul',      5000,   1.10),
    (3, 2, N'Toner',             100, 189.00),
    (4, 3, N'Grampeador',        200,  32.00);

INSERT INTO dbo.consumos VALUES
    (1, 1, DATEADD(DAY, -90, @hoje), 500),
    (2, 1, DATEADD(DAY, -30, @hoje), 350),
    (3, 2, DATEADD(DAY, -60, @hoje), 1200),
    (4, 3, DATEADD(DAY, -10, @hoje), 15),
    (5, 4, DATEADD(DAY, -45, @hoje), 180);
GO

-- O usuário de leitura só enxerga o que está no schema "ia"
CREATE SCHEMA ia;
GO

CREATE VIEW ia.saldo_atas AS
SELECT a.numero AS ata,
       a.fornecedor,
       a.fim_vigencia,
       i.descricao AS item,
       i.preco_unitario,
       i.quantidade AS registrado,
       ISNULL(SUM(c.quantidade), 0) AS consumido,
       i.quantidade - ISNULL(SUM(c.quantidade), 0) AS saldo
FROM dbo.atas a
JOIN dbo.ata_itens i ON i.ata_id = a.id
LEFT JOIN dbo.consumos c ON c.ata_item_id = i.id
GROUP BY a.numero, a.fornecedor, a.fim_vigencia, i.descricao, i.preco_unitario, i.quantidade;
GO

CREATE VIEW ia.consumos AS
SELECT a.numero AS ata, i.descricao AS item, c.data, c.quantidade
FROM dbo.consumos c
JOIN dbo.ata_itens i ON i.id = c.ata_item_id
JOIN dbo.atas a ON a.id = i.ata_id;
GO

CREATE LOGIN claude_leitura WITH PASSWORD = 'Troque_Esta_Senha_123!';
CREATE USER claude_leitura FOR LOGIN claude_leitura;
GRANT SELECT ON SCHEMA::ia TO claude_leitura;
GO
