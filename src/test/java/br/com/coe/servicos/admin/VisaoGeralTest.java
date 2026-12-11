package br.com.coe.servicos.admin;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

import br.com.coe.servicos.IntegracaoTest;
import br.com.coe.servicos.usuario.ContasDeTeste;
import br.com.coe.servicos.usuario.Papel;

/** Visão geral do painel (FE-07, 10/12): o que precisa da atenção da equipe, só números, só para ADMIN. */
class VisaoGeralTest extends IntegracaoTest {

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private PasswordEncoder codificador;

    private ContasDeTeste contas;

    @BeforeEach
    void preparar() {
        contas = new ContasDeTeste(jdbc, codificador);
    }

    @Test
    @DisplayName("ADMIN recebe os números de atenção; conta em análise nova entra na contagem; sem dado pessoal")
    void numeros() throws Exception {
        UUID admin = contas.criarConfirmada(Papel.ADMIN).id();
        Integer antes = jdbc.queryForObject("SELECT count(*) FROM usuario WHERE status = 'em_analise'", Integer.class);
        UUID emAnalise = contas.criarConfirmada(Papel.CLIENTE).id();
        jdbc.update("UPDATE usuario SET status = 'em_analise' WHERE id = ?", emAnalise);

        mockMvc.perform(get("/api/admin/visao-geral").header("Authorization", bearer(admin, Papel.ADMIN)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.contasEmAnalise").value(antes + 1))
                .andExpect(jsonPath("$.verificacoesPendentes").isNumber())
                .andExpect(jsonPath("$.reclamacoesAbertas").isNumber())
                .andExpect(jsonPath("$.reclamacoesVencidas").isNumber())
                .andExpect(jsonPath("$.denunciasAbertas").isNumber())
                .andExpect(jsonPath("$.fotosPendentes").isNumber())
                .andExpect(jsonPath("$.alertasFinanceiros").isNumber())
                .andExpect(jsonPath("$.profissionaisAtivos").isNumber())
                .andExpect(jsonPath("$.contratosPagos").isNumber())
                .andExpect(jsonPath("$.celular").doesNotExist());
    }

    @Test
    @DisplayName("cliente: 403; sem token: 401")
    void soAdmin() throws Exception {
        UUID cliente = contas.criarConfirmada(Papel.CLIENTE).id();

        mockMvc.perform(get("/api/admin/visao-geral").header("Authorization", bearer(cliente, Papel.CLIENTE)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/visao-geral")).andExpect(status().isUnauthorized());
    }
}
