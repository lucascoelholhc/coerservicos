package br.com.coe.servicos.profissional;

import java.math.BigDecimal;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

import br.com.coe.servicos.compartilhado.dinheiro.Dinheiro;
import br.com.coe.servicos.compartilhado.pessoal.NomeDeExibicao;

/**
 * Consultas públicas da busca e do perfil (DOM-04, RN18 a RN23). Só perfil {@code ativo} de conta ativa (RN20).
 * Cidade atendida = dentro do raio da cidade base (Haversine, V10) ou marcada em {@code profissional_cidade}
 * (RN17); profissão principal ativa. Dia livre = dia da semana que trabalha, sem bloqueio na agenda e sem diária ativa (a mesma regra do
 * índice {@code uq_diaria_agenda_profissional}). Os filtros entram no SQL só quando vêm no pedido, sempre como
 * parâmetro. Nenhuma coluna de contato ou dado pessoal é lida.
 */
@Component
class BuscaDeProfissionais {

    enum Ordem {
        LIVRE("proximo_livre ASC NULLS LAST, p.experiencia_anos DESC, p.id"),
        PRECO("p.valor_diaria ASC, proximo_livre ASC NULLS LAST, p.id"),
        EXPERIENCIA("p.experiencia_anos DESC, proximo_livre ASC NULLS LAST, p.id"),
        /** RF09: maior nota antes; quem não tem histórico (nota nula) vai para o fim, sem nota inventada. */
        AVALIACAO("p.nota_media DESC NULLS LAST, p.total_avaliacoes DESC, proximo_livre ASC NULLS LAST, p.id");

        private final String sql;

        Ordem(String sql) {
            this.sql = sql;
        }
    }

    /** Filtros já validados; {@code inicio}/{@code fim} é a janela dos dias livres. */
    record Filtro(
            String profissao,
            String servico,
            Integer cidade,
            LocalDate dia,
            Dinheiro valorMaximo,
            Integer experienciaMinima,
            boolean meiaDiaria,
            String ferramentas,
            Ordem ordem,
            int limite,
            long deslocamento,
            LocalDate inicio,
            LocalDate fim) {}

    /** Decisão de 10/12: os serviços em que o profissional se diz especialista, na ordem que ele escolheu. */
    private static final String ESPECIALIDADES = """
            ARRAY(SELECT s.nome FROM profissional_especialidade pe JOIN servico s ON s.id = pe.servico_id
                   WHERE pe.profissional_id = p.id AND s.ativo ORDER BY pe.ordem)""";

    record Linha(
            UUID id,
            String nome,
            String profissao,
            List<String> outras,
            Dinheiro valorDiaria,
            Dinheiro valorMeiaDiaria,
            int experienciaAnos,
            BuscaResposta.Cidade cidade,
            BigDecimal distanciaKm,
            LocalDate proximoLivre,
            boolean selo,
            int totalAvaliacoes,
            BigDecimal notaMedia,
            List<String> especialidades) {}

    record Dados(
            UUID id,
            String nome,
            String profissao,
            List<String> outras,
            int experienciaAnos,
            String ferramentas,
            String horario,
            Dinheiro valorDiaria,
            Dinheiro valorMeiaDiaria,
            BuscaResposta.Cidade cidade,
            int raioKm,
            List<String> frases,
            String bio,
            boolean selo,
            int totalAvaliacoes,
            BigDecimal notaMedia) {}

    record FotoGuardada(UUID id, String servico, String legenda, String chave) {}

    private static final String OUTRAS_PROFISSOES = """
            ARRAY(SELECT o.codigo FROM profissional_profissao pp JOIN profissao o ON o.id = pp.profissao_id
                   WHERE pp.profissional_id = p.id AND o.ativa ORDER BY o.ordem, o.codigo)""";

    /** Dias da janela como date + n (sem timestamptz: não depende do fuso da sessão). */
    private static final String DIAS_DA_JANELA =
            "(SELECT CAST(:inicio AS date) + n AS dia FROM generate_series(0, CAST(:fim AS date) - CAST(:inicio AS"
                    + " date)) AS n) AS janela";

    private static final String PROXIMO_LIVRE =
            "(SELECT min(janela.dia) FROM " + DIAS_DA_JANELA + " WHERE " + livre("p.id", "janela.dia") + ")";

    private final NamedParameterJdbcTemplate jdbc;

    BuscaDeProfissionais(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Livre no dia {@code dia} (expressão SQL de uma data) para o profissional {@code id} (expressão SQL). */
    private static String livre(String id, String dia) {
        return """
                (EXISTS (SELECT 1 FROM disponibilidade_semanal ds
                          WHERE ds.profissional_id = %1$s AND ds.dia_semana = EXTRACT(DOW FROM %2$s)::smallint)
                 AND NOT EXISTS (SELECT 1 FROM bloqueio_agenda b WHERE b.profissional_id = %1$s AND b.data = %2$s)
                 AND NOT EXISTS (SELECT 1 FROM diaria d WHERE d.profissional_id = %1$s AND d.data = %2$s
                                    AND d.status NOT IN ('cancelada', 'reembolsada')))""".formatted(id, dia);
    }

    /**
     * Teto de tempo das consultas da transação aberta ({@code SET LOCAL}: some no fim dela); passou =
     * {@code QueryTimeoutException}.
     */
    void limitarTempo(Duration maximo) {
        jdbc.getJdbcTemplate().execute("SET LOCAL statement_timeout = " + maximo.toMillis());
    }

    List<Linha> buscar(Filtro filtro) {
        MapSqlParameterSource parametros = new MapSqlParameterSource()
                .addValue("inicio", filtro.inicio())
                .addValue("fim", filtro.fim())
                .addValue("limite", filtro.limite())
                .addValue("deslocamento", filtro.deslocamento());
        StringBuilder sql = new StringBuilder("SELECT p.id, u.nome, pr.codigo AS profissao, p.valor_diaria,"
                        + " p.valor_meia_diaria, p.experiencia_anos, cb.codigo_ibge, cb.nome AS cidade_nome, cb.uf,"
                        + " p.nr10_status = 'verificado' AS selo, p.total_avaliacoes, p.nota_media, ")
                .append(OUTRAS_PROFISSOES)
                .append(" AS outras, ")
                .append(ESPECIALIDADES)
                .append(" AS especialidades, ")
                .append(PROXIMO_LIVRE)
                .append(" AS proximo_livre, ");
        if (filtro.cidade() != null) {
            sql.append("fn_distancia_km(cb.latitude, cb.longitude, alvo.latitude, alvo.longitude) AS distancia_km");
        } else {
            sql.append("CAST(NULL AS numeric) AS distancia_km");
        }
        sql.append(" ").append("""
                 FROM profissional p
                 JOIN usuario u ON u.id = p.usuario_id AND u.status = 'ativo'
                 JOIN profissao pr ON pr.id = p.profissao_principal_id AND pr.ativa
                 JOIN cidade cb ON cb.id = p.cidade_base_id""");
        if (filtro.cidade() != null) {
            sql.append(" JOIN cidade alvo ON alvo.codigo_ibge = :cidade AND alvo.ativa");
            parametros.addValue("cidade", filtro.cidade());
        }
        sql.append(" WHERE p.status = 'ativo'");
        if (filtro.cidade() != null) {
            sql.append(" AND (fn_distancia_km(cb.latitude, cb.longitude, alvo.latitude, alvo.longitude) <= p.raio_km"
                    + " OR EXISTS (SELECT 1 FROM profissional_cidade pc"
                    + " WHERE pc.profissional_id = p.id AND pc.cidade_id = alvo.id))");
        }
        if (filtro.profissao() != null) {
            sql.append(" AND (pr.codigo = :profissao OR EXISTS (SELECT 1 FROM profissional_profissao pp"
                    + " JOIN profissao o ON o.id = pp.profissao_id"
                    + " WHERE pp.profissional_id = p.id AND o.codigo = :profissao))");
            parametros.addValue("profissao", filtro.profissao());
        }
        if (filtro.servico() != null) {
            sql.append(" AND EXISTS (SELECT 1 FROM profissional_servico ps JOIN servico s ON s.id = ps.servico_id"
                    + " WHERE ps.profissional_id = p.id AND s.ativo"
                    + " AND lower(f_sem_acento(s.nome)) = lower(f_sem_acento(:servico)))");
            parametros.addValue("servico", filtro.servico());
        }
        if (filtro.valorMaximo() != null) {
            sql.append(" AND p.valor_diaria <= :valorMaximo");
            parametros.addValue("valorMaximo", filtro.valorMaximo().valor());
        }
        if (filtro.experienciaMinima() != null) {
            sql.append(" AND p.experiencia_anos >= :experiencia");
            parametros.addValue("experiencia", filtro.experienciaMinima());
        }
        if (filtro.meiaDiaria()) {
            sql.append(" AND p.aceita_meia_diaria");
        }
        if ("sim".equals(filtro.ferramentas())) {
            sql.append(" AND p.ferramentas = 'sim'");
        } else if ("parte".equals(filtro.ferramentas())) {
            sql.append(" AND p.ferramentas IN ('sim', 'parte')");
        }
        if (filtro.dia() != null) {
            sql.append(" AND ").append(livre("p.id", "CAST(:dia AS date)"));
            parametros.addValue("dia", filtro.dia());
        }
        sql.append(" ORDER BY ");
        if (filtro.servico() != null) {
            // decisão de 10/12: filtrando por um serviço, quem se diz especialista nele vem primeiro
            sql.append("EXISTS (SELECT 1 FROM profissional_especialidade pe JOIN servico se ON se.id = pe.servico_id"
                    + " WHERE pe.profissional_id = p.id AND se.ativo"
                    + " AND lower(f_sem_acento(se.nome)) = lower(f_sem_acento(:servico))) DESC, ");
        }
        sql.append(filtro.ordem().sql).append(" LIMIT :limite OFFSET :deslocamento");
        return jdbc.query(
                sql.toString(),
                parametros,
                (linha, n) -> new Linha(
                        linha.getObject("id", UUID.class),
                        linha.getString("nome"),
                        linha.getString("profissao"),
                        textos(linha.getArray("outras")),
                        new Dinheiro(linha.getBigDecimal("valor_diaria")),
                        dinheiroOuNulo(linha.getBigDecimal("valor_meia_diaria")),
                        linha.getInt("experiencia_anos"),
                        cidade(linha),
                        linha.getBigDecimal("distancia_km"),
                        linha.getObject("proximo_livre", LocalDate.class),
                        linha.getBoolean("selo"),
                        linha.getInt("total_avaliacoes"),
                        linha.getBigDecimal("nota_media"),
                        textos(linha.getArray("especialidades"))));
    }

    /** Especialidades do perfil público (decisão de 10/12): serviço, anos e frase, na ordem escolhida. */
    List<BuscaResposta.Especialidade> especialidades(UUID id) {
        return jdbc.query(
                """
                SELECT s.nome, pe.anos, pe.frase
                  FROM profissional_especialidade pe JOIN servico s ON s.id = pe.servico_id AND s.ativo
                 WHERE pe.profissional_id = :id
                 ORDER BY pe.ordem""",
                new MapSqlParameterSource("id", id),
                (linha, n) -> new BuscaResposta.Especialidade(
                        linha.getString("nome"), linha.getInt("anos"), linha.getString("frase")));
    }

    /**
     * As avaliações mais recentes que clientes deram ao profissional (só as visíveis; RN22). O autor sai só com o
     * nome, para virar "Primeiro S."; conta anonimizada (nome nulo) sai como "Cliente".
     */
    List<BuscaResposta.Comentario> recentes(UUID perfil, int quantas) {
        return jdbc.query(
                """
                SELECT a.nota, a.comentario, a.criado_em, u.nome
                  FROM avaliacao a
                  JOIN profissional p ON p.usuario_id = a.avaliado_id
                  JOIN usuario u ON u.id = a.autor_id
                 WHERE p.id = :perfil AND a.papel_autor = 'cliente' AND a.visivel
                 ORDER BY a.criado_em DESC, a.id
                 LIMIT :quantas
                """,
                new MapSqlParameterSource("perfil", perfil).addValue("quantas", quantas),
                (linha, n) -> new BuscaResposta.Comentario(
                        linha.getInt("nota"),
                        linha.getString("comentario"),
                        linha.getString("nome") == null ? "Cliente" : NomeDeExibicao.de(linha.getString("nome")),
                        linha.getTimestamp("criado_em").toInstant()));
    }

    /** Só de perfil ativo e conta ativa; senão vazio (o perfil responde 404 igual a inexistente). */
    Optional<Dados> dados(UUID id) {
        String sql = "SELECT p.id, u.nome, pr.codigo AS profissao, p.experiencia_anos, p.ferramentas, p.horario,"
                + " p.valor_diaria, p.valor_meia_diaria, cb.codigo_ibge, cb.nome AS cidade_nome, cb.uf, p.raio_km,"
                + " p.frases, p.bio, p.nr10_status = 'verificado' AS selo, p.total_avaliacoes, p.nota_media, "
                + OUTRAS_PROFISSOES + " AS outras "
                + """
                   FROM profissional p
                   JOIN usuario u ON u.id = p.usuario_id AND u.status = 'ativo'
                   JOIN profissao pr ON pr.id = p.profissao_principal_id AND pr.ativa
                   JOIN cidade cb ON cb.id = p.cidade_base_id
                  WHERE p.id = :id AND p.status = 'ativo'""";
        return jdbc
                .query(
                        sql,
                        new MapSqlParameterSource("id", id),
                        (linha, n) -> new Dados(
                                linha.getObject("id", UUID.class),
                                linha.getString("nome"),
                                linha.getString("profissao"),
                                textos(linha.getArray("outras")),
                                linha.getInt("experiencia_anos"),
                                linha.getString("ferramentas"),
                                linha.getString("horario"),
                                new Dinheiro(linha.getBigDecimal("valor_diaria")),
                                dinheiroOuNulo(linha.getBigDecimal("valor_meia_diaria")),
                                cidade(linha),
                                linha.getInt("raio_km"),
                                textos(linha.getArray("frases")),
                                linha.getString("bio"),
                                linha.getBoolean("selo"),
                                linha.getInt("total_avaliacoes"),
                                linha.getBigDecimal("nota_media")))
                .stream()
                .findFirst();
    }

    /** Serviços do perfil: os da profissão principal primeiro, na ordem do catálogo. */
    List<BuscaResposta.Servico> servicos(UUID id) {
        return jdbc.query(
                """
                SELECT o.codigo, s.nome
                  FROM profissional_servico ps
                  JOIN servico s ON s.id = ps.servico_id AND s.ativo
                  JOIN profissao o ON o.id = s.profissao_id
                  JOIN profissional p ON p.id = ps.profissional_id
                 WHERE ps.profissional_id = :id
                 ORDER BY (o.id = p.profissao_principal_id) DESC, o.ordem, s.ordem, s.nome""",
                new MapSqlParameterSource("id", id),
                (linha, n) -> new BuscaResposta.Servico(linha.getString("codigo"), linha.getString("nome")));
    }

    List<BuscaResposta.Cidade> outrasCidades(UUID id) {
        return jdbc.query("""
                SELECT c.codigo_ibge, c.nome AS cidade_nome, c.uf
                  FROM profissional_cidade pc JOIN cidade c ON c.id = pc.cidade_id AND c.ativa
                 WHERE pc.profissional_id = :id
                 ORDER BY c.uf, f_sem_acento(c.nome)""", new MapSqlParameterSource("id", id), (linha, n) -> cidade(linha));
    }

    List<Integer> diasDaSemana(UUID id) {
        return jdbc.queryForList(
                "SELECT dia_semana FROM disponibilidade_semanal WHERE profissional_id = :id ORDER BY dia_semana",
                new MapSqlParameterSource("id", id),
                Integer.class);
    }

    List<LocalDate> diasLivres(UUID id, LocalDate inicio, LocalDate fim) {
        return jdbc.queryForList(
                "SELECT janela.dia FROM " + DIAS_DA_JANELA + " WHERE " + livre("CAST(:id AS uuid)", "janela.dia")
                        + " ORDER BY 1",
                new MapSqlParameterSource("id", id).addValue("inicio", inicio).addValue("fim", fim),
                LocalDate.class);
    }

    List<FotoGuardada> fotos(UUID id, int maximo) {
        return jdbc.query(
                """
                SELECT f.id, s.nome AS servico, f.legenda, f.chave_arquivo
                  FROM foto_portfolio f LEFT JOIN servico s ON s.id = f.servico_id
                 WHERE f.profissional_id = :id AND f.visivel
                 ORDER BY f.ordem, f.id
                 LIMIT :maximo""",
                new MapSqlParameterSource("id", id).addValue("maximo", maximo),
                (linha, n) -> new FotoGuardada(
                        linha.getObject("id", UUID.class),
                        linha.getString("servico"),
                        linha.getString("legenda"),
                        linha.getString("chave_arquivo")));
    }

    private static BuscaResposta.Cidade cidade(ResultSet linha) throws SQLException {
        return new BuscaResposta.Cidade(
                linha.getInt("codigo_ibge"), linha.getString("cidade_nome"), linha.getString("uf"));
    }

    private static Dinheiro dinheiroOuNulo(BigDecimal valor) {
        return valor == null ? null : new Dinheiro(valor);
    }

    private static List<String> textos(Array array) throws SQLException {
        return array == null ? List.of() : List.copyOf(Arrays.asList((String[]) array.getArray()));
    }
}
