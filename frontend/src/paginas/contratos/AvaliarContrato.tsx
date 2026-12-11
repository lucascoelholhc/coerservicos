import { useCallback, useState } from 'react';

import { avaliar, buscarAvaliacaoDoContrato } from '../../api/avaliacoes';
import { useRecurso } from '../../api/useRecurso';
import { Botao } from '../../componentes/Botao/Botao';
import { CampoTextoLongo } from '../../componentes/CampoTextoLongo/CampoTextoLongo';
import { Nota } from '../../componentes/Nota/Nota';
import { Opcoes } from '../../componentes/Opcoes/Opcoes';
import { umaSo } from '../cadastro/etapas/comum';
import { useEnvioUnico } from '../conta/useEnvioUnico';
import estilos from './Contratos.module.css';

const NOTAS = [5, 4, 3, 2, 1].map((n) => ({ valor: String(n), texto: `${n} ${n === 1 ? 'estrela' : 'estrelas'}` }));

/**
 * Avaliar o outro lado do contrato (DOM-10): uma vez, depois de um dia liberado. A API diz se pode e guarda a nota;
 * sem nada a fazer (ainda não pode e não avaliou), a seção não aparece.
 */
export function AvaliarContrato({ contratoId, quem, versao = 0 }: { contratoId: string; quem: string; versao?: number }) {
  const buscar = useCallback((sinal: AbortSignal) => buscarAvaliacaoDoContrato(contratoId, sinal), [contratoId]);
  // a versão (dias liberados) muda quando o cliente aprova um dia: aí pode passar a avaliar
  const situacao = useRecurso(buscar, undefined, `${contratoId}:${versao}`);
  const [nota, setNota] = useState('');
  const [comentario, setComentario] = useState('');
  const [falta, setFalta] = useState<string | undefined>();
  const [erro, setErro] = useState<string | null>(null);
  const [enviada, setEnviada] = useState<number | null>(null);
  const { enviando, executar } = useEnvioUnico();

  if (situacao.situacao !== 'pronto') return null;
  const minha = enviada ?? situacao.dados.minha?.nota ?? null;
  if (minha === null && !situacao.dados.podeAvaliar) return null;

  function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    if (nota === '') {
      setFalta('Escolha de 1 a 5 estrelas.');
      return;
    }
    setFalta(undefined);
    setErro(null);
    void executar(
      async () => {
        await avaliar({ contratoId, nota: Number(nota), comentario });
        setEnviada(Number(nota));
      },
      (falha) => setErro(falha.message),
    );
  }

  return (
    <section className={estilos.bloco} aria-labelledby="titulo-avaliar">
      <h2 id="titulo-avaliar">Avaliar {quem}</h2>
      {minha !== null ? (
        <Nota tipo="ok" anunciar={enviada !== null}>
          Você deu {minha} {minha === 1 ? 'estrela' : 'estrelas'}. Obrigado por avaliar.
        </Nota>
      ) : (
        <form onSubmit={enviar} noValidate className={estilos.detalhe}>
          <Opcoes
            legenda="Como foi?"
            nome="nota"
            tipo="unica"
            forma="pilula"
            opcoes={NOTAS}
            selecionadas={nota === '' ? [] : [nota]}
            aoMudar={umaSo(setNota)}
            erro={falta}
          />
          <CampoTextoLongo
            nome="comentario"
            rotulo="Quer contar algo? (opcional)"
            valor={comentario}
            aoMudar={setComentario}
            maxLength={500}
            dica="Sem telefone, e-mail ou rede social."
          />
          {erro && (
            <Nota tipo="erro" anunciar>
              {erro}
            </Nota>
          )}
          <Botao variante="contorno" type="submit" desabilitado={enviando}>
            Enviar avaliação
          </Botao>
        </form>
      )}
    </section>
  );
}
