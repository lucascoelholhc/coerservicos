import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Contrato, SituacaoDaAvaliacao } from '../../api/tipos';
import { semViolacoes } from '../../teste/axe';
import { CONTRATO_PAGO } from '../../teste/dadosDosContratos';
import { json, problema, simularFetch } from '../../teste/fetchSimulado';
import { ContratoDoCliente } from './ContratoDoCliente';

function abrir() {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[`/contratos/${CONTRATO_PAGO.id}`]}>
        <Routes>
          <Route path="/contratos/:id" element={<ContratoDoCliente />} />
        </Routes>
      </MemoryRouter>
    </StrictMode>,
  );
}

const BASE_DO_DIA = CONTRATO_PAGO.dias[0] ?? CONTRATO_PAGO.dias.at(0);
if (!BASE_DO_DIA) throw new Error('CONTRATO_PAGO sem dias');
const DIA = BASE_DO_DIA;

const COM_ACOES: Contrato = {
  ...CONTRATO_PAGO,
  dias: [
    { ...DIA, id: 'd1', data: '2026-10-23', status: 'paga', disputaId: undefined, podeReclamar: true },
    { ...DIA, id: 'd2', data: '2026-10-30', status: 'paga', cancelavelAte: '2026-10-29T03:00:00Z' },
    { ...DIA, id: 'd3', data: '2026-10-22', status: 'contestada', disputaId: 'r9' },
  ],
};

function simular(avaliacao: SituacaoDaAvaliacao | null, depoisDeCancelar: Contrato = COM_ACOES) {
  let contrato = COM_ACOES;
  return simularFetch((pedido) => {
    if (pedido.url.endsWith('/cancelar')) {
      contrato = depoisDeCancelar;
      return json({ id: 'd2', status: 'reembolsada' });
    }
    if (pedido.url.startsWith('/api/avaliacoes/contratos/')) {
      return avaliacao ? json(avaliacao) : problema(404, 'nao-encontrado', 'x');
    }
    if (pedido.url === '/api/avaliacoes') {
      return new Response(null, { status: 201 });
    }
    return json(contrato);
  });
}

describe('Ações do dia e avaliação no contrato do cliente', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-23T15:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reclamar no dia; ver a reclamação aberta; cancelar só com o prazo da API, confirmando na tela', async () => {
    const depois: Contrato = {
      ...COM_ACOES,
      dias: COM_ACOES.dias.map((d) => (d.id === 'd2' ? { ...d, status: 'reembolsada', cancelavelAte: undefined } : d)),
    };
    const { pedidos } = simular(null, depois);
    const { container } = abrir();

    expect(await screen.findByRole('link', { name: /Reclamar do dia/ })).toHaveAttribute('href', '/diarias/d1/reclamar');
    expect(screen.getByRole('link', { name: /Ver a reclamação do dia/ })).toHaveAttribute('href', '/reclamacoes/r9');
    expect(screen.getAllByRole('button', { name: /Cancelar o dia/ })).toHaveLength(1);
    await semViolacoes(container);

    await userEvent.click(screen.getByRole('button', { name: /Cancelar o dia/ }));
    expect(screen.getByText(/Você recebe de volta o valor que pagou por ele/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Não cancelar' }));
    await userEvent.click(screen.getByRole('button', { name: /Cancelar o dia/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Sim, cancelar o dia' }));

    expect(pedidos.some((p) => p.url === '/api/diarias/d2/cancelar' && p.metodo === 'POST')).toBe(true);
    expect(await screen.findByText('Reembolsada')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancelar o dia/ })).not.toBeInTheDocument();
  });

  it('cancelar recusado pela API: a mensagem aparece', async () => {
    simularFetch((pedido) =>
      pedido.url.endsWith('/cancelar')
        ? problema(422, 'cancelamento-fora-do-prazo', 'Só dá para cancelar até 24 horas antes do dia.')
        : pedido.url.startsWith('/api/avaliacoes')
          ? problema(404, 'nao-encontrado', 'x')
          : json(COM_ACOES),
    );
    abrir();

    await userEvent.click(await screen.findByRole('button', { name: /Cancelar o dia/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Sim, cancelar o dia' }));

    expect(await screen.findByText('Só dá para cancelar até 24 horas antes do dia.')).toBeInTheDocument();
  });

  it('avaliar: pede a nota, manda e agradece', async () => {
    const { pedidos } = simular({ podeAvaliar: true, minha: null });
    abrir();

    const secao = (await screen.findByRole('heading', { name: 'Avaliar Valdir' })).parentElement as HTMLElement;
    await userEvent.click(within(secao).getByRole('button', { name: 'Enviar avaliação' }));
    expect(within(secao).getByText('Escolha de 1 a 5 estrelas.')).toBeInTheDocument();

    await userEvent.click(within(secao).getByRole('radio', { name: '5 estrelas' }));
    await userEvent.type(within(secao).getByLabelText('Quer contar algo? (opcional)'), 'Caprichoso.');
    await userEvent.click(within(secao).getByRole('button', { name: 'Enviar avaliação' }));

    expect(await within(secao).findByText('Você deu 5 estrelas. Obrigado por avaliar.')).toBeInTheDocument();
    expect(JSON.parse(pedidos.find((p) => p.url === '/api/avaliacoes')?.corpo ?? '{}')).toEqual({
      contratoId: CONTRATO_PAGO.id,
      nota: 5,
      comentario: 'Caprichoso.',
    });
  });

  it('já avaliou: mostra a nota; ainda não pode: a seção não aparece', async () => {
    simular({
      podeAvaliar: false,
      minha: { id: 'a1', contratoId: CONTRATO_PAGO.id, nota: 1, comentario: null, criadoEm: '2026-10-22T10:00:00Z' },
    });
    const primeiro = abrir();
    expect(await screen.findByText('Você deu 1 estrela. Obrigado por avaliar.')).toBeInTheDocument();
    primeiro.unmount();
    vi.unstubAllGlobals();

    simular({ podeAvaliar: false, minha: null });
    abrir();
    await screen.findByRole('link', { name: /Reclamar do dia/ });
    expect(screen.queryByRole('heading', { name: /Avaliar/ })).not.toBeInTheDocument();
  });

  it('avaliação recusada pela API: a mensagem aparece', async () => {
    simularFetch((pedido) =>
      pedido.url === '/api/avaliacoes'
        ? problema(422, 'avaliacao-indisponivel', 'Você só avalia depois de um dia liberado.')
        : pedido.url.startsWith('/api/avaliacoes/')
          ? json({ podeAvaliar: true, minha: null })
          : json(COM_ACOES),
    );
    abrir();

    await userEvent.click(await screen.findByRole('radio', { name: '3 estrelas' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar avaliação' }));

    expect(await screen.findByText('Você só avalia depois de um dia liberado.')).toBeInTheDocument();
  });
});
