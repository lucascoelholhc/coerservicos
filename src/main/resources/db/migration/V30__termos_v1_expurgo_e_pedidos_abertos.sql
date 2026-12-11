-- =============================================================================
-- COE Serviços · V30 — Termos v1 e decisões de 10/12
--
-- 1. Expurgo LGPD (política de privacidade, item 4): códigos de SMS e links de
--    e-mail apagados depois de 15 dias; IP dos registros de acesso (auditoria,
--    sessões e aceite dos termos) zerado depois de 6 meses (Marco Civil, art. 15).
--    Quem apaga é a função fn_expurgo_lgpd, do dono do schema (SECURITY DEFINER):
--    a aplicação (coe_app) só a executa, e continua sem DELETE nos códigos e sem
--    UPDATE na auditoria. Os prazos ficam na função (não vêm de quem chama), então
--    ninguém apaga antes do tempo.
-- 2. No máximo PEDIDOS_ABERTOS_MAXIMO pedidos esperando pagamento por cliente.
-- 3. O cliente declara ter 18 anos ou mais junto do aceite dos termos.
-- 4. Nova versão dos termos: o texto final 1.0, publicado em 11/12/2026.
-- =============================================================================

SET LOCAL lock_timeout = '5s';

-- -----------------------------------------------------------------------------
-- 1a. A auditoria continua só de inserção; a única mudança aceita é apagar o IP.
-- -----------------------------------------------------------------------------
CREATE FUNCTION fn_log_auditoria_so_expurgo_de_ip() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- a linha inteira menos o IP, comparada como JSON: coluna nova também fica imutável
  IF TG_OP = 'UPDATE'
     AND OLD.ip IS NOT NULL AND NEW.ip IS NULL
     AND (to_jsonb(NEW) - 'ip') IS NOT DISTINCT FROM (to_jsonb(OLD) - 'ip') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Tabela log_auditoria: só inserção (o expurgo só apaga o IP)'
    USING ERRCODE = 'insufficient_privilege';
END $$;

DROP TRIGGER trg_auditoria_somente_insercao ON log_auditoria;
CREATE TRIGGER trg_auditoria_somente_insercao
  BEFORE UPDATE OR DELETE ON log_auditoria
  FOR EACH ROW EXECUTE FUNCTION fn_log_auditoria_so_expurgo_de_ip();

-- -----------------------------------------------------------------------------
-- 1b. Sessões: o IP também pode virar nulo (nunca outro IP); o resto, como na V13.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_refresh_token_imutavel() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.id, NEW.usuario_id, NEW.familia_id, NEW.token_hash, NEW.aparelho,
      NEW.criado_em, NEW.expira_em, NEW.sessao_iniciada_em)
     IS DISTINCT FROM
     (OLD.id, OLD.usuario_id, OLD.familia_id, OLD.token_hash, OLD.aparelho,
      OLD.criado_em, OLD.expira_em, OLD.sessao_iniciada_em)
     -- o IP só some depois de 6 meses (expurgo, Marco Civil art. 15); nunca vira outro IP
     OR (NEW.ip IS DISTINCT FROM OLD.ip
         AND (NEW.ip IS NOT NULL OR OLD.criado_em >= now() - interval '6 months'))
     OR (OLD.usado_em IS NOT NULL AND NEW.usado_em IS DISTINCT FROM OLD.usado_em)
     OR (OLD.revogado_em IS NOT NULL
         AND (NEW.revogado_em, NEW.motivo_revogacao) IS DISTINCT FROM (OLD.revogado_em, OLD.motivo_revogacao))
     OR (OLD.substituido_por IS NOT NULL AND NEW.substituido_por IS DISTINCT FROM OLD.substituido_por) THEN
    RAISE EXCEPTION 'Tabela refresh_token: só uso, revogação e sucessor podem mudar, uma única vez (e o IP, apagado)'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $$;

-- -----------------------------------------------------------------------------
-- 1c. Índices do expurgo (sem eles, cada rodada leria as tabelas inteiras).
-- -----------------------------------------------------------------------------
CREATE INDEX ix_codigo_sms_criado           ON codigo_sms (criado_em);
CREATE INDEX ix_token_verificacao_criado    ON token_verificacao (criado_em);
CREATE INDEX ix_auditoria_ip_a_expurgar     ON log_auditoria (criado_em) WHERE ip IS NOT NULL;
CREATE INDEX ix_refresh_token_ip_a_expurgar ON refresh_token (criado_em) WHERE ip IS NOT NULL;
CREATE INDEX ix_aceite_termos_ip_a_expurgar ON aceite_termos (aceito_em) WHERE ip IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 1d. A função do expurgo: um lote por tabela a cada chamada (quem chama repete
--     até voltar zero). Idempotente: o que já foi apagado ou zerado não volta à conta.
-- -----------------------------------------------------------------------------
CREATE FUNCTION fn_expurgo_lgpd(p_lote integer)
RETURNS TABLE (codigos_apagados integer, links_apagados integer, ips_zerados integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  v_codigos_antes timestamptz := now() - interval '15 days';
  v_ips_antes     timestamptz := now() - interval '6 months';
  v_lote          integer     := least(greatest(coalesce(p_lote, 1000), 1), 10000);
  v_linhas        integer;
BEGIN
  DELETE FROM public.codigo_sms WHERE id IN (
    SELECT id FROM public.codigo_sms WHERE criado_em < v_codigos_antes ORDER BY criado_em LIMIT v_lote);
  GET DIAGNOSTICS codigos_apagados = ROW_COUNT;

  DELETE FROM public.token_verificacao WHERE id IN (
    SELECT id FROM public.token_verificacao WHERE criado_em < v_codigos_antes ORDER BY criado_em LIMIT v_lote);
  GET DIAGNOSTICS links_apagados = ROW_COUNT;

  UPDATE public.log_auditoria SET ip = NULL WHERE id IN (
    SELECT id FROM public.log_auditoria WHERE ip IS NOT NULL AND criado_em < v_ips_antes ORDER BY criado_em LIMIT v_lote);
  GET DIAGNOSTICS ips_zerados = ROW_COUNT;

  UPDATE public.refresh_token SET ip = NULL WHERE id IN (
    SELECT id FROM public.refresh_token WHERE ip IS NOT NULL AND criado_em < v_ips_antes ORDER BY criado_em LIMIT v_lote);
  GET DIAGNOSTICS v_linhas = ROW_COUNT;
  ips_zerados := ips_zerados + v_linhas;

  UPDATE public.aceite_termos SET ip = NULL WHERE id IN (
    SELECT id FROM public.aceite_termos WHERE ip IS NOT NULL AND aceito_em < v_ips_antes ORDER BY aceito_em LIMIT v_lote);
  GET DIAGNOSTICS v_linhas = ROW_COUNT;
  ips_zerados := ips_zerados + v_linhas;

  RETURN NEXT;
END $$;

REVOKE ALL ON FUNCTION fn_expurgo_lgpd(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_expurgo_lgpd(integer) TO coe_app;

-- -----------------------------------------------------------------------------
-- 2. Teto de pedidos esperando pagamento por cliente (decisão de 10/12).
-- -----------------------------------------------------------------------------
INSERT INTO configuracao (chave, valor, tipo, descricao, vigente_desde) VALUES
 ('PEDIDOS_ABERTOS_MAXIMO', '5', 'inteiro', 'Pedidos esperando pagamento que um cliente pode ter abertos ao mesmo tempo',
  '2026-01-01');

ALTER TABLE configuracao ADD CONSTRAINT ck_configuracao_pedidos_abertos CHECK (
  CASE
    WHEN chave <> 'PEDIDOS_ABERTOS_MAXIMO' THEN true
    WHEN valor ~ '^[0-9]{1,2}$' THEN valor::int BETWEEN 1 AND 50
    ELSE false
  END);

-- A contagem do teto, na trava da conta, pelo índice.
CREATE INDEX ix_contrato_cliente_aguardando ON contrato (cliente_id, pagamento_expira_em)
  WHERE status = 'aguardando_pagamento';

-- -----------------------------------------------------------------------------
-- 3. Declaração de 18 anos ou mais, registrada com o aceite (os antigos: false).
-- -----------------------------------------------------------------------------
ALTER TABLE aceite_termos ADD COLUMN declarou_maioridade boolean NOT NULL DEFAULT false;

-- -----------------------------------------------------------------------------
-- 4. Texto final dos termos e da política (docs/legal, versão 1.0).
-- -----------------------------------------------------------------------------
INSERT INTO configuracao (chave, valor, tipo, descricao, vigente_desde) VALUES
 ('VERSAO_TERMOS', '1.0-2026-12-11', 'texto', 'Versão vigente dos termos de uso e privacidade (texto final 1.0)',
  '2026-12-10');
