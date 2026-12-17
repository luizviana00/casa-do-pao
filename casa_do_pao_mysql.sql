CREATE DATABASE IF NOT EXISTS casa_do_pao
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE casa_do_pao;

CREATE TABLE IF NOT EXISTS produtos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nome VARCHAR(60) NOT NULL,
  unidade ENUM('un', 'kg') NOT NULL,
  preco DECIMAL(10, 2) NOT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT uq_produtos_nome UNIQUE (nome),
  CONSTRAINT chk_produtos_preco CHECK (preco > 0)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS movimentacoes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  produto_id BIGINT UNSIGNED NOT NULL,
  operacao ENUM('producao', 'venda', 'perda') NOT NULL,
  quantidade DECIMAL(10, 3) NOT NULL,
  preco_unitario DECIMAL(10, 2) NULL,
  valor_total DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  motivo VARCHAR(80) NULL,
  registrado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_movimentacoes_produto_operacao (produto_id, operacao),
  CONSTRAINT fk_movimentacoes_produtos
    FOREIGN KEY (produto_id) REFERENCES produtos (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_movimentacoes_quantidade CHECK (quantidade > 0),
  CONSTRAINT chk_movimentacoes_preco CHECK (
    preco_unitario IS NULL OR preco_unitario > 0
  ),
  CONSTRAINT chk_movimentacoes_valores CHECK (
    (operacao = 'venda' AND preco_unitario IS NOT NULL AND valor_total >= 0)
    OR
    (operacao IN ('producao', 'perda')
      AND preco_unitario IS NULL
      AND valor_total = 0)
  ),
  CONSTRAINT chk_movimentacoes_motivo CHECK (
    (operacao = 'perda' AND motivo IS NOT NULL AND CHAR_LENGTH(TRIM(motivo)) > 0)
    OR
    (operacao IN ('producao', 'venda') AND motivo IS NULL)
  )
) ENGINE = InnoDB;

CREATE OR REPLACE VIEW vw_estoque AS
SELECT
  p.id AS produto_id,
  p.nome,
  p.unidade,
  p.preco,
  COALESCE(SUM(CASE WHEN m.operacao = 'producao' THEN m.quantidade ELSE 0 END), 0) AS producao,
  COALESCE(SUM(CASE WHEN m.operacao = 'venda' THEN m.quantidade ELSE 0 END), 0) AS vendas,
  COALESCE(SUM(CASE WHEN m.operacao = 'perda' THEN m.quantidade ELSE 0 END), 0) AS perdas,
  COALESCE(SUM(CASE WHEN m.operacao = 'producao' THEN m.quantidade ELSE 0 END), 0)
    - COALESCE(SUM(CASE WHEN m.operacao = 'venda' THEN m.quantidade ELSE 0 END), 0)
    - COALESCE(SUM(CASE WHEN m.operacao = 'perda' THEN m.quantidade ELSE 0 END), 0) AS saldo
FROM produtos AS p
LEFT JOIN movimentacoes AS m ON m.produto_id = p.id
GROUP BY p.id, p.nome, p.unidade, p.preco;

CREATE OR REPLACE VIEW vw_total_vendido AS
SELECT COALESCE(SUM(valor_total), 0.00) AS total_vendido
FROM movimentacoes
WHERE operacao = 'venda';
