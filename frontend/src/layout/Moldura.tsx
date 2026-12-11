import { useRef } from 'react';
import { Outlet, useLocation } from 'react-router';

import { LimiteDeErro } from '../componentes/LimiteDeErro/LimiteDeErro';

import { Cabecalho } from './Cabecalho';
import { MenuInferior } from './MenuInferior';
import estilos from './Moldura.module.css';
import { useNavegacaoNaPagina } from './navegacaoNaPagina';
import { Rodape } from './Rodape';

/** Esqueleto de toda tela pública: pular para o conteúdo, cabeçalho, conteúdo, rodapé e menu. */
export function Moldura() {
  const principal = useRef<HTMLElement>(null);
  useNavegacaoNaPagina(principal);
  const { pathname } = useLocation();
  return (
    <div className={estilos.moldura}>
      <a className={estilos.pular} href="#conteudo">
        Pular para o conteúdo
      </a>
      <Cabecalho />
      <main id="conteudo" ref={principal} tabIndex={-1} className={estilos.principal}>
        {/* FE-08: tela que quebra não deixa a página em branco; trocar de página limpa o erro */}
        <LimiteDeErro chave={pathname}>
          <Outlet />
        </LimiteDeErro>
      </main>
      <Rodape />
      <MenuInferior />
    </div>
  );
}
