-- =============================================================================
-- COE Serviços · V31 — Especialidades do profissional (decisão de 10/12)
--
-- 1. Serviços novos no catálogo (os atuais ficam como estão).
-- 2. O profissional escolhe até 3 especialidades entre os serviços que marcou,
--    cada uma com anos de experiência e uma frase curta (até 120 caracteres; a
--    censura de contato é da aplicação). É informação do próprio profissional,
--    nunca selo verificado. As fotos do portfólio já se ligam a um serviço
--    (foto_portfolio.servico_id): as fotos da especialidade são as do serviço dela.
-- =============================================================================

SET LOCAL lock_timeout = '5s';

INSERT INTO servico (profissao_id, nome, ordem)
SELECT pr.id, s.nome, s.ordem
FROM (VALUES
  ('pedreiro','Fundação e baldrame',9),('pedreiro','Acabamento',10),('pedreiro','Reforma de banheiro',11),
  ('pedreiro','Reforma de cozinha',12),
  ('pintor','Pintura de fachada',7),('pintor','Impermeabilização',8),('pintor','Verniz e madeira',9),
  ('eletricista','Instalação de ar-condicionado',7),('eletricista','Iluminação de jardim',8),
  ('eletricista','Reforma elétrica completa',9),
  ('diarista','Limpeza de cozinha',7),('diarista','Limpeza de banheiros',8),
  ('jardineiro','Paisagismo',7),('jardineiro','Horta',8)
) AS s(prof, nome, ordem)
JOIN profissao pr ON pr.codigo = s.prof
ON CONFLICT (profissao_id, nome) DO NOTHING;

-- A especialidade só existe sobre um serviço marcado pelo profissional: a FK
-- composta aponta para profissional_servico. Adiada (conferida no COMMIT) para o
-- JPA tirar o serviço e a especialidade na mesma transação, em qualquer ordem.
CREATE TABLE profissional_especialidade (
  profissional_id uuid        NOT NULL REFERENCES profissional(id),
  ordem           integer     NOT NULL CHECK (ordem BETWEEN 0 AND 2),
  servico_id      uuid        NOT NULL,
  anos            smallint    NOT NULL CHECK (anos BETWEEN 0 AND 60),
  frase           text        CHECK (frase IS NULL OR char_length(frase) BETWEEN 1 AND 120),
  PRIMARY KEY (profissional_id, ordem),
  CONSTRAINT uq_especialidade_servico UNIQUE (profissional_id, servico_id) DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT fk_especialidade_servico_marcado FOREIGN KEY (profissional_id, servico_id)
    REFERENCES profissional_servico (profissional_id, servico_id) DEFERRABLE INITIALLY DEFERRED
);
-- A FK composta usa o índice do UNIQUE e a busca lê pela PK (profissional_id, ordem); o servico_id sozinho
-- ganha o seu para mexer no catálogo sem varrer a tabela.
CREATE INDEX ix_especialidade_servico ON profissional_especialidade (servico_id);
