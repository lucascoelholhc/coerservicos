package br.com.coe.servicos.config;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Function;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.sql.init.dependency.DependsOnDatabaseInitialization;
import org.springframework.stereotype.Service;

import br.com.coe.servicos.compartilhado.dinheiro.Dinheiro;
import br.com.coe.servicos.compartilhado.dinheiro.Percentual;
import br.com.coe.servicos.compartilhado.dinheiro.TaxaPagaPor;

/**
 * Parâmetros de negócio em vigor (CORE-12), lidos da tabela {@code configuracao} e já tipados.
 * Nunca fixe esses valores no código.
 *
 * <ul>
 *   <li>Na subida, carrega e valida todas as chaves: se faltar uma ou houver valor inválido, a
 *       aplicação não sobe e diz qual (fail fast).
 *   <li>Depois, os valores ficam guardados por 60 s (contados pelo {@link Clock}). Se a releitura
 *       falhar, mantém os últimos válidos, registra o erro e só tenta de novo no próximo prazo.
 *   <li>Para um cálculo que usa mais de um parâmetro (ex.: comissão e quem paga), use
 *       {@link #parametros()}: todos vêm do mesmo snapshot.
 *   <li>{@link #invalidarCache()} força a releitura, por exemplo depois de o admin mudar um parâmetro.
 * </ul>
 */
@Service
@DependsOnDatabaseInitialization
public class ConfiguracaoNegocio {

    static final Duration VALIDADE_DO_CACHE = Duration.ofSeconds(60);

    private static final Logger LOG = LoggerFactory.getLogger(ConfiguracaoNegocio.class);
    private static final int LIMITE_LC150_MAXIMO = 2;
    private static final Percentual TETO_COMISSAO = Percentual.de("0.30");
    private static final Dinheiro TETO_TAXA_EM_REAIS = Dinheiro.de("100.00");
    private static final Percentual TETO_TAXA_PERCENTUAL = Percentual.de("0.20");

    /** Os parâmetros em vigor num instante, todos de uma mesma leitura. */
    public record Parametros(
            Percentual comissao,
            TaxaPagaPor taxaPagaPor,
            Duration autoLiberacao,
            Duration prazoDisputa,
            int limiteDiaristaJanela7Dias,
            int tentativasAntesAnalise,
            Duration meiaDiariaMaxima,
            Duration expiracaoPagamento,
            String versaoTermos,
            Dinheiro diariaMinima,
            Dinheiro meiaDiariaMinima,
            int sobreMinimoCaracteres,
            int faltasAlerta,
            Duration faltasJanela,
            TaxasDoGateway taxasDoGateway,
            int pedidosAbertosMaximo) {}

    /**
     * RN34d: o que o gateway cobra da COE (despesa da COE no livro-caixa, nunca descontada do profissional). Zero
     * enquanto o comercial do Asaas não confirma os valores.
     */
    public record TaxasDoGateway(
            Dinheiro pix, Percentual cartaoPercentual, Dinheiro cartaoFixa, Dinheiro transferencia) {}

    private record Snapshot(Parametros parametros, Instant lidoEm, long geracao) {}

    private final FonteConfiguracao fonte;
    private final Clock clock;
    private final Object trava = new Object();
    private final AtomicLong geracao = new AtomicLong();
    private volatile Snapshot atual;

    public ConfiguracaoNegocio(FonteConfiguracao fonte, Clock clock) {
        this.fonte = fonte;
        this.clock = clock;
        this.atual = new Snapshot(carregar(), clock.instant(), geracao.get());
    }

    /** Todos os parâmetros de uma mesma leitura. Use quando o cálculo depende de mais de um. */
    public Parametros parametros() {
        Snapshot snapshot = atual;
        if (valido(snapshot, clock.instant())) {
            return snapshot.parametros();
        }
        synchronized (trava) {
            Instant agora = clock.instant();
            snapshot = atual;
            if (valido(snapshot, agora)) {
                return snapshot.parametros();
            }
            long geracaoDaLeitura = geracao.get();
            try {
                atual = new Snapshot(carregar(), agora, geracaoDaLeitura);
            } catch (RuntimeException erro) {
                LOG.error(
                        "Não foi possível reler a configuração de negócio; mantendo os últimos valores válidos", erro);
                atual = new Snapshot(snapshot.parametros(), agora, geracaoDaLeitura);
            }
            return atual.parametros();
        }
    }

    /** Comissão da COE sobre cada diária (RN31). */
    public Percentual comissao() {
        return parametros().comissao();
    }

    /** Quem paga a comissão (PA05: o cliente). */
    public TaxaPagaPor taxaPagaPor() {
        return parametros().taxaPagaPor();
    }

    /** Tempo sem resposta do cliente, a partir do "Terminei o dia", até liberar sozinha (RN38). */
    public Duration autoLiberacao() {
        return parametros().autoLiberacao();
    }

    /** Prazo da equipe para decidir uma disputa (RN44). */
    public Duration prazoDisputa() {
        return parametros().prazoDisputa();
    }

    /** Máximo de diárias da mesma diarista com o mesmo cliente em qualquer janela de 7 dias (RN51). */
    public int limiteDiaristaJanela7Dias() {
        return parametros().limiteDiaristaJanela7Dias();
    }

    /** Tentativas de passar contato antes de a conta ir para análise (RN49). */
    public int tentativasAntesAnalise() {
        return parametros().tentativasAntesAnalise();
    }

    /** Duração máxima da meia diária (PA10). */
    public Duration meiaDiariaMaxima() {
        return parametros().meiaDiariaMaxima();
    }

    /** Tempo para pagar antes de o pedido expirar (RN32). */
    public Duration expiracaoPagamento() {
        return parametros().expiracaoPagamento();
    }

    /** Versão vigente dos termos de uso e privacidade (RNF18). */
    public String versaoTermos() {
        return parametros().versaoTermos();
    }

    /** Descarta os valores guardados: a próxima leitura vai ao banco, mesmo que uma leitura esteja em curso. */
    /** Valor mínimo da diária do profissional (RN09). */
    /** RN34d: as taxas do gateway vigentes (despesa da COE). */
    public TaxasDoGateway taxasDoGateway() {
        return parametros().taxasDoGateway();
    }

    public Dinheiro diariaMinima() {
        return parametros().diariaMinima();
    }

    /** Valor mínimo da meia diária (RN09); ela também precisa ser menor que a diária. */
    public Dinheiro meiaDiariaMinima() {
        return parametros().meiaDiariaMinima();
    }

    /** Tamanho mínimo do "Sobre você" (RN10). */
    public int sobreMinimoCaracteres() {
        return parametros().sobreMinimoCaracteres();
    }

    /** RN44d: faltas na janela que acendem o alerta do profissional. */
    public int faltasAlerta() {
        return parametros().faltasAlerta();
    }

    /** Decisão de 10/12: pedidos esperando pagamento que um cliente pode ter abertos ao mesmo tempo. */
    public int pedidosAbertosMaximo() {
        return parametros().pedidosAbertosMaximo();
    }

    /** RN44d: a janela para contar as faltas. */
    public Duration faltasJanela() {
        return parametros().faltasJanela();
    }

    public void invalidarCache() {
        geracao.incrementAndGet();
    }

    /** Válido se for da geração atual e lido há menos de 60 s (relógio que voltou no tempo também invalida). */
    private boolean valido(Snapshot snapshot, Instant agora) {
        return snapshot.geracao() == geracao.get()
                && !agora.isBefore(snapshot.lidoEm())
                && agora.isBefore(snapshot.lidoEm().plus(VALIDADE_DO_CACHE));
    }

    private Parametros carregar() {
        return montar(fonte.lerVigentes());
    }

    /**
     * Confere um conjunto de valores com a mesma regra da subida (DOM-11: o admin só grava o que a aplicação aceitaria
     * ler). Inválido lança {@link IllegalStateException} com a chave, o valor e o motivo (nenhum dado pessoal).
     */
    public static void validar(Map<String, String> brutos) {
        montar(brutos);
    }

    private static Parametros montar(Map<String, String> brutos) {
        return new Parametros(
                ler(brutos, ChaveConfiguracao.COMISSAO, ConfiguracaoNegocio::comissao),
                ler(brutos, ChaveConfiguracao.TAXA_PAGA_POR, TaxaPagaPor::deCodigo),
                ler(brutos, ChaveConfiguracao.AUTO_LIBERA_HORAS, texto -> Duration.ofHours(ate(texto, 720))),
                ler(brutos, ChaveConfiguracao.PRAZO_DISPUTA_HORAS, texto -> Duration.ofHours(ate(texto, 720))),
                ler(brutos, ChaveConfiguracao.LIMITE_DOMESTICO_SEMANA, ConfiguracaoNegocio::limiteLc150),
                ler(brutos, ChaveConfiguracao.TENTATIVAS_ANTES_ANALISE, texto -> ate(texto, 100)),
                ler(brutos, ChaveConfiguracao.MEIA_DIARIA_HORAS, texto -> Duration.ofHours(ate(texto, 24))),
                ler(
                        brutos,
                        ChaveConfiguracao.PAGAMENTO_EXPIRA_MINUTOS,
                        texto -> Duration.ofMinutes(ate(texto, 10_080))),
                ler(brutos, ChaveConfiguracao.VERSAO_TERMOS, ConfiguracaoNegocio::naoVazio),
                ler(brutos, ChaveConfiguracao.DIARIA_MINIMA, ConfiguracaoNegocio::dinheiroPositivo),
                ler(brutos, ChaveConfiguracao.MEIA_DIARIA_MINIMA, ConfiguracaoNegocio::dinheiroPositivo),
                ler(brutos, ChaveConfiguracao.SOBRE_MINIMO_CARACTERES, texto -> ate(texto, 300)),
                ler(brutos, ChaveConfiguracao.FALTAS_ALERTA, texto -> ate(texto, 100)),
                ler(brutos, ChaveConfiguracao.FALTAS_JANELA_DIAS, texto -> Duration.ofDays(ate(texto, 365))),
                new TaxasDoGateway(
                        ler(brutos, ChaveConfiguracao.TAXA_GATEWAY_PIX, ConfiguracaoNegocio::taxaEmReais),
                        ler(
                                brutos,
                                ChaveConfiguracao.TAXA_GATEWAY_CARTAO_PERCENTUAL,
                                ConfiguracaoNegocio::taxaPercentual),
                        ler(brutos, ChaveConfiguracao.TAXA_GATEWAY_CARTAO_FIXA, ConfiguracaoNegocio::taxaEmReais),
                        ler(brutos, ChaveConfiguracao.TAXA_GATEWAY_TRANSFERENCIA, ConfiguracaoNegocio::taxaEmReais)),
                ler(brutos, ChaveConfiguracao.PEDIDOS_ABERTOS_MAXIMO, texto -> ate(texto, 50)));
    }

    /** Comissão até o teto de 30% (RN31); o banco tem o mesmo CHECK (V12). */
    private static Percentual comissao(String texto) {
        Percentual comissao = Percentual.de(texto);
        if (comissao.valor().compareTo(TETO_COMISSAO.valor()) > 0) {
            throw new IllegalArgumentException("não pode passar de 30% (RN31)");
        }
        return comissao;
    }

    /** Taxa em reais: zero ou mais, com teto (nenhuma taxa de gateway passa de R$ 100). */
    private static Dinheiro taxaEmReais(String texto) {
        Dinheiro valor = Dinheiro.de(texto);
        if (valor.compareTo(Dinheiro.ZERO) < 0 || valor.compareTo(TETO_TAXA_EM_REAIS) > 0) {
            throw new IllegalArgumentException("precisa ficar entre 0,00 e 100,00");
        }
        return valor;
    }

    /** Taxa percentual: de 0% a 20%. */
    private static Percentual taxaPercentual(String texto) {
        Percentual valor = Percentual.de(texto);
        if (valor.valor().signum() < 0 || valor.valor().compareTo(TETO_TAXA_PERCENTUAL.valor()) > 0) {
            throw new IllegalArgumentException("precisa ficar entre 0% e 20%");
        }
        return valor;
    }

    private static Dinheiro dinheiroPositivo(String texto) {
        Dinheiro valor = Dinheiro.de(texto);
        if (valor.compareTo(Dinheiro.ZERO) <= 0) {
            throw new IllegalArgumentException("precisa ser maior que zero");
        }
        return valor;
    }

    private static int positivo(String texto) {
        int valor = Integer.parseInt(texto);
        if (valor <= 0) {
            throw new IllegalArgumentException("precisa ser maior que zero");
        }
        return valor;
    }

    /** Inteiro positivo com teto (horas, dias e minutos somados a datas nunca estouram; DOM-11). */
    private static int ate(String texto, int teto) {
        int valor = positivo(texto);
        if (valor > teto) {
            throw new IllegalArgumentException("não pode passar de " + teto);
        }
        return valor;
    }

    private static int limiteLc150(String texto) {
        int valor = positivo(texto);
        if (valor > LIMITE_LC150_MAXIMO) {
            throw new IllegalArgumentException("não pode passar de " + LIMITE_LC150_MAXIMO + " (RN52)");
        }
        return valor;
    }

    private static String naoVazio(String texto) {
        if (texto.isBlank()) {
            throw new IllegalArgumentException("não pode ser vazio");
        }
        return texto;
    }

    private static <T> T ler(Map<String, String> brutos, ChaveConfiguracao chave, Function<String, T> conversor) {
        String texto = brutos.get(chave.name());
        if (texto == null) {
            throw new IllegalStateException(
                    "Configuração de negócio incompleta: falta a chave " + chave.name() + " na tabela configuracao");
        }
        try {
            return conversor.apply(texto);
        } catch (RuntimeException erro) {
            throw new IllegalStateException(
                    "Configuração de negócio inválida: chave " + chave.name() + " = '" + texto + "' ("
                            + erro.getMessage() + ")",
                    erro);
        }
    }
}
