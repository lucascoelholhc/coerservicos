import { Component, type ErrorInfo, type ReactNode } from 'react';

import { Botao } from '../Botao/Botao';
import estilos from './LimiteDeErro.module.css';

interface Props {
  children: ReactNode;
  /** Quando muda (ex.: a página), o erro é esquecido e a tela tenta de novo. */
  chave?: string;
}

interface Estado {
  quebrou: boolean;
  chave?: string;
}

/**
 * FE-08: nenhuma tela branca. Se uma tela quebra ao desenhar, mostra o aviso em português com "Tentar de novo" e o
 * caminho de volta ao início. O erro nunca aparece para a pessoa (pode ter dado de outra tela).
 */
export class LimiteDeErro extends Component<Props, Estado> {
  override state: Estado = { quebrou: false, chave: this.props.chave };

  static getDerivedStateFromError(): Partial<Estado> {
    return { quebrou: true };
  }

  static getDerivedStateFromProps(props: Props, estado: Estado): Partial<Estado> | null {
    return props.chave === estado.chave ? null : { quebrou: false, chave: props.chave };
  }

  override componentDidCatch(erro: Error, info: ErrorInfo): void {
    // só no console do aparelho (sem dado pessoal na mensagem); o servidor não recebe nada
    console.error('Tela quebrou ao desenhar', erro.name, info.componentStack?.split('\n')[1]?.trim());
  }

  override render(): ReactNode {
    if (!this.state.quebrou) {
      return this.props.children;
    }
    return (
      <section className={`largura ${estilos.limite}`} role="alert">
        <h1>Algo deu errado nesta tela</h1>
        <p>Não foi culpa sua. Tente de novo; se continuar, volte ao início.</p>
        <div className={estilos.acoes}>
          <Botao onClick={() => this.setState({ quebrou: false })}>Tentar de novo</Botao>
          <a className={estilos.link} href="/">
            Voltar ao início
          </a>
        </div>
      </section>
    );
  }
}
