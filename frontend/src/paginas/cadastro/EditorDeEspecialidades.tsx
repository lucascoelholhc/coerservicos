import { useState } from 'react';

import { salvarEtapa } from '../../api/cadastroProfissional';
import { comoErroDaApi } from '../../api/erros';
import type { CadastroDoProfissional } from '../../api/tipos';
import { Botao } from '../../componentes/Botao/Botao';
import { CampoTexto } from '../../componentes/CampoTexto/CampoTexto';
import { Nota } from '../../componentes/Nota/Nota';
import { Opcoes } from '../../componentes/Opcoes/Opcoes';
import estilos from './EditorDeEspecialidades.module.css';

const MAXIMO = 3;
const FRASE_MAXIMA = 120;

interface Escolha {
  anos: string;
  frase: string;
}

interface EditorDeEspecialidadesProps {
  cadastro: CadastroDoProfissional;
  /** Recebe o cadastro salvo (a tela atualiza o que mostra). */
  aoSalvar: (cadastro: CadastroDoProfissional) => void;
}

function chave(profissao: string, servico: string): string {
  return `${profissao}|${servico}`;
}

function nomeDe(k: string): string {
  return k.split('|')[1] ?? k;
}

/**
 * Especialidades (decisão de 10/12): até 3 entre os serviços marcados, com anos e uma frase curta. Botão próprio
 * (não envia o formulário da etapa em volta). A API decide: serviço marcado, sem repetir, frase sem contato.
 */
export function EditorDeEspecialidades({ cadastro, aoSalvar }: EditorDeEspecialidadesProps) {
  const [ordem, setOrdem] = useState<string[]>(() => cadastro.especialidades.map((e) => chave(e.profissao, e.servico)));
  const [escolhas, setEscolhas] = useState<Record<string, Escolha>>(() =>
    Object.fromEntries(
      cadastro.especialidades.map((e) => [chave(e.profissao, e.servico), { anos: String(e.anos), frase: e.frase ?? '' }]),
    ),
  );
  const [faltas, setFaltas] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);

  // um serviço desmarcado depois some da escolha (a API recusaria especialidade fora dos serviços marcados)
  const marcados = new Set(cadastro.servicos.map((s) => chave(s.profissao, s.nome)));
  const escolhidas = ordem.filter((k) => marcados.has(k));

  if (cadastro.servicos.length === 0) {
    return <Nota tipo="info">Marque primeiro os serviços que você faz; depois escolha em quais você é especialista.</Nota>;
  }

  function mudarSelecao(selecionadas: string[]) {
    // mantém a ordem em que foram marcadas: a primeira aparece primeiro no perfil
    setOrdem((atual) => [...atual.filter((k) => selecionadas.includes(k)), ...selecionadas.filter((k) => !atual.includes(k))]);
    setResultado(null);
  }

  function mudar(k: string, campo: keyof Escolha, valor: string) {
    setEscolhas((atual) => ({ ...atual, [k]: { anos: '', frase: '', ...atual[k], [campo]: valor } }));
    setResultado(null);
  }

  async function salvar() {
    const novasFaltas: Record<string, string> = {};
    const itens = escolhidas.map((k) => {
      const [profissao = '', servico = ''] = k.split('|');
      const escolha = escolhas[k] ?? { anos: '', frase: '' };
      const anos = Number(escolha.anos);
      if (escolha.anos.trim() === '' || !Number.isInteger(anos) || anos < 0 || anos > 60) {
        novasFaltas[k] = 'Diga há quantos anos (de 0 a 60).';
      }
      const frase = escolha.frase.trim();
      return { profissao, servico, anos, frase: frase === '' ? null : frase };
    });
    setFaltas(novasFaltas);
    if (Object.keys(novasFaltas).length > 0 || enviando) {
      return;
    }
    setEnviando(true);
    setResultado(null);
    try {
      const salvo = await salvarEtapa('especialidades', { itens });
      setResultado({ tipo: 'ok', texto: 'Especialidades salvas.' });
      aoSalvar(salvo);
    } catch (falha) {
      setResultado({ tipo: 'erro', texto: comoErroDaApi(falha).message });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className={estilos.editor}>
      <Opcoes
        legenda="Em quais serviços você é especialista? (até 3, se quiser)"
        nome="especialidades"
        tipo="varias"
        forma="pilula"
        maximo={MAXIMO}
        opcoes={cadastro.servicos.map((s) => ({ valor: chave(s.profissao, s.nome), texto: s.nome }))}
        selecionadas={escolhidas}
        aoMudar={mudarSelecao}
        dica="Aparece no seu perfil como informado por você."
      />
      {escolhidas.map((k) => (
        <fieldset key={k} className={estilos.item}>
          <legend>{nomeDe(k)}</legend>
          <CampoTexto
            nome={`anos-${k}`}
            rotulo={`Anos em ${nomeDe(k)}`}
            inputMode="numeric"
            maxLength={2}
            valor={escolhas[k]?.anos ?? ''}
            aoMudar={(valor) => mudar(k, 'anos', valor.replace(/\D/g, ''))}
            erro={faltas[k]}
          />
          <CampoTexto
            nome={`frase-${k}`}
            rotulo={`Uma frase sobre ${nomeDe(k)} (opcional)`}
            maxLength={FRASE_MAXIMA}
            valor={escolhas[k]?.frase ?? ''}
            aoMudar={(valor) => mudar(k, 'frase', valor)}
            dica="Sem telefone, e-mail ou rede social."
          />
        </fieldset>
      ))}
      {resultado && (
        <Nota tipo={resultado.tipo} anunciar>
          {resultado.texto}
        </Nota>
      )}
      <Botao variante="contorno" type="button" onClick={() => void salvar()} desabilitado={enviando}>
        Salvar especialidades
      </Botao>
    </div>
  );
}
