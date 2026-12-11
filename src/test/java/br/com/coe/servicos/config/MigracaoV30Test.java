package br.com.coe.servicos.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.postgresql.util.PSQLException;

/**
 * V30 (termos v1 e decisões de 10/12): expurgo LGPD por uma função do dono do schema (códigos e links depois de 15
 * dias; IP dos registros de acesso depois de 6 meses, Marco Civil art. 15), teto de pedidos esperando pagamento na
 * configuração, declaração de 18 anos junto do aceite e a nova versão dos termos.
 */
class MigracaoV30Test extends BancoIntegracaoTest {

    private static final SecureRandom ALEATORIO = new SecureRandom();

    private static OffsetDateTime haDias(int dias) {
        return OffsetDateTime.now(ZoneOffset.UTC).minusDays(dias);
    }

    private static byte[] bytes32() {
        byte[] bytes = new byte[32];
        ALEATORIO.nextBytes(bytes);
        return bytes;
    }

    private UUID codigo(UUID usuario, OffsetDateTime criadoEm) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO codigo_sms (id, usuario_id, celular, finalidade, codigo_hmac, tentativas, expira_em,
                                        invalidado_em, ip, criado_em)
                VALUES (?, ?, '47900000099', 'verificar_celular', ?, 0, ?, ?, '203.0.113.9', ?)
                """, id, usuario, bytes32(), criadoEm.plusMinutes(10), criadoEm.plusMinutes(1), criadoEm);
        return id;
    }

    private UUID token(UUID usuario, OffsetDateTime criadoEm) {
        UUID id = UUID.randomUUID();
        jdbc.update(
                """
                INSERT INTO token_verificacao (id, usuario_id, canal, destino, finalidade, token_hash, criado_em,
                                               expira_em, invalidado_em)
                VALUES (?, ?, 'email', ?, 'confirmar_email', ?, ?, ?, ?)
                """,
                id,
                usuario,
                "expurgo-" + id + "@teste.coe.local",
                bytes32(),
                criadoEm,
                criadoEm.plusHours(24),
                criadoEm.plusMinutes(1));
        return id;
    }

    private long auditoria(OffsetDateTime criadoEm) {
        return jdbc.queryForObject("""
                INSERT INTO log_auditoria (ator_papel, acao, entidade, depois, ip, criado_em)
                VALUES ('SISTEMA', 'teste.expurgo', 'teste', '{"ok":true}', '203.0.113.7', ?) RETURNING id
                """, Long.class, criadoEm);
    }

    private UUID sessao(UUID usuario, OffsetDateTime criadoEm) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO refresh_token (id, usuario_id, familia_id, token_hash, ip, criado_em, expira_em,
                                           sessao_iniciada_em)
                VALUES (?, ?, ?, ?, '203.0.113.8', ?, ?, ?)
                """, id, usuario, UUID.randomUUID(), bytes32(), criadoEm, criadoEm.plusDays(30), criadoEm);
        return id;
    }

    private UUID aceite(UUID usuario, String versao, OffsetDateTime em) {
        return jdbc.queryForObject(
                "INSERT INTO aceite_termos (usuario_id, versao_termos, aceito_em, ip) VALUES (?, ?, ?, '203.0.113.6')"
                        + " RETURNING id",
                UUID.class,
                usuario,
                versao,
                em);
    }

    private Map<String, Object> expurgar() {
        return jdbc.queryForMap("SELECT * FROM fn_expurgo_lgpd(1000)");
    }

    @Test
    @DisplayName("códigos SMS e links com mais de 15 dias são apagados; os mais novos ficam")
    void apagaCodigosELinksVelhos() {
        UUID usuario = fixtures.usuario();
        UUID codigoVelho = codigo(usuario, haDias(16));
        UUID codigoNovo = codigo(usuario, haDias(14));
        UUID tokenVelho = token(usuario, haDias(16));
        UUID tokenNovo = token(usuario, haDias(14));

        expurgar();

        assertThat(jdbc.queryForList(
                        "SELECT id FROM codigo_sms WHERE id IN (?, ?)", UUID.class, codigoVelho, codigoNovo))
                .containsExactly(codigoNovo);
        assertThat(jdbc.queryForList(
                        "SELECT id FROM token_verificacao WHERE id IN (?, ?)", UUID.class, tokenVelho, tokenNovo))
                .containsExactly(tokenNovo);
    }

    @Test
    @DisplayName("IP da auditoria, das sessões e do aceite com mais de 6 meses vira nulo; o resto da linha fica")
    void zeraIpsVelhos() {
        UUID usuario = fixtures.usuario();
        long auditoriaVelha = auditoria(haDias(190));
        long auditoriaNova = auditoria(haDias(170));
        UUID sessaoVelha = sessao(usuario, haDias(190));
        UUID sessaoNova = sessao(usuario, haDias(170));
        UUID aceiteVelho = aceite(usuario, "teste-velho", haDias(190));
        UUID aceiteNovo = aceite(usuario, "teste-novo", haDias(170));

        expurgar();

        Map<String, Object> velha = jdbc.queryForMap(
                "SELECT ip, acao, depois::text AS depois FROM log_auditoria WHERE id = ?", auditoriaVelha);
        assertThat(velha.get("ip")).isNull();
        assertThat(velha.get("acao")).isEqualTo("teste.expurgo");
        assertThat(velha.get("depois")).isEqualTo("{\"ok\": true}");
        assertThat(jdbc.queryForObject("SELECT host(ip) FROM log_auditoria WHERE id = ?", String.class, auditoriaNova))
                .isEqualTo("203.0.113.7");
        assertThat(jdbc.queryForObject("SELECT ip FROM refresh_token WHERE id = ?", Object.class, sessaoVelha))
                .isNull();
        assertThat(jdbc.queryForObject("SELECT host(ip) FROM refresh_token WHERE id = ?", String.class, sessaoNova))
                .isEqualTo("203.0.113.8");
        assertThat(jdbc.queryForObject("SELECT ip FROM aceite_termos WHERE id = ?", Object.class, aceiteVelho))
                .isNull();
        assertThat(jdbc.queryForObject("SELECT host(ip) FROM aceite_termos WHERE id = ?", String.class, aceiteNovo))
                .isEqualTo("203.0.113.6");
    }

    @Test
    @DisplayName("o lote limita quantas linhas cada chamada mexe; esvaziado, rodar de novo não muda nada")
    void idempotenteEPorLote() {
        UUID usuario = fixtures.usuario();
        codigo(usuario, haDias(20));
        codigo(usuario, haDias(21));

        Map<String, Object> primeira = jdbc.queryForMap("SELECT * FROM fn_expurgo_lgpd(1)");
        assertThat(((Number) primeira.get("codigos_apagados")).intValue()).isEqualTo(1);
        int apagados;
        do {
            apagados = ((Number) expurgar().get("codigos_apagados")).intValue();
        } while (apagados > 0);

        assertThat(((Number) expurgar().get("codigos_apagados")).intValue()).isZero();
    }

    @Test
    @DisplayName("a aplicação (coe_app) executa a função, mas continua sem UPDATE na auditoria")
    void aplicacaoSoPelaFuncao() {
        long velha = auditoria(haDias(200));
        fixtures.agirComoAplicacao();

        expurgar();
        assertThat(jdbc.queryForObject("SELECT ip FROM log_auditoria WHERE id = ?", Object.class, velha))
                .isNull();

        PSQLException erro = erroDoBanco(() -> jdbc.update("UPDATE log_auditoria SET ip = NULL WHERE id = ?", velha));
        assertThat(erro.getSQLState()).isEqualTo(INSUFFICIENT_PRIVILEGE);
    }

    @Test
    @DisplayName("na auditoria, mudar outra coluna além de apagar o IP continua proibido, até para o dono")
    void auditoriaContinuaImutavel() {
        long linha = auditoria(haDias(1));

        PSQLException erro = erroDoBanco(
                () -> jdbc.update("UPDATE log_auditoria SET ip = NULL, acao = 'outra' WHERE id = ?", linha));

        assertThat(erro.getSQLState()).isEqualTo(INSUFFICIENT_PRIVILEGE);
    }

    @Test
    @DisplayName("na auditoria, apagar a linha continua proibido")
    void auditoriaSemDelete() {
        long linha = auditoria(haDias(1));

        PSQLException erro = erroDoBanco(() -> jdbc.update("DELETE FROM log_auditoria WHERE id = ?", linha));

        assertThat(erro.getSQLState()).isEqualTo(INSUFFICIENT_PRIVILEGE);
    }

    @Test
    @DisplayName("na sessão, só apagar o IP passa; trocar o IP por outro continua proibido")
    void sessaoSoApagaIp() {
        UUID sessao = sessao(fixtures.usuario(), haDias(1));

        PSQLException erro =
                erroDoBanco(() -> jdbc.update("UPDATE refresh_token SET ip = '198.51.100.1' WHERE id = ?", sessao));

        assertThat(erro.getSQLState()).isEqualTo(INSUFFICIENT_PRIVILEGE);
    }

    @Test
    @DisplayName("na sessão, apagar o IP antes dos 6 meses continua proibido (só o expurgo apaga)")
    void sessaoNovaNaoApagaIp() {
        UUID sessao = sessao(fixtures.usuario(), haDias(10));

        PSQLException erro = erroDoBanco(() -> jdbc.update("UPDATE refresh_token SET ip = NULL WHERE id = ?", sessao));

        assertThat(erro.getSQLState()).isEqualTo(INSUFFICIENT_PRIVILEGE);
    }

    @Test
    @DisplayName("versão vigente dos termos é a 1.0 publicada; teto de 5 pedidos esperando pagamento")
    void configuracaoNova() {
        assertThat(jdbc.queryForObject(
                        "SELECT valor FROM configuracao_vigente WHERE chave = 'VERSAO_TERMOS'", String.class))
                .isEqualTo("1.0-2026-12-11");
        assertThat(jdbc.queryForObject(
                        "SELECT valor FROM configuracao_vigente WHERE chave = 'PEDIDOS_ABERTOS_MAXIMO'", String.class))
                .isEqualTo("5");
    }

    @Test
    @DisplayName("teto de pedidos fora de 1 a 50 é recusado pelo banco")
    void tetoDePedidosValidado() {
        PSQLException erro =
                erroDoBanco(() -> jdbc.update("INSERT INTO configuracao (chave, valor, tipo, descricao, vigente_desde)"
                        + " VALUES ('PEDIDOS_ABERTOS_MAXIMO', '0', 'inteiro', 'teste', now() + interval '1 day')"));

        assertConstraint(erro, CHECK_VIOLATION, "ck_configuracao_pedidos_abertos");
    }

    @Test
    @DisplayName("aceite guarda a declaração de 18 anos ou mais; os aceites antigos ficam sem a declaração")
    void declaracaoDeMaioridade() {
        UUID usuario = fixtures.usuario();
        UUID antigo = aceite(usuario, "teste-antigo", haDias(1));
        UUID novo = jdbc.queryForObject(
                "INSERT INTO aceite_termos (usuario_id, versao_termos, declarou_maioridade) VALUES (?, 'teste', true)"
                        + " RETURNING id",
                UUID.class,
                usuario);

        assertThat(jdbc.queryForObject(
                        "SELECT declarou_maioridade FROM aceite_termos WHERE id = ?", Boolean.class, antigo))
                .isFalse();
        assertThat(jdbc.queryForObject(
                        "SELECT declarou_maioridade FROM aceite_termos WHERE id = ?", Boolean.class, novo))
                .isTrue();
    }
}
