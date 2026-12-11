package br.com.coe.servicos.contrato;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;

import br.com.coe.servicos.compartilhado.FusoDeNegocio;

/**
 * Até quando o cliente cancela uma diária paga que ainda não começou, com reembolso integral:
 *
 * <ul>
 *   <li>RN29a (PA09, 11/11): até 24 h antes do início do dia (00:00 no fuso de negócio);
 *   <li>direito de arrependimento (CDC art. 49, termos 10.2, decisão de 10/12): nos 7 dias seguintes ao pagamento
 *       confirmado, mesmo com menos de 24 h, mas só até o início do dia da diária (no próprio dia, problema vai pela
 *       reclamação: o profissional pode estar a caminho ou ter esquecido o "Cheguei").
 * </ul>
 *
 * Vale o que for mais tarde. O status (só {@code paga}) é conferido por quem chama.
 */
final class PrazoDeCancelamento {

    static final Duration ANTECEDENCIA = Duration.ofHours(24);
    static final Duration ARREPENDIMENTO = Duration.ofDays(7);

    private PrazoDeCancelamento() {}

    /** O último instante em que a diária ainda pode ser cancelada pelo app. */
    static Instant cancelavelAte(LocalDate dia, Instant pagoEm) {
        Instant inicioDoDia = dia.atStartOfDay(FusoDeNegocio.ZONA).toInstant();
        Instant pelaAntecedencia = inicioDoDia.minus(ANTECEDENCIA);
        if (pagoEm == null) {
            return pelaAntecedencia;
        }
        Instant fimDoArrependimento = pagoEm.plus(ARREPENDIMENTO);
        Instant peloArrependimento = fimDoArrependimento.isBefore(inicioDoDia) ? fimDoArrependimento : inicioDoDia;
        return peloArrependimento.isAfter(pelaAntecedencia) ? peloArrependimento : pelaAntecedencia;
    }

    static boolean podeCancelar(LocalDate dia, Instant pagoEm, Instant agora) {
        return !agora.isAfter(cancelavelAte(dia, pagoEm));
    }
}
