import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router';

import {
  buscarReclamacaoDaEquipe,
  buscarVisaoGeral,
  type ContaNoPainel,
  decidirReclamacao,
  listarContas,
  listarProfissionais,
  listarReclamacoes,
  type ProfissionalNoPainel,
  reativarConta,
  reativarProfissional,
  suspenderConta,
  suspenderProfissional,
  type VisaoGeral as Numeros,
} from '../../api/painelDaEquipe';
import type { Reclamacao } from '../../api/tipos';
import { enderecoSeguro } from '../../api/urlAssinada';
import { useRecurso } from '../../api/useRecurso';
import { CAMINHOS, caminhoDaReclamacaoDaEquipe } from '../../caminhos';
import { Botao } from '../../componentes/Botao/Botao';
import { CampoTexto } from '../../componentes/CampoTexto/CampoTexto';
import { CampoTextoLongo } from '../../componentes/CampoTextoLongo/CampoTextoLongo';
import { FalhaAoCarregar } from '../../componentes/FalhaAoCarregar/FalhaAoCarregar';
import { Nota } from '../../componentes/Nota/Nota';
import { Opcoes } from '../../componentes/Opcoes/Opcoes';
import { formatarDiaEHora, formatarDiaLongo } from '../../formatacao/datas';
import { formatarReais } from '../../formatacao/dinheiro';
import { useTitulo } from '../../layout/titulo';
import { umaSo } from '../cadastro/etapas/comum';
import { useEnvioUnico } from '../conta/useEnvioUnico';
import { MOTIVOS } from '../reclamacao/textos';
import estilos from './Admin.module.css';

function Topo({ titulo }: { titulo: string }) {
  return (
    <header className={estilos.topo}>
      <p className={estilos.chamada}>
        <Link to={CAMINHOS.admin}>Equipe COE</Link>
      </p>
      <h1>{titulo}</h1>
    </header>
  );
}

const ATENCAO: readonly {
  chave: keyof Numeros;
  texto: string;
  para: string;
}[] = [
  {
    chave: 'reclamacoesVencidas',
    texto: 'Reclamações que passaram do prazo de decisão',
    para: CAMINHOS.adminReclamacoes,
  },
  {
    chave: 'reclamacoesAbertas',
    texto: 'Reclamações esperando decisão',
    para: CAMINHOS.adminReclamacoes,
  },
  {
    chave: 'verificacoesPendentes',
    texto: 'Cadastros para verificar',
    para: CAMINHOS.adminVerificacao,
  },
  {
    chave: 'fotosPendentes',
    texto: 'Perfis com foto nova para conferir',
    para: CAMINHOS.adminFotos,
  },
  {
    chave: 'contasEmAnalise',
    texto: 'Contas em análise (tentativas de contato)',
    para: `${CAMINHOS.adminContas}?status=em_analise`,
  },
  {
    chave: 'alertasFinanceiros',
    texto: 'Alertas no financeiro',
    para: CAMINHOS.adminFinanceiro,
  },
  {
    chave: 'denunciasAbertas',
    texto: 'Denúncias abertas',
    para: CAMINHOS.adminContas,
  },
];

/** Visão geral do painel (protótipo ADM.inicio): o que precisa da atenção da equipe e alguns números. */
export function VisaoGeral() {
  useTitulo('Painel da equipe');
  const recurso = useRecurso(buscarVisaoGeral);
  return (
    <section className={`largura ${estilos.pagina}`}>
      <Topo titulo="Painel da equipe" />
      {recurso.situacao === 'carregando' && <p role="status">Carregando…</p>}
      {recurso.situacao === 'erro' && <FalhaAoCarregar erro={recurso.erro} aoTentarDeNovo={recurso.tentarDeNovo} />}
      {recurso.situacao === 'pronto' && <Atencao numeros={recurso.dados} />}
      <nav aria-label="Seções do painel" className={estilos.bloco}>
        <h2>Seções</h2>
        <ul>
          <li>
            <Link to={CAMINHOS.adminReclamacoes}>Reclamações</Link>
          </li>
          <li>
            <Link to={CAMINHOS.adminVerificacao}>Verificação de cadastros</Link>
          </li>
          <li>
            <Link to={CAMINHOS.adminFotos}>Fotos novas</Link>
          </li>
          <li>
            <Link to={CAMINHOS.adminProfissionais}>Profissionais</Link>
          </li>
          <li>
            <Link to={CAMINHOS.adminContas}>Contas</Link>
          </li>
          <li>
            <Link to={CAMINHOS.adminFinanceiro}>Financeiro</Link>
          </li>
          <li>
            <Link to={CAMINHOS.adminConfiguracao}>Configuração</Link>
          </li>
        </ul>
      </nav>
    </section>
  );
}

function Atencao({ numeros }: { numeros: Numeros }) {
  const pendentes = ATENCAO.filter((item) => numeros[item.chave] > 0);
  return (
    <>
      <section className={estilos.bloco} aria-labelledby="titulo-atencao">
        <h2 id="titulo-atencao">Precisa da sua atenção</h2>
        {pendentes.length === 0 ? (
          <p className={estilos.apagado}>Nada pendente agora.</p>
        ) : (
          <ul>
            {pendentes.map((item) => (
              <li key={item.chave}>
                <Link to={item.para}>
                  {item.texto}: <b>{numeros[item.chave]}</b>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className={estilos.apagado}>
        {numeros.profissionaisAtivos} profissionais ativos · {numeros.contratosPagos} contratos pagos
      </p>
    </>
  );
}

/** Reclamações em aberto, pelo prazo de decisão (DOM-09). */
export function FilaDeReclamacoes() {
  useTitulo('Reclamações');
  const buscar = useCallback((sinal: AbortSignal) => listarReclamacoes(0, sinal), []);
  const recurso = useRecurso(buscar, (dados) => dados.itens.length === 0);
  return (
    <section className={`largura ${estilos.pagina}`}>
      <Topo titulo="Reclamações para decidir" />
      {recurso.situacao === 'carregando' && <p role="status">Carregando…</p>}
      {recurso.situacao === 'erro' && <FalhaAoCarregar erro={recurso.erro} aoTentarDeNovo={recurso.tentarDeNovo} />}
      {recurso.situacao === 'vazio' && <p className={estilos.vazio}>Nenhuma reclamação esperando decisão.</p>}
      {recurso.situacao === 'pronto' && (
        <ul className={estilos.cartoes}>
          {recurso.dados.itens.map((item) => (
            <li key={item.id} className={estilos.cartao}>
              <h2>
                <Link to={caminhoDaReclamacaoDaEquipe(item.id)}>
                  {item.cliente} × {item.profissional}
                </Link>
              </h2>
              <p>
                Dia {formatarDiaLongo(item.data)} · {MOTIVOS[item.motivo]}
              </p>
              <p className={estilos.apagado}>
                Decidir até {formatarDiaEHora(item.prazoDecisaoEm)} ·{' '}
                {item.respondida ? 'profissional respondeu' : 'sem resposta do profissional'}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Uma reclamação: os dois lados, as fotos (por link) e a decisão (libera ou devolve o dia). */
export function ReclamacaoDaEquipe() {
  useTitulo('Decidir reclamação');
  const { id = '' } = useParams();
  const buscar = useCallback((sinal: AbortSignal) => buscarReclamacaoDaEquipe(id, sinal), [id]);
  const recurso = useRecurso(buscar, undefined, id);
  const [decidida, setDecidida] = useState<Reclamacao | null>(null);
  const dados = decidida ?? (recurso.situacao === 'pronto' ? recurso.dados : null);
  return (
    <section className={`largura ${estilos.pagina}`}>
      <Topo titulo="Reclamação" />
      {recurso.situacao === 'carregando' && <p role="status">Carregando…</p>}
      {recurso.situacao === 'erro' && <FalhaAoCarregar erro={recurso.erro} aoTentarDeNovo={recurso.tentarDeNovo} />}
      {dados && (
        <>
          <div className={estilos.bloco}>
            <p>
              <b>
                {dados.cliente} reclamou de {dados.profissional}
              </b>{' '}
              · dia {formatarDiaLongo(dados.data)} · {MOTIVOS[dados.motivo]}
            </p>
            <p>{dados.descricao}</p>
            <p>
              <b>Resposta do profissional:</b> {dados.respostaProfissional ?? 'ainda não respondeu'}
            </p>
            <p className={estilos.apagado}>Valor do dia (o que volta ao cliente): {formatarReais(dados.valorDoDia)}</p>
            <ul aria-label="Fotos">
              {dados.fotos
                .filter((foto) => enderecoSeguro(foto.url))
                .map((foto, posicao) => (
                  <li key={foto.id}>
                    <a href={foto.url} target="_blank" rel="noreferrer noopener">
                      Abrir foto {posicao + 1} ({foto.doCliente ? 'do cliente' : 'do profissional'})
                    </a>
                  </li>
                ))}
            </ul>
          </div>
          {dados.status === 'aberta' || dados.status === 'em_analise' ? (
            <Decidir id={dados.id} valorDoDia={dados.valorDoDia} aoDecidir={setDecidida} />
          ) : (
            <Nota tipo="ok" anunciar={decidida !== null}>
              Decidida a favor {dados.favor === 'cliente' ? 'do cliente' : 'do profissional'}: {dados.justificativa}
            </Nota>
          )}
        </>
      )}
    </section>
  );
}

function Decidir({
  id,
  valorDoDia,
  aoDecidir,
}: {
  id: string;
  valorDoDia: string;
  aoDecidir: (dados: Reclamacao) => void;
}) {
  const [favor, setFavor] = useState('');
  const [justificativa, setJustificativa] = useState('');
  const [faltas, setFaltas] = useState<{
    favor?: string;
    justificativa?: string;
  }>({});
  const [erro, setErro] = useState<string | null>(null);
  const [conferindo, setConferindo] = useState(false);
  const { enviando, executar } = useEnvioUnico();

  function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    const novas: typeof faltas = {};
    if (favor === '') novas.favor = 'Escolha a decisão.';
    if (justificativa.trim().length < 10) novas.justificativa = 'Explique a decisão (10 letras ou mais).';
    setFaltas(novas);
    if (Object.keys(novas).length > 0) return;
    // mexe em dinheiro e não volta atrás: primeiro um resumo, depois o envio
    if (!conferindo) {
      setConferindo(true);
      return;
    }
    setErro(null);
    void executar(
      async () => aoDecidir(await decidirReclamacao(id, favor as 'cliente' | 'profissional', justificativa)),
      (falha) => setErro(falha.message),
    );
  }

  return (
    <form className={estilos.decisao} onSubmit={enviar} noValidate aria-labelledby="titulo-decidir">
      <h2 id="titulo-decidir">Decisão</h2>
      <Opcoes
        legenda="A favor de quem?"
        nome="favor"
        tipo="unica"
        forma="lista"
        opcoes={[
          {
            valor: 'profissional',
            texto: 'Profissional: libera o valor do dia',
          },
          {
            valor: 'cliente',
            texto: 'Cliente: devolve o que ele pagou pelo dia',
          },
        ]}
        selecionadas={favor === '' ? [] : [favor]}
        aoMudar={umaSo(setFavor)}
        erro={faltas.favor}
      />
      <CampoTextoLongo
        nome="justificativa"
        rotulo="Justificativa (os dois lados recebem)"
        valor={justificativa}
        aoMudar={setJustificativa}
        maxLength={500}
        erro={faltas.justificativa}
      />
      {erro && (
        <Nota tipo="erro" anunciar>
          {erro}
        </Nota>
      )}
      {conferindo ? (
        <>
          <Nota tipo="atencao">
            {favor === 'cliente'
              ? `Devolver ao cliente o que ele pagou por este dia (${formatarReais(valorDoDia)})?`
              : 'Liberar o valor deste dia para o profissional?'}{' '}
            Depois de decidir, não dá para mudar.
          </Nota>
          <Botao type="submit" desabilitado={enviando}>
            Confirmar decisão
          </Botao>
          <Botao variante="contorno" onClick={() => setConferindo(false)} desabilitado={enviando}>
            Voltar
          </Botao>
        </>
      ) : (
        <Botao type="submit">Decidir</Botao>
      )}
    </form>
  );
}

/** Suspender com motivo (mínimo 10 letras) ou reativar, com a resposta da API. */
function SuspenderOuReativar({
  nome,
  suspenso,
  suspender,
  reativar,
  aoMudar,
}: {
  nome: string;
  suspenso: boolean;
  suspender: (motivo: string) => Promise<void>;
  reativar: () => Promise<void>;
  aoMudar: () => void;
}) {
  const [abrindo, setAbrindo] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const { enviando, executar } = useEnvioUnico();

  function agir(acao: () => Promise<void>) {
    setErro(null);
    void executar(
      async () => {
        await acao();
        setAbrindo(false);
        aoMudar();
      },
      (falha) => setErro(falha.message),
    );
  }

  if (suspenso) {
    return (
      <>
        <Botao
          variante="contorno"
          tamanho="sm"
          onClick={() => agir(reativar)}
          desabilitado={enviando}
          rotuloAcessivel={`Reativar ${nome}`}
        >
          Reativar
        </Botao>
        {erro && (
          <Nota tipo="erro" anunciar>
            {erro}
          </Nota>
        )}
      </>
    );
  }
  return (
    <>
      {!abrindo ? (
        <Botao variante="suave" tamanho="sm" onClick={() => setAbrindo(true)} rotuloAcessivel={`Suspender ${nome}`}>
          Suspender
        </Botao>
      ) : (
        <div className={estilos.confirmar}>
          <CampoTexto
            nome="motivo"
            rotulo={`Motivo da suspensão de ${nome}`}
            valor={motivo}
            aoMudar={setMotivo}
            maxLength={300}
          />
          <Botao
            variante="perigo"
            tamanho="sm"
            onClick={() =>
              motivo.trim().length < 10
                ? setErro('Explique o motivo (10 letras ou mais).')
                : agir(() => suspender(motivo))
            }
            desabilitado={enviando}
          >
            Confirmar suspensão
          </Botao>
        </div>
      )}
      {erro && (
        <Nota tipo="erro" anunciar>
          {erro}
        </Nota>
      )}
    </>
  );
}

/** O status do cadastro como a equipe fala. */
const STATUS_DO_PROFISSIONAL: Record<string, string> = {
  rascunho: 'cadastro começado',
  em_analise: 'em análise',
  correcao_pedida: 'correção pedida',
  recusado: 'recusado',
  ativo: 'ativo',
  suspenso: 'suspenso',
};

/** Profissionais (DOM-11): faltas na janela com alerta, suspender com motivo (reembolsa as diárias pagas) e reativar. */
export function ProfissionaisDaEquipe() {
  useTitulo('Profissionais');
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState('');
  const buscar = useCallback(
    (sinal: AbortSignal) => listarProfissionais({ busca: filtro, pagina: 0 }, sinal),
    [filtro],
  );
  const recurso = useRecurso(buscar, (dados) => dados.itens.length === 0, filtro);
  return (
    <section className={`largura ${estilos.pagina}`}>
      <Topo titulo="Profissionais" />
      <Busca
        valor={busca}
        aoMudar={setBusca}
        aoBuscar={() => setFiltro(busca.trim())}
        rotulo="Buscar profissional pelo nome"
      />
      {recurso.situacao === 'carregando' && <p role="status">Carregando…</p>}
      {recurso.situacao === 'erro' && <FalhaAoCarregar erro={recurso.erro} aoTentarDeNovo={recurso.tentarDeNovo} />}
      {recurso.situacao === 'vazio' && <p className={estilos.vazio}>Nenhum profissional encontrado.</p>}
      {recurso.situacao === 'pronto' && (
        <ul className={estilos.cartoes}>
          {recurso.dados.itens.map((p: ProfissionalNoPainel) => (
            <li key={p.id} className={estilos.cartao}>
              <h2>{p.nome}</h2>
              <p>
                {p.profissao}
                {p.cidade ? ` · ${p.cidade.nome}/${p.cidade.uf}` : ''} · {STATUS_DO_PROFISSIONAL[p.status] ?? p.status}
              </p>
              <p className={p.alertaFaltas ? estilos.erro : estilos.apagado}>
                {p.alertaFaltas ? 'Alerta: ' : ''}
                {p.faltasNaJanela} {p.faltasNaJanela === 1 ? 'falta' : 'faltas'} na janela
              </p>
              {(p.status === 'ativo' || p.status === 'suspenso') && (
                <SuspenderOuReativar
                  nome={p.nome}
                  suspenso={p.status === 'suspenso'}
                  suspender={(motivo) => suspenderProfissional(p.id, motivo)}
                  reativar={() => reativarProfissional(p.id)}
                  aoMudar={recurso.tentarDeNovo}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Busca({
  valor,
  aoMudar,
  aoBuscar,
  rotulo,
}: {
  valor: string;
  aoMudar: (v: string) => void;
  aoBuscar: () => void;
  rotulo: string;
}) {
  return (
    <form
      className={estilos.confirmar}
      role="search"
      onSubmit={(evento) => {
        evento.preventDefault();
        aoBuscar();
      }}
    >
      <CampoTexto nome="busca" rotulo={rotulo} valor={valor} aoMudar={aoMudar} maxLength={80} />
      <Botao variante="contorno" type="submit">
        Buscar
      </Botao>
    </form>
  );
}

/** Contas (DOM-11): busca com contato mascarado, suspender (encerra as sessões) e reativar (zera tentativas). */
export function ContasDaEquipe() {
  useTitulo('Contas');
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState('');
  const status = new URLSearchParams(globalThis.location?.search ?? '').get('status') ?? undefined;
  const buscar = useCallback(
    (sinal: AbortSignal) => listarContas({ busca: filtro, status, pagina: 0 }, sinal),
    [filtro, status],
  );
  const recurso = useRecurso(buscar, (dados) => dados.itens.length === 0, `${filtro}|${status ?? ''}`);
  return (
    <section className={`largura ${estilos.pagina}`}>
      <Topo titulo={status === 'em_analise' ? 'Contas em análise' : 'Contas'} />
      <Busca
        valor={busca}
        aoMudar={setBusca}
        aoBuscar={() => setFiltro(busca.trim())}
        rotulo="Buscar pelo nome, celular ou e-mail"
      />
      {recurso.situacao === 'carregando' && <p role="status">Carregando…</p>}
      {recurso.situacao === 'erro' && <FalhaAoCarregar erro={recurso.erro} aoTentarDeNovo={recurso.tentarDeNovo} />}
      {recurso.situacao === 'vazio' && <p className={estilos.vazio}>Nenhuma conta encontrada.</p>}
      {recurso.situacao === 'pronto' && (
        <ul className={estilos.cartoes}>
          {recurso.dados.itens.map((c: ContaNoPainel) => (
            <li key={c.id} className={estilos.cartao}>
              <h2>{c.nome}</h2>
              <p>
                {c.papeis.join(', ')} · {c.status}
                {c.motivoStatus ? ` (${c.motivoStatus})` : ''}
              </p>
              <p className={estilos.apagado}>
                {c.celular ?? 'sem celular'} · {c.email ?? 'sem e-mail'}
              </p>
              {!c.papeis.includes('ADMIN') && (
                <SuspenderOuReativar
                  nome={c.nome}
                  suspenso={c.status !== 'ativo'}
                  suspender={(motivo) => suspenderConta(c.id, motivo)}
                  reativar={() => reativarConta(c.id)}
                  aoMudar={recurso.tentarDeNovo}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
