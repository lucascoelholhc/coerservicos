package br.com.coe.servicos.compartilhado.auditoria;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;

import br.com.coe.servicos.IntegracaoTest;

/** O job do expurgo LGPD (decisão de 10/12): chama a função do dono do schema até não sobrar nada. */
class ExpurgoLgpdTest extends IntegracaoTest {

    @Autowired
    private ExpurgoLgpd expurgo;

    @Autowired
    private JdbcTemplate jdbc;

    private long auditoriaVelha() {
        return jdbc.queryForObject(
                """
                INSERT INTO log_auditoria (ator_papel, acao, entidade, ip, criado_em)
                VALUES ('SISTEMA', 'teste.expurgo-job', 'teste', '203.0.113.5', ?) RETURNING id
                """, Long.class, OffsetDateTime.now(ZoneOffset.UTC).minusDays(200));
    }

    @Test
    @DisplayName("zera o IP velho e, rodando de novo, não encontra mais nada daquela linha (idempotente)")
    void executa() {
        long linha = auditoriaVelha();

        ExpurgoLgpd.Resultado primeira = expurgo.executar();
        ExpurgoLgpd.Resultado segunda = expurgo.executar();

        assertThat(primeira.ipsZerados()).isPositive();
        assertThat(segunda.ipsZerados()).isZero();
        assertThat(jdbc.queryForObject("SELECT ip FROM log_auditoria WHERE id = ?", Object.class, linha))
                .isNull();
        assertThat(jdbc.queryForObject("SELECT acao FROM log_auditoria WHERE id = ?", String.class, linha))
                .isEqualTo("teste.expurgo-job");
    }

    @Test
    @DisplayName("agendado uma vez por dia, numa instância só (ShedLock)")
    void agendadoComTrava() throws Exception {
        var metodo = ExpurgoLgpd.class.getMethod("executar");

        assertThat(metodo.getAnnotation(Scheduled.class).cron()).isEqualTo("${coe.expurgo.cron:0 30 3 * * *}");
        assertThat(metodo.getAnnotation(SchedulerLock.class).name()).isEqualTo("expurgo-lgpd");
    }
}
