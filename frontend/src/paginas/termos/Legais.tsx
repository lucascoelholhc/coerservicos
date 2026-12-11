import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router';

import privacidadeMd from '../../../../docs/legal/politica-de-privacidade.md?raw';
import termosMd from '../../../../docs/legal/termos-de-uso.md?raw';
import { CAMINHOS } from '../../caminhos';
import { useTitulo } from '../../layout/titulo';
import estilos from './Legais.module.css';
import { type Bloco, type ItemDoSumario, lerTextoLegal, sumario, type TextoLegal, type Trecho } from './textoLegal';

/*
 * Termos de uso e política de privacidade (versão 1.0). O texto é o de docs/legal, a fonte única: a página só
 * mostra, nunca reescreve. Mudou o texto = arquivo novo + nova VERSAO_TERMOS na configuração (aceite de novo).
 */
const TERMOS = lerTextoLegal(termosMd);
const PRIVACIDADE = lerTextoLegal(privacidadeMd);

function Trechos({ trechos }: { trechos: Trecho[] }) {
  return trechos.map((t, i) => (t.forte ? <strong key={i}>{t.texto}</strong> : <Fragment key={i}>{t.texto}</Fragment>));
}

function textoSimples(trechos: Trecho[]): string {
  return trechos.map((t) => t.texto).join('');
}

/* eslint-disable jsx-a11y-x/no-noninteractive-tabindex -- região que rola precisa de foco (axe) */
function Tabela({ bloco }: { bloco: Extract<Bloco, { tipo: 'tabela' }> }) {
  return (
    // rolagem só da tabela no celular (a página nunca rola de lado); com foco para o teclado rolar (WCAG
    // 2.1.1, regra scrollable-region-focusable do axe), por isso o tabIndex numa região
    <div
      className={estilos.tabela}
      role="region"
      aria-label={`Tabela: ${bloco.cabecalho.map(textoSimples).join(', ')}`}
      tabIndex={0}
    >
      <table>
        <thead>
          <tr>
            {bloco.cabecalho.map((c, i) => (
              <th key={i} scope="col">
                <Trechos trechos={c} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bloco.linhas.map((linha, i) => (
            <tr key={i}>
              {linha.map((c, j) => (
                <td key={j}>
                  <Trechos trechos={c} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* eslint-enable jsx-a11y-x/no-noninteractive-tabindex */

function BlocoLegal({ bloco }: { bloco: Bloco }) {
  switch (bloco.tipo) {
    case 'titulo': {
      const Titulo = bloco.nivel === 2 ? 'h2' : 'h3';
      return (
        <Titulo id={bloco.id} className={estilos.titulo}>
          {bloco.texto}
        </Titulo>
      );
    }
    case 'paragrafo':
      return (
        <p>
          <Trechos trechos={bloco.trechos} />
        </p>
      );
    case 'lista':
      return (
        <ul className={estilos.lista}>
          {bloco.itens.map((item, i) => (
            <li key={i}>
              <Trechos trechos={item} />
            </li>
          ))}
        </ul>
      );
    case 'tabela':
      return <Tabela bloco={bloco} />;
  }
}

function ItensDoSumario({ itens }: { itens: ItemDoSumario[] }) {
  return (
    <ul>
      {itens.map((item) => (
        <li key={item.id}>
          <Link to={`#${item.id}`}>{item.texto}</Link>
          {item.filhos.length > 0 && <ItensDoSumario itens={item.filhos} />}
        </li>
      ))}
    </ul>
  );
}

function PaginaLegal({ aba, texto, outro }: { aba: string; texto: TextoLegal; outro: ReactNode }) {
  useTitulo(aba);
  return (
    <article className={`largura ${estilos.pagina}`}>
      <div className={estilos.coluna}>
        <h1>{texto.titulo}</h1>
        <p className={estilos.outro}>{outro}</p>
        <nav aria-label="Nesta página" className={estilos.sumario}>
          <p className={estilos.sumarioTitulo}>Nesta página</p>
          <ItensDoSumario itens={sumario(texto)} />
        </nav>
        {texto.blocos.map((bloco, i) => (
          <BlocoLegal key={i} bloco={bloco} />
        ))}
        <p className={estilos.outro}>{outro}</p>
      </div>
    </article>
  );
}

export function Termos() {
  return (
    <PaginaLegal
      aba="Termos de uso"
      texto={TERMOS}
      outro={
        <>
          Leia também a <Link to={CAMINHOS.privacidade}>Política de privacidade</Link>.
        </>
      }
    />
  );
}

export function Privacidade() {
  return (
    <PaginaLegal
      aba="Política de privacidade"
      texto={PRIVACIDADE}
      outro={
        <>
          Leia também os <Link to={CAMINHOS.termos}>Termos de uso</Link>.
        </>
      }
    />
  );
}
