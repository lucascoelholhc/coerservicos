package br.com.coe.servicos.profissional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;

import br.com.coe.servicos.IntegracaoTest;
import br.com.coe.servicos.usuario.Papel;

/**
 * Especialidades (decisão de 10/12): até 3 entre os serviços marcados, com anos e uma frase curta censurada; no
 * cadastro e no perfil aprovado (muda na hora, auditado). Na busca filtrada por um serviço, os especialistas nele vêm
 * primeiro; card e perfil mostram a especialidade como informação do profissional, nunca como selo.
 */
class EspecialidadesTest extends IntegracaoTest {

    private static final String BASE = CadastroDeTeste.BASE;

    @Autowired
    private ApplicationContext contexto;

    @Autowired
    private JdbcTemplate jdbc;

    private ProfissionaisDeTeste.Criado jardineiro;

    @BeforeEach
    void preparar() {
        jardineiro = ProfissionaisDeTeste.ativo(contexto);
    }

    private String doJardineiro() {
        return bearer(jardineiro.usuario(), Papel.PROFISSIONAL);
    }

    private ResultActions especialidades(String autorizacao, String itens) throws Exception {
        return mockMvc.perform(put(BASE + "/especialidades")
                .header("Authorization", autorizacao)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"itens\":[" + itens + "]}"));
    }

    private static String item(String profissao, String servico, int anos, String frase) {
        return "{\"profissao\":\"%s\",\"servico\":\"%s\",\"anos\":%d%s}"
                .formatted(profissao, servico, anos, frase == null ? "" : ",\"frase\":\"" + frase + "\"");
    }

    private void marcarServicos(String autorizacao, String... nomes) throws Exception {
        StringBuilder corpo = new StringBuilder("{\"servicos\":[");
        for (int i = 0; i < nomes.length; i++) {
            corpo.append(i == 0 ? "" : ",")
                    .append("{\"profissao\":\"jardineiro\",\"nome\":\"")
                    .append(nomes[i])
                    .append("\"}");
        }
        mockMvc.perform(put(BASE + "/servicos")
                        .header("Authorization", autorizacao)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(corpo.append("]}").toString()))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("perfil aprovado: grava até 3 especialidades na hora, devolve no cadastro e audita sem o texto")
    void perfilAprovado() throws Exception {
        marcarServicos(doJardineiro(), "Corte de grama", "Paisagismo", "Plantio");

        especialidades(
                        doJardineiro(),
                        item("jardineiro", "Paisagismo", 8, "Jardins planejados do zero.") + ","
                                + item("jardineiro", "Corte de grama", 12, null))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.especialidades[0].servico").value("Paisagismo"))
                .andExpect(jsonPath("$.especialidades[0].anos").value(8))
                .andExpect(jsonPath("$.especialidades[0].frase").value("Jardins planejados do zero."))
                .andExpect(jsonPath("$.especialidades[1].servico").value("Corte de grama"))
                .andExpect(jsonPath("$.especialidades[1].frase").doesNotExist());

        String depois = jdbc.queryForObject(
                "SELECT depois::text FROM log_auditoria WHERE acao = 'profissional.perfil-alterado'"
                        + " AND entidade_id = ? ORDER BY id DESC LIMIT 1",
                String.class,
                jardineiro.profissional());
        assertThat(depois).contains("especialidades").doesNotContain("Jardins planejados");
    }

    @Test
    @DisplayName("serviço que o profissional não marcou: 422 especialidade-invalida")
    void servicoNaoMarcado() throws Exception {
        especialidades(doJardineiro(), item("jardineiro", "Paisagismo", 3, null))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.type").value("urn:coe:erro:especialidade-invalida"));
    }

    @Test
    @DisplayName("mais de 3: 400; o mesmo serviço duas vezes: 422 especialidade-repetida")
    void limites() throws Exception {
        marcarServicos(doJardineiro(), "Corte de grama", "Paisagismo", "Plantio", "Horta");
        String quatro = String.join(
                ",",
                item("jardineiro", "Corte de grama", 1, null),
                item("jardineiro", "Paisagismo", 1, null),
                item("jardineiro", "Plantio", 1, null),
                item("jardineiro", "Horta", 1, null));

        especialidades(doJardineiro(), quatro).andExpect(status().isBadRequest());
        especialidades(
                        doJardineiro(),
                        item("jardineiro", "Horta", 1, null) + "," + item("jardineiro", "Horta", 2, null))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.type").value("urn:coe:erro:especialidade-repetida"));
    }

    @Test
    @DisplayName("frase com contato: 422 texto-com-contato; anos fora de 0 a 60: 400")
    void fraseCensuradaEAnos() throws Exception {
        especialidades(doJardineiro(), item("jardineiro", "Corte de grama", 2, "me liga 47 99999 0000"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.type").value("urn:coe:erro:texto-com-contato"));
        especialidades(doJardineiro(), item("jardineiro", "Corte de grama", 61, null))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("telefone dividido entre as frases é pego no texto juntado; frase só com invisíveis vira nula")
    void fraseDivididaEInvisivel() throws Exception {
        marcarServicos(doJardineiro(), "Corte de grama", "Paisagismo", "Plantio");

        especialidades(
                        doJardineiro(),
                        item("jardineiro", "Corte de grama", 1, "47 9 9")
                                + "," + item("jardineiro", "Paisagismo", 1, "123 4")
                                + "," + item("jardineiro", "Plantio", 1, "5678"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.type").value("urn:coe:erro:texto-com-contato"));
        especialidades(doJardineiro(), item("jardineiro", "Corte de grama", 1, "​​"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.especialidades[0].frase").doesNotExist());
    }

    @Test
    @DisplayName("tirar o serviço tira a especialidade dele")
    void tirarServico() throws Exception {
        marcarServicos(doJardineiro(), "Corte de grama", "Paisagismo");
        especialidades(doJardineiro(), item("jardineiro", "Paisagismo", 4, null))
                .andExpect(status().isOk());

        marcarServicos(doJardineiro(), "Corte de grama");

        mockMvc.perform(get(BASE).header("Authorization", doJardineiro()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.especialidades", empty()));
    }

    @Test
    @DisplayName("sem token: 401")
    void semToken() throws Exception {
        mockMvc.perform(put(BASE + "/especialidades")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"itens\":[]}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("busca por serviço: especialista nele primeiro; card e perfil com a especialidade e sem contato")
    void buscaEPerfil() throws Exception {
        ProfissionaisDeTeste.Criado outro = ProfissionaisDeTeste.ativo(contexto);
        String deOutro = bearer(outro.usuario(), Papel.PROFISSIONAL);
        marcarServicos(doJardineiro(), "Corte de grama", "Horta");
        marcarServicos(deOutro, "Corte de grama", "Horta");
        // o outro tem mais experiência geral, mas só o jardineiro é especialista em horta
        jdbc.update("UPDATE profissional SET experiencia_anos = 20 WHERE id = ?", outro.profissional());
        especialidades(doJardineiro(), item("jardineiro", "Horta", 6, "Horta orgânica em casa."))
                .andExpect(status().isOk());

        String corpo = mockMvc.perform(get("/api/publico/profissionais")
                        .param("servico", "Horta")
                        .param("ordem", "experiencia")
                        .with(requisicao -> {
                            requisicao.setRemoteAddr("203.0.113." + (1 + (int) (Math.random() * 200)));
                            return requisicao;
                        }))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString(StandardCharsets.UTF_8);
        List<String> ids = JsonPath.read(corpo, "$.itens[*].id");
        List<String> nossos = ids.stream()
                .filter(id -> id.equals(jardineiro.profissional().toString())
                        || id.equals(outro.profissional().toString()))
                .toList();
        assertThat(nossos)
                .containsExactly(
                        jardineiro.profissional().toString(),
                        outro.profissional().toString());
        List<List<String>> doJardineiroNaBusca =
                JsonPath.read(corpo, "$.itens[?(@.id == '" + jardineiro.profissional() + "')].especialidades");
        assertThat(doJardineiroNaBusca.get(0)).containsExactly("Horta");

        mockMvc.perform(get("/api/publico/profissionais/" + jardineiro.profissional())
                        .with(requisicao -> {
                            requisicao.setRemoteAddr("198.51.100." + (1 + (int) (Math.random() * 200)));
                            return requisicao;
                        }))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.especialidades[0].servico").value("Horta"))
                .andExpect(jsonPath("$.especialidades[0].anos").value(6))
                .andExpect(jsonPath("$.especialidades[0].frase").value("Horta orgânica em casa."))
                .andExpect(jsonPath("$.especialidades[*].servico", contains("Horta")));
        assertThat(UUID.fromString(nossos.get(0))).isEqualTo(jardineiro.profissional());
    }
}
