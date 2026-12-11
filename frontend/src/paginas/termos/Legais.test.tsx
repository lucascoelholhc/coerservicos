import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { CAMINHOS } from '../../caminhos';
import { semViolacoes } from '../../teste/axe';
import { Privacidade, Termos } from './Legais';

function abrir(Pagina: () => React.JSX.Element) {
  return render(
    <MemoryRouter>
      <Pagina />
    </MemoryRouter>,
  );
}

describe('termos de uso e política de privacidade (texto final, docs/legal)', () => {
  it('termos: título do arquivo, sem "Rascunho", sumário com âncoras e link para a política', async () => {
    const { container } = abrir(Termos);

    expect(screen.getByRole('heading', { level: 1, name: 'Termos de uso da COE Serviços' })).toBeInTheDocument();
    expect(screen.queryByText('Rascunho')).not.toBeInTheDocument();
    expect(document.title).toBe('Termos de uso · COE Serviços');
    const sumario = screen.getByRole('navigation', { name: 'Nesta página' });
    const cancelamento = within(sumario).getByRole('link', { name: '10. Cancelamento pelo cliente' });
    expect(cancelamento).toHaveAttribute('href', '/#10-cancelamento-pelo-cliente');
    expect(screen.getByRole('heading', { level: 3, name: '10. Cancelamento pelo cliente' })).toHaveAttribute(
      'id',
      '10-cancelamento-pelo-cliente',
    );
    expect(screen.getByText(/Direito de arrependimento:/)).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: /Política de privacidade/ })) {
      expect(link).toHaveAttribute('href', CAMINHOS.privacidade);
    }
    await semViolacoes(container);
  });

  it('política: tabelas com cabeçalho, rolagem própria no celular e link para os termos', async () => {
    const { container } = abrir(Privacidade);

    expect(screen.getByRole('heading', { level: 1, name: 'Política de privacidade da COE Serviços' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: '4. Por quanto tempo guardamos' })).toBeInTheDocument();
    const tabelas = screen.getAllByRole('table');
    expect(tabelas).toHaveLength(2);
    const prazos = tabelas.at(1) ?? document.body;
    expect(within(prazos).getByRole('columnheader', { name: 'Prazo' })).toBeInTheDocument();
    expect(within(prazos).getByRole('cell', { name: '15 dias, depois apagados' })).toBeInTheDocument();
    expect(screen.getAllByRole('region', { name: /Tabela/ })).toHaveLength(2);
    for (const link of screen.getAllByRole('link', { name: /Termos de uso/ })) {
      expect(link).toHaveAttribute('href', CAMINHOS.termos);
    }
    expect(document.title).toBe('Política de privacidade · COE Serviços');
    await semViolacoes(container);
  });
});
