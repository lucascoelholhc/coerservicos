package br.com.coe.servicos.admin;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Visão geral do painel da equipe (FE-07, 10/12): o que "precisa da sua atenção" e alguns números, só contagens
 * (nenhum dado pessoal). Uma consulta só, de leitura.
 */
@RestController
class VisaoGeralController {

    record VisaoGeral(
            long verificacoesPendentes,
            long fotosPendentes,
            long reclamacoesAbertas,
            long reclamacoesVencidas,
            long denunciasAbertas,
            long contasEmAnalise,
            long alertasFinanceiros,
            long profissionaisAtivos,
            long contratosPagos) {}

    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;

    VisaoGeralController(NamedParameterJdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @GetMapping("/api/admin/visao-geral")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    VisaoGeral visaoGeral() {
        return jdbc.queryForObject(
                """
                SELECT
                  (SELECT count(*) FROM profissional WHERE status = 'em_analise') AS verificacoes,
                  (SELECT count(DISTINCT profissional_id) FROM foto_portfolio WHERE pendente) AS fotos,
                  (SELECT count(*) FROM disputa WHERE status IN ('aberta','em_analise')) AS reclamacoes,
                  (SELECT count(*) FROM disputa WHERE status IN ('aberta','em_analise') AND prazo_decisao_em < :agora)
                      AS vencidas,
                  (SELECT count(*) FROM denuncia WHERE status IN ('aberta','em_analise')) AS denuncias,
                  (SELECT count(*) FROM usuario WHERE status = 'em_analise') AS contas,
                  (SELECT count(*) FROM alerta_financeiro WHERE resolvido_em IS NULL) AS alertas,
                  (SELECT count(*) FROM profissional WHERE status = 'ativo') AS ativos,
                  (SELECT count(*) FROM contrato WHERE pago_em IS NOT NULL) AS pagos
                """,
                new MapSqlParameterSource("agora", OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC)),
                (linha, n) -> new VisaoGeral(
                        linha.getLong("verificacoes"),
                        linha.getLong("fotos"),
                        linha.getLong("reclamacoes"),
                        linha.getLong("vencidas"),
                        linha.getLong("denuncias"),
                        linha.getLong("contas"),
                        linha.getLong("alertas"),
                        linha.getLong("ativos"),
                        linha.getLong("pagos")));
    }
}
