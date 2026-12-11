package br.com.coe.servicos.contrato;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import br.com.coe.servicos.compartilhado.FusoDeNegocio;

/** RN29a (24 h antes do dia) + direito de arrependimento (7 dias depois do pagamento, até o início do dia). */
class PrazoDeCancelamentoTest {

    private static final LocalDate DIA = LocalDate.of(2026, 12, 24);
    private static final Instant INICIO_DO_DIA =
            DIA.atStartOfDay(FusoDeNegocio.ZONA).toInstant();

    private static Instant as(LocalDate dia, int hora) {
        return dia.atTime(LocalTime.of(hora, 0)).atZone(FusoDeNegocio.ZONA).toInstant();
    }

    @Test
    @DisplayName("pago há mais de 7 dias: vale só a regra das 24 h")
    void soAs24h() {
        Instant pagoEm = as(DIA.minusDays(20), 10);

        assertThat(PrazoDeCancelamento.cancelavelAte(DIA, pagoEm)).isEqualTo(INICIO_DO_DIA.minus(Duration.ofHours(24)));
    }

    @Test
    @DisplayName("os 7 dias acabam na véspera, depois do limite das 24 h: vale o fim dos 7 dias")
    void arrependimentoAcabaNaVespera() {
        Instant pagoEm = as(DIA.minusDays(8), 10);

        assertThat(PrazoDeCancelamento.cancelavelAte(DIA, pagoEm)).isEqualTo(as(DIA.minusDays(1), 10));
    }

    @Test
    @DisplayName("pago há 10 dias: os 7 dias acabaram antes do limite das 24 h, que é o que vale")
    void arrependimentoAntesDas24h() {
        Instant pagoEm = as(DIA.minusDays(10), 10);

        assertThat(PrazoDeCancelamento.cancelavelAte(DIA, pagoEm)).isEqualTo(INICIO_DO_DIA.minus(Duration.ofHours(24)));
    }

    @Test
    @DisplayName("pago há pouco e o dia é dentro dos 7 dias: até o início do dia (nunca no próprio dia)")
    void arrependimentoAteOInicioDoDia() {
        Instant pagoEm = as(DIA.minusDays(2), 10);

        assertThat(PrazoDeCancelamento.cancelavelAte(DIA, pagoEm)).isEqualTo(INICIO_DO_DIA);
    }

    @Test
    @DisplayName("sem pagamento registrado: só a regra das 24 h")
    void semPagamento() {
        assertThat(PrazoDeCancelamento.cancelavelAte(DIA, null)).isEqualTo(INICIO_DO_DIA.minus(Duration.ofHours(24)));
    }

    @Test
    @DisplayName("pode até o limite, inclusive; um segundo depois, não")
    void limiteInclusivo() {
        Instant pagoEm = as(DIA.minusDays(20), 10);
        Instant limite = PrazoDeCancelamento.cancelavelAte(DIA, pagoEm);

        assertThat(PrazoDeCancelamento.podeCancelar(DIA, pagoEm, limite)).isTrue();
        assertThat(PrazoDeCancelamento.podeCancelar(DIA, pagoEm, limite.plusSeconds(1)))
                .isFalse();
    }
}
