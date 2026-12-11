import { useCallback, useState } from 'react';
import { useParams } from 'react-router';

import { comoErroDaApi } from '../../api/erros';
import { buscarReclamacao, enviarFotoDaReclamacao, escolherDemaisDiarias, responderReclamacao } from '../../api/reclamacoes';
import type { Reclamacao as DadosDaReclamacao } from '../../api/tipos';
import { enderecoSeguro } from '../../api/urlAssinada';
import { useRecurso } from '../../api/useRecurso';
import { Botao } from '../../componentes/Botao/Botao';
import { CampoArquivo } from '../../componentes/CampoArquivo/CampoArquivo';
import { CampoTextoLongo } from '../../componentes/CampoTextoLongo/CampoTextoLongo';
import { FalhaAoCarregar } from '../../componentes/FalhaAoCarregar/FalhaAoCarregar';
import { Nota } from '../../componentes/Nota/Nota';
import { formatarDiaEHora, formatarDiaLongo } from '../../formatacao/datas';
import { formatarReais } from '../../formatacao/dinheiro';
import { useTitulo } from '../../layout/titulo';
import { useEnvioUnico } from '../conta/useEnvioUnico';
import estilos from './Reclamacao.module.css';
import { EM_ABERTO, MOTIVOS, textoDaSituacao } from './textos';

/** A reclamação de um dia (DOM-09, FE-05): os dois lados acompanham; o profissional responde; fotos dos dois. */
export function Reclamacao() {
  useTitulo('Reclamação');
  const { id = '' } = useParams();
  const buscar = useCallback((sinal: AbortSignal) => buscarReclamacao(id, sinal), [id]);
  const recurso = useRecurso(buscar, undefined, id);
  const [atual, setAtual] = useState<DadosDaReclamacao | null>(null);

  return (
    <section className={`largura ${estilos.pagina}`}>
      <h1>Reclamação</h1>
      {recurso.situacao === 'carregando' && <p role="status">Carregando…</p>}
      {recurso.situacao === 'erro' && <FalhaAoCarregar erro={recurso.erro} aoTentarDeNovo={recurso.tentarDeNovo} />}
      {recurso.situacao === 'pronto' && (
        <Detalhe
          dados={atual?.id === recurso.dados.id ? atual : recurso.dados}
          aoMudar={setAtual}
          aoRecarregar={recurso.tentarDeNovo}
        />
      )}
    </section>
  );
}

interface DetalheProps {
  dados: DadosDaReclamacao;
  aoMudar: (dados: DadosDaReclamacao) => void;
  aoRecarregar: () => void;
}

function Detalhe({ dados, aoMudar, aoRecarregar }: DetalheProps) {
  const emAberto = EM_ABERTO.includes(dados.status);
  return (
    <>
      <div className={estilos.cartao}>
        <p>
          <b>Dia {formatarDiaLongo(dados.data)}</b> ·{' '}
          {dados.souCliente ? `com ${dados.profissional}` : `para ${dados.cliente}`}
        </p>
        <Nota tipo={emAberto ? 'atencao' : 'info'}>{textoDaSituacao(dados.status, dados.souCliente)}</Nota>
        {emAberto && (
          <p className={estilos.apoio}>A equipe decide até {formatarDiaEHora(dados.prazoDecisaoEm)}.</p>
        )}
        <p>
          <b>{MOTIVOS[dados.motivo]}</b>
        </p>
        <p>{dados.descricao}</p>
        {dados.respostaProfissional && (
          <p>
            <b>Resposta do profissional:</b> {dados.respostaProfissional}
          </p>
        )}
        {dados.justificativa && (
          <p>
            <b>Decisão da equipe:</b> {dados.justificativa}
          </p>
        )}
        {dados.souCliente && dados.status === 'favor_cliente' && (
          <p className={estilos.apoio}>Valor que volta para você: {formatarReais(dados.valorDoDia)}</p>
        )}
      </div>

      <Fotos dados={dados} emAberto={emAberto} aoMudar={aoMudar} aoRecarregar={aoRecarregar} />

      {!dados.souCliente && emAberto && dados.respostaProfissional === null && <Responder dados={dados} aoMudar={aoMudar} />}
      {dados.souCliente && dados.podeEscolherDemais && <DemaisDiarias dados={dados} aoMudar={aoMudar} />}
    </>
  );
}

function Fotos({ dados, emAberto, aoMudar }: DetalheProps & { emAberto: boolean }) {
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(arquivos: File[]) {
    const arquivo = arquivos[0];
    if (!arquivo) return;
    setErro(null);
    setEnviando(true);
    try {
      await enviarFotoDaReclamacao(dados.id, arquivo);
      aoMudar(await buscarReclamacao(dados.id));
    } catch (falha) {
      setErro(comoErroDaApi(falha).message);
    } finally {
      setEnviando(false);
    }
  }

  const fotos = dados.fotos.filter((foto) => enderecoSeguro(foto.url));
  return (
    <section className={estilos.cartao} aria-labelledby="titulo-fotos">
      <h2 id="titulo-fotos">Fotos</h2>
      {fotos.length === 0 && <p className={estilos.apoio}>Nenhuma foto ainda.</p>}
      {fotos.length > 0 && (
        <ul className={estilos.fotos}>
          {fotos.map((foto, posicao) => (
            <li key={foto.id}>
              <img
                src={foto.url}
                alt={`Foto ${posicao + 1}, mandada pelo ${foto.doCliente ? 'cliente' : 'profissional'}`}
                loading="lazy"
              />
            </li>
          ))}
        </ul>
      )}
      {emAberto && (
        <CampoArquivo
          rotulo="Mandar uma foto"
          botao={enviando ? 'Enviando…' : 'Escolher foto'}
          captura="environment"
          desabilitado={enviando}
          aoEscolher={(arquivos) => void enviar(arquivos)}
        />
      )}
      {erro && (
        <Nota tipo="erro" anunciar>
          {erro}
        </Nota>
      )}
    </section>
  );
}

function Responder({ dados, aoMudar }: Pick<DetalheProps, 'dados' | 'aoMudar'>) {
  const [texto, setTexto] = useState('');
  const [falta, setFalta] = useState<string | undefined>();
  const [erro, setErro] = useState<string | null>(null);
  const { enviando, executar } = useEnvioUnico();

  function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    if (texto.trim().length < 2) {
      setFalta('Escreva sua resposta.');
      return;
    }
    setFalta(undefined);
    setErro(null);
    void executar(
      async () => aoMudar(await responderReclamacao(dados.id, texto)),
      (falha) => setErro(falha.message),
    );
  }

  return (
    <form className={estilos.cartao} onSubmit={enviar} noValidate aria-labelledby="titulo-responder">
      <h2 id="titulo-responder">Sua resposta</h2>
      <p className={estilos.apoio}>Você responde uma vez. A equipe lê os dois lados antes de decidir.</p>
      <CampoTextoLongo
        nome="resposta"
        rotulo="O que você quer contar"
        valor={texto}
        aoMudar={setTexto}
        maxLength={1000}
        erro={falta}
        dica="Sem telefone, e-mail ou rede social."
      />
      {erro && (
        <Nota tipo="erro" anunciar>
          {erro}
        </Nota>
      )}
      <Botao type="submit" desabilitado={enviando}>
        Enviar resposta
      </Botao>
    </form>
  );
}

function DemaisDiarias({ dados, aoMudar }: Pick<DetalheProps, 'dados' | 'aoMudar'>) {
  const [erro, setErro] = useState<string | null>(null);
  const { enviando, executar } = useEnvioUnico();

  function escolher(acao: 'manter' | 'cancelar') {
    setErro(null);
    void executar(
      async () => aoMudar(await escolherDemaisDiarias(dados.id, acao)),
      (falha) => setErro(falha.message),
    );
  }

  return (
    <section className={estilos.cartao} aria-labelledby="titulo-demais">
      <h2 id="titulo-demais">E os outros dias do contrato?</h2>
      <p>O profissional faltou. Você pode manter os outros dias ou cancelar e receber de volta tudo o que pagou por eles.</p>
      <div className={estilos.acoes}>
        <Botao variante="contorno" onClick={() => escolher('manter')} desabilitado={enviando}>
          Manter os outros dias
        </Botao>
        <Botao variante="perigo" onClick={() => escolher('cancelar')} desabilitado={enviando}>
          Cancelar os outros dias
        </Botao>
      </div>
      {erro && (
        <Nota tipo="erro" anunciar>
          {erro}
        </Nota>
      )}
    </section>
  );
}
