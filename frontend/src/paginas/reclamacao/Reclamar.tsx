import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { comoErroDaApi } from '../../api/erros';
import { abrirReclamacao, enviarFotoDaReclamacao } from '../../api/reclamacoes';
import type { MotivoDaReclamacao } from '../../api/tipos';
import { caminhoDaReclamacao } from '../../caminhos';
import { Botao } from '../../componentes/Botao/Botao';
import { CampoArquivo } from '../../componentes/CampoArquivo/CampoArquivo';
import { CampoTextoLongo } from '../../componentes/CampoTextoLongo/CampoTextoLongo';
import { Nota } from '../../componentes/Nota/Nota';
import { Opcoes } from '../../componentes/Opcoes/Opcoes';
import { useTitulo } from '../../layout/titulo';
import { umaSo } from '../cadastro/etapas/comum';
import { useEnvioUnico } from '../conta/useEnvioUnico';
import estilos from './Reclamacao.module.css';
import { MOTIVOS } from './textos';

const DESCRICAO_MAXIMA = 1000;

/**
 * Reclamar de um dia (DOM-09, FE-05): motivo, o que aconteceu e uma foto (opcional). A API confere tudo: só o cliente
 * da diária, a partir do dia dela, e trava só esse dia (os outros seguem normais).
 */
export function Reclamar() {
  useTitulo('Reclamar do dia');
  const { id = '' } = useParams();
  const navegar = useNavigate();
  const [motivo, setMotivo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [foto, setFoto] = useState<File | null>(null);
  const [faltas, setFaltas] = useState<{ motivo?: string; descricao?: string }>({});
  const [erro, setErro] = useState<string | null>(null);
  const [criada, setCriada] = useState<string | null>(null);
  const { enviando, executar } = useEnvioUnico();

  function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    const novas: typeof faltas = {};
    if (motivo === '') novas.motivo = 'Escolha o que aconteceu.';
    if (descricao.trim().length < 10) novas.descricao = 'Conte o que aconteceu (10 letras ou mais).';
    setFaltas(novas);
    if (Object.keys(novas).length > 0) return;
    setErro(null);
    void executar(
      async () => {
        const reclamacao = await abrirReclamacao({ diariaId: id, motivo: motivo as MotivoDaReclamacao, descricao });
        if (foto) {
          try {
            await enviarFotoDaReclamacao(reclamacao.id, foto);
          } catch (falha) {
            // a reclamação já existe: fica aqui, avisa e deixa mandar a foto de novo na tela dela
            setCriada(reclamacao.id);
            setErro(`Sua reclamação foi enviada, mas a foto não: ${comoErroDaApi(falha).message}`);
            return;
          }
        }
        void navegar(caminhoDaReclamacao(reclamacao.id));
      },
      (falha) => setErro(falha.message),
    );
  }

  return (
    <section className={`largura ${estilos.pagina}`}>
      <h1>Reclamar do dia</h1>
      <p className={estilos.apoio}>
        Só este dia fica parado. A equipe COE olha a conversa, as fotos e o que os dois contarem e decide em até 48 horas.
      </p>
      <form className={estilos.cartao} onSubmit={enviar} noValidate>
        <Opcoes
          legenda="O que aconteceu?"
          nome="motivo"
          tipo="unica"
          forma="lista"
          opcoes={Object.entries(MOTIVOS).map(([valor, texto]) => ({ valor, texto }))}
          selecionadas={motivo === '' ? [] : [motivo]}
          aoMudar={umaSo(setMotivo)}
          erro={faltas.motivo}
        />
        <CampoTextoLongo
          nome="descricao"
          rotulo="Conte o que aconteceu"
          valor={descricao}
          aoMudar={setDescricao}
          maxLength={DESCRICAO_MAXIMA}
          erro={faltas.descricao}
          dica="Sem telefone, e-mail ou rede social."
        />
        <CampoArquivo
          rotulo="Foto (se tiver)"
          botao="Escolher foto"
          captura="environment"
          aoEscolher={(arquivos) => setFoto(arquivos[0] ?? null)}
          dica={foto ? `Foto escolhida: ${foto.name}` : 'JPEG, PNG ou WebP.'}
        />
        {erro && (
          <Nota tipo="erro" anunciar>
            {erro}
          </Nota>
        )}
        {criada ? (
          <Botao para={caminhoDaReclamacao(criada)}>Ver a reclamação</Botao>
        ) : (
          <Botao type="submit" desabilitado={enviando}>
            {enviando ? 'Enviando…' : 'Enviar reclamação'}
          </Botao>
        )}
      </form>
    </section>
  );
}
