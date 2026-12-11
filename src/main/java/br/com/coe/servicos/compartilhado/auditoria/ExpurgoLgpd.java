package br.com.coe.servicos.compartilhado.auditoria;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;

/**
 * Expurgo LGPD (política de privacidade, item 4; decisão de 10/12): códigos de SMS e links de e-mail com mais de 15
 * dias são apagados; o IP dos registros de acesso (auditoria, sessões, aceite dos termos) com mais de 6 meses vira
 * nulo (Marco Civil, art. 15). Quem apaga é a função {@code fn_expurgo_lgpd} do dono do schema (V30): os prazos ficam
 * nela, e a aplicação continua sem DELETE nos códigos e sem UPDATE na auditoria. Roda uma vez por dia numa instância
 * só (ShedLock), em lotes, até não sobrar nada; rodar de novo não muda nada (idempotente).
 */
@Component
public class ExpurgoLgpd {

    private static final Logger LOG = LoggerFactory.getLogger(ExpurgoLgpd.class);
    private static final int LOTE = 1000;
    /** Teto de rodadas por execução: o que sobrar fica para o dia seguinte. */
    private static final int MAXIMO_DE_RODADAS = 10_000;

    private final JdbcTemplate jdbc;

    ExpurgoLgpd(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Totais de uma execução. */
    public record Resultado(long codigosApagados, long linksApagados, long ipsZerados) {}

    @Scheduled(cron = "${coe.expurgo.cron:0 30 3 * * *}", zone = "America/Sao_Paulo")
    @SchedulerLock(name = "expurgo-lgpd", lockAtMostFor = "PT2H")
    public Resultado executar() {
        long codigos = 0;
        long links = 0;
        long ips = 0;
        for (int rodada = 0; rodada < MAXIMO_DE_RODADAS; rodada++) {
            Resultado lote = jdbc.queryForObject(
                    "SELECT codigos_apagados, links_apagados, ips_zerados FROM fn_expurgo_lgpd(?)",
                    (linha, n) -> new Resultado(
                            linha.getInt("codigos_apagados"),
                            linha.getInt("links_apagados"),
                            linha.getInt("ips_zerados")),
                    LOTE);
            codigos += lote.codigosApagados();
            links += lote.linksApagados();
            ips += lote.ipsZerados();
            if (lote.codigosApagados() < LOTE && lote.linksApagados() < LOTE && lote.ipsZerados() < LOTE) {
                break;
            }
        }
        LOG.info("Expurgo LGPD: {} códigos SMS e {} links apagados, {} IPs zerados", codigos, links, ips);
        return new Resultado(codigos, links, ips);
    }
}
