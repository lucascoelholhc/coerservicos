package br.com.coe.servicos.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.postgresql.util.PSQLException;

/**
 * V31 (especialidades, decisão de 10/12): serviços novos no catálogo e até 3 especialidades por profissional, sempre
 * sobre um serviço que ele marcou (FK composta adiada para o COMMIT).
 */
class MigracaoV31Test extends BancoIntegracaoTest {

    private UUID servico(String profissao, String nome) {
        return jdbc.queryForObject(
                "SELECT s.id FROM servico s JOIN profissao p ON p.id = s.profissao_id WHERE p.codigo = ? AND s.nome = ?",
                UUID.class,
                profissao,
                nome);
    }

    private void marcar(UUID profissional, UUID servico) {
        jdbc.update(
                "INSERT INTO profissional_servico (profissional_id, servico_id) VALUES (?, ?)", profissional, servico);
    }

    private void especialidade(UUID profissional, int ordem, UUID servico, int anos, String frase) {
        jdbc.update(
                "INSERT INTO profissional_especialidade (profissional_id, ordem, servico_id, anos, frase)"
                        + " VALUES (?, ?, ?, ?, ?)",
                profissional,
                ordem,
                servico,
                anos,
                frase);
    }

    private void conferirAgora() {
        jdbc.execute("SET CONSTRAINTS ALL IMMEDIATE");
    }

    @Test
    @DisplayName("serviços novos no catálogo, sem tirar os antigos")
    void servicosNovos() {
        assertThat(jdbc.queryForList(
                        "SELECT s.nome FROM servico s JOIN profissao p ON p.id = s.profissao_id"
                                + " WHERE p.codigo = 'pedreiro' AND s.ativo ORDER BY s.ordem",
                        String.class))
                .contains("Alvenaria", "Fundação e baldrame", "Acabamento", "Reforma de banheiro");
    }

    @Test
    @DisplayName("especialidade sobre serviço marcado passa; até 3 (ordem 0 a 2)")
    void ateTres() {
        UUID p = fixtures.profissional();
        List<UUID> servicos = List.of(
                servico("pedreiro", "Alvenaria"),
                servico("pedreiro", "Reboco"),
                servico("pedreiro", "Acabamento"),
                servico("pedreiro", "Contrapiso"));
        servicos.forEach(s -> marcar(p, s));

        assertThatCode(() -> {
                    especialidade(p, 0, servicos.get(0), 10, "Faço alvenaria estrutural.");
                    especialidade(p, 1, servicos.get(1), 5, null);
                    especialidade(p, 2, servicos.get(2), 3, "Acabamento fino.");
                    conferirAgora();
                })
                .doesNotThrowAnyException();

        PSQLException erro = erroDoBanco(() -> especialidade(p, 3, servicos.get(3), 1, null));
        assertConstraint(erro, CHECK_VIOLATION, "profissional_especialidade_ordem_check");
    }

    @Test
    @DisplayName("especialidade sobre serviço que o profissional não marcou é recusada no COMMIT")
    void soServicoMarcado() {
        UUID p = fixtures.profissional();
        especialidade(p, 0, servico("pedreiro", "Reboco"), 2, null);

        PSQLException erro = erroDoBanco(this::conferirAgora);

        assertConstraint(erro, FOREIGN_KEY_VIOLATION, "fk_especialidade_servico_marcado");
    }

    @Test
    @DisplayName("o mesmo serviço duas vezes é recusado")
    void semRepetir() {
        UUID p = fixtures.profissional();
        UUID reboco = servico("pedreiro", "Reboco");
        marcar(p, reboco);
        especialidade(p, 0, reboco, 2, null);
        especialidade(p, 1, reboco, 3, null);

        PSQLException erro = erroDoBanco(this::conferirAgora);

        assertConstraint(erro, UNIQUE_VIOLATION, "uq_especialidade_servico");
    }

    @Test
    @DisplayName("frase de mais de 120 caracteres e anos fora de 0 a 60 são recusados")
    void limites() {
        UUID p = fixtures.profissional();
        UUID reboco = servico("pedreiro", "Reboco");
        marcar(p, reboco);

        PSQLException erro = erroDoBanco(() -> especialidade(p, 0, reboco, 61, null));

        assertConstraint(erro, CHECK_VIOLATION, "profissional_especialidade_anos_check");
    }

    @Test
    @DisplayName("frase de mais de 120 caracteres é recusada")
    void fraseLonga() {
        UUID p = fixtures.profissional();
        UUID reboco = servico("pedreiro", "Reboco");
        marcar(p, reboco);

        PSQLException erro = erroDoBanco(() -> especialidade(p, 0, reboco, 1, "a".repeat(121)));

        assertConstraint(erro, CHECK_VIOLATION, "profissional_especialidade_frase_check");
    }
}
