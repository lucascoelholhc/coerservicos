import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { semViolacoes } from '../../teste/axe';
import { LimiteDeErro } from './LimiteDeErro';

let quebrar = true;

function TelaQueQuebra() {
  if (quebrar) {
    throw new Error('falha de teste');
  }
  return <p>Tela funcionando</p>;
}

describe('LimiteDeErro (FE-08)', () => {
  afterEach(() => {
    quebrar = true;
    vi.restoreAllMocks();
  });

  it('tela que quebra mostra aviso em português, sem tela branca, e "Tentar de novo" volta', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { container } = render(
      <LimiteDeErro>
        <TelaQueQuebra />
      </LimiteDeErro>,
    );

    expect(screen.getByRole('heading', { name: 'Algo deu errado nesta tela' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/');
    expect(screen.queryByText('falha de teste')).not.toBeInTheDocument();
    await semViolacoes(container);

    quebrar = false;
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(screen.getByText('Tela funcionando')).toBeInTheDocument();
  });

  it('a chave nova (troca de página) limpa o erro', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function Pagina() {
      const [chave, setChave] = useState('a');
      return (
        <>
          <button type="button" onClick={() => { quebrar = false; setChave('b'); }}>
            Trocar
          </button>
          <LimiteDeErro chave={chave}>
            <TelaQueQuebra />
          </LimiteDeErro>
        </>
      );
    }
    render(<Pagina />);
    expect(screen.getByRole('heading', { name: 'Algo deu errado nesta tela' })).toBeInTheDocument();

    screen.getByRole('button', { name: 'Trocar' }).click();
    return screen.findByText('Tela funcionando');
  });
});
