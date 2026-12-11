package br.com.coe.servicos.contrato;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

import br.com.coe.servicos.compartilhado.FusoDeNegocio;

/**
 * Direito de arrependimento (CDC art. 49, termos 10.2, decisão de 10/12): nos 7 dias seguintes à contratação (o
 * pagamento confirmado), o cliente cancela as diárias pagas que ainda não começaram, mesmo com menos de 24 h, com
 * reembolso integral. Depois dos 7 dias, vale a regra das 24 h (RN29a). Diária cujo dia já passou nunca é cancelada:
 * vai pela reclamação.
 */
class ArrependimentoTest extends ExecucaoDeDiariaTeste {

    private Instant pagoEm;

    @Override
    protected int quantasDiarias() {
        return 3;
    }

    @BeforeEach
    void pagarAntes() throws Exception {
        pagar();
        pagoEm = jdbc.queryForObject("SELECT pago_em FROM contrato WHERE id = ?", Timestamp.class, contrato)
                .toInstant();
    }

    private ResultActions cancelar(UUID diaria) throws Exception {
        return mockMvc.perform(post("/api/diarias/" + diaria + "/cancelar").header("Authorization", doCliente()));
    }

    private static Instant oMaisCedo(Instant a, Instant b) {
        return a.isBefore(b) ? a : b;
    }

    @Test
    @DisplayName("dentro dos 7 dias, com menos de 24 h para o dia: cancela com reembolso integral")
    void dentroDosSeteDiasComMenosDe24h() throws Exception {
        // o mais tarde possível ainda dentro dos 7 dias e antes de o dia da primeira diária começar
        Instant vespera = dia.atStartOfDay(FusoDeNegocio.ZONA).toInstant().minusSeconds(60);
        relogio.fixarEm(oMaisCedo(pagoEm.plus(Duration.ofDays(7)).minusSeconds(60), vespera));

        cancelar(diarias.get(0))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("reembolsada"));

        BigDecimal pago = jdbc.queryForObject(
                "SELECT valor + valor_comissao FROM diaria WHERE id = ?", BigDecimal.class, diarias.get(0));
        assertThat(jdbc.queryForObject(
                        "SELECT valor_total FROM reembolso WHERE diaria_id = ?", BigDecimal.class, diarias.get(0)))
                .isEqualByComparingTo(pago);
        assertThat(statusDa(diarias.get(1))).isEqualTo("paga");
    }

    @Test
    @DisplayName("depois dos 7 dias, com menos de 24 h: 422 cancelamento-fora-do-prazo")
    void depoisDosSeteDiasComMenosDe24h() throws Exception {
        relogio.fixarEm(
                dia.plusWeeks(2).atStartOfDay(FusoDeNegocio.ZONA).toInstant().minus(Duration.ofHours(23)));

        cancelar(diarias.get(2))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.type").value("urn:coe:erro:cancelamento-fora-do-prazo"));

        assertThat(statusDa(diarias.get(2))).isEqualTo("paga");
    }

    @Test
    @DisplayName("depois dos 7 dias, com 24 h ou mais: cancela (regra das 24 h)")
    void depoisDosSeteDiasCom24h() throws Exception {
        relogio.fixarEm(
                dia.plusWeeks(2).atStartOfDay(FusoDeNegocio.ZONA).toInstant().minus(Duration.ofHours(48)));

        cancelar(diarias.get(2))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("reembolsada"));
    }

    @Test
    @DisplayName("no próprio dia, mesmo sem Cheguei e dentro dos 7 dias: não cancela (vai pela reclamação)")
    void noProprioDia() throws Exception {
        relogio.fixarEm(
                dia.atTime(LocalTime.of(7, 0)).atZone(FusoDeNegocio.ZONA).toInstant());

        cancelar(diarias.get(0))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.type").value("urn:coe:erro:cancelamento-fora-do-prazo"));
        assertThat(statusDa(diarias.get(0))).isEqualTo("paga");
    }

    @Test
    @DisplayName("o dia já passou sem começar: não cancela nem nos 7 dias (vai pela reclamação)")
    void diaQueJaPassou() throws Exception {
        relogio.fixarEm(dia.plusDays(1)
                .atTime(LocalTime.of(1, 0))
                .atZone(FusoDeNegocio.ZONA)
                .toInstant());

        cancelar(diarias.get(0))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.type").value("urn:coe:erro:cancelamento-fora-do-prazo"));
    }

    @Test
    @DisplayName("diária que já começou (Cheguei): não cancela nem nos 7 dias")
    void diaQueJaComecou() throws Exception {
        relogio.fixarEm(
                dia.atTime(LocalTime.of(8, 0)).atZone(FusoDeNegocio.ZONA).toInstant());
        cheguei(doProfissional(), diarias.get(0)).andExpect(status().isOk());

        cancelar(diarias.get(0))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.type").value("urn:coe:erro:cancelamento-indisponivel"));
    }
}
