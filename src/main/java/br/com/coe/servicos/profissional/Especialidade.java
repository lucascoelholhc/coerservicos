package br.com.coe.servicos.profissional;

import java.util.Objects;
import java.util.UUID;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

/**
 * Especialidade (decisão de 10/12): um dos serviços que o profissional marcou, com os anos de experiência nele e uma
 * frase curta (já censurada). Informação do próprio profissional, nunca selo verificado. Até 3 por perfil (V31).
 */
@Embeddable
public class Especialidade {

    @Column(name = "servico_id", nullable = false)
    private UUID servicoId;

    @Column(nullable = false)
    private short anos;

    @Column
    private String frase;

    protected Especialidade() {}

    Especialidade(UUID servicoId, short anos, String frase) {
        this.servicoId = Objects.requireNonNull(servicoId);
        this.anos = anos;
        this.frase = frase;
    }

    UUID servicoId() {
        return servicoId;
    }

    short anos() {
        return anos;
    }

    String frase() {
        return frase;
    }

    @Override
    public boolean equals(Object outro) {
        return outro instanceof Especialidade e
                && servicoId.equals(e.servicoId)
                && anos == e.anos
                && Objects.equals(frase, e.frase);
    }

    @Override
    public int hashCode() {
        return Objects.hash(servicoId, anos, frase);
    }
}
