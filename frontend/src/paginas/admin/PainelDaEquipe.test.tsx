import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ContaNoPainel, ProfissionalNoPainel, VisaoGeral as Numeros } from '../../api/painelDaEquipe';
import { semViolacoes } from '../../teste/axe';
import { json, problema, simularFetch } from '../../teste/fetchSimulado';
import { RECLAMACAO } from '../reclamacao/Reclamacao.test';
import {
  ContasDaEquipe,
  FilaDeReclamacoes,
  ProfissionaisDaEquipe,
  ReclamacaoDaEquipe,
  VisaoGeral,
} from './PainelDaEquipe';

function abrir(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path="/admin" element={<VisaoGeral />} />
        <Route path="/admin/reclamacoes" element={<FilaDeReclamacoes />} />
        <Route path="/admin/reclamacoes/:id" element={<ReclamacaoDaEquipe />} />
        <Route path="/admin/profissionais" element={<ProfissionaisDaEquipe />} />
        <Route path="/admin/contas" element={<ContasDaEquipe />} />
      </Routes>
    </MemoryRouter>,
  );
}

const NUMEROS: Numeros = {
  verificacoesPendentes: 2,
  fotosPendentes: 0,
  reclamacoesAbertas: 3,
  reclamacoesVencidas: 1,
  denunciasAbertas: 0,
  contasEmAnalise: 1,
  alertasFinanceiros: 0,
  profissionaisAtivos: 12,
  contratosPagos: 40,
};

const PROFISSIONAL: ProfissionalNoPainel = {
  id: 'p1',
  usuarioId: 'u1',
  nome: 'Valdir Schmitt',
  profissao: 'pedreiro',
  cidade: { nome: 'Blumenau', uf: 'SC' },
  status: 'ativo',
  faltasNaJanela: 2,
  alertaFaltas: true,
  notaMedia: null,
  totalAvaliacoes: 0,
};

const CONTA: ContaNoPainel = {
  id: 'u2',
  nome: 'Bruna Teste',
  papeis: ['CLIENTE'],
  status: 'em_analise',
  motivoStatus: 'tentativas de contato',
  celular: '(47) 9****-0001',
  email: 'b***@teste.coe.local',
  celularConfirmado: false,
  emailConfirmado: false,
  criadoEm: '2026-12-10T10:00:00Z',
};

afterEach(() => vi.unstubAllGlobals());

describe('Painel da equipe', () => {
  it('visão geral: só o que tem pendência, com link para a seção', async () => {
    simularFetch(() => json(NUMEROS));
    const { container } = abrir('/admin');

    const atencao = (await screen.findByRole('heading', { name: 'Precisa da sua atenção' }))
      .parentElement as HTMLElement;
    expect(
      within(atencao).getByRole('link', {
        name: 'Reclamações que passaram do prazo de decisão: 1',
      }),
    ).toHaveAttribute('href', '/admin/reclamacoes');
    expect(within(atencao).getByRole('link', { name: 'Cadastros para verificar: 2' })).toBeInTheDocument();
    expect(within(atencao).queryByText(/alertas no financeiro/)).not.toBeInTheDocument();
    expect(screen.getByText('12 profissionais ativos · 40 contratos pagos')).toBeInTheDocument();
    await semViolacoes(container);
  });

  it('visão geral sem pendências', async () => {
    simularFetch(() =>
      json({
        ...NUMEROS,
        verificacoesPendentes: 0,
        reclamacoesAbertas: 0,
        reclamacoesVencidas: 0,
        contasEmAnalise: 0,
      }),
    );
    abrir('/admin');
    expect(await screen.findByText('Nada pendente agora.')).toBeInTheDocument();
  });

  it('fila de reclamações e vazia', async () => {
    simularFetch(() =>
      json({
        itens: [
          {
            id: 'r1',
            diariaId: 'd1',
            data: '2026-10-26',
            motivo: 'qualidade',
            status: 'aberta',
            prazoDecisaoEm: '2026-10-28T15:00:00Z',
            respondida: false,
            cliente: 'Ana S.',
            profissional: 'Valdir S.',
          },
        ],
        temMais: false,
      }),
    );
    const primeiro = abrir('/admin/reclamacoes');
    expect(await screen.findByRole('link', { name: 'Ana S. × Valdir S.' })).toHaveAttribute(
      'href',
      '/admin/reclamacoes/r1',
    );
    expect(screen.getByText(/sem resposta do profissional/)).toBeInTheDocument();
    primeiro.unmount();
    vi.unstubAllGlobals();

    simularFetch(() => json({ itens: [], temMais: false }));
    abrir('/admin/reclamacoes');
    expect(await screen.findByText('Nenhuma reclamação esperando decisão.')).toBeInTheDocument();
  });

  it('decidir: pede escolha e justificativa; manda e mostra a decisão; foto abre por link', async () => {
    const { pedidos } = simularFetch((pedido) =>
      pedido.metodo === 'POST'
        ? json({
            ...RECLAMACAO,
            status: 'favor_cliente',
            favor: 'cliente',
            justificativa: 'O profissional não apareceu.',
          })
        : json(RECLAMACAO),
    );
    const { container } = abrir('/admin/reclamacoes/r1');

    expect(await screen.findByRole('link', { name: 'Abrir foto 1 (do cliente)' })).toBeInTheDocument();
    await semViolacoes(container);
    await userEvent.click(screen.getByRole('button', { name: 'Decidir' }));
    expect(screen.getByText('Escolha a decisão.')).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('radio', {
        name: 'Cliente: devolve o que ele pagou pelo dia',
      }),
    );
    await userEvent.type(
      screen.getByLabelText('Justificativa (os dois lados recebem)'),
      'O profissional não apareceu.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Decidir' }));
    expect(screen.getByText(/Devolver ao cliente o que ele pagou por este dia/)).toBeInTheDocument();
    expect(pedidos.some((p) => p.metodo === 'POST')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Decidir' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar decisão' }));

    expect(await screen.findByText('Decidida a favor do cliente: O profissional não apareceu.')).toBeInTheDocument();
    expect(JSON.parse(pedidos.at(-1)?.corpo ?? '{}')).toEqual({
      favor: 'cliente',
      justificativa: 'O profissional não apareceu.',
    });
  });

  it('decisão recusada pela API: a mensagem aparece', async () => {
    simularFetch((pedido) =>
      pedido.metodo === 'POST'
        ? problema(403, 'disputa-propria', 'Você não decide a própria reclamação.')
        : json(RECLAMACAO),
    );
    abrir('/admin/reclamacoes/r1');

    await userEvent.click(
      await screen.findByRole('radio', {
        name: 'Profissional: libera o valor do dia',
      }),
    );
    await userEvent.type(
      screen.getByLabelText('Justificativa (os dois lados recebem)'),
      'Serviço conferido pelas fotos.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Decidir' }));
    expect(screen.getByText(/Liberar o valor deste dia para o profissional/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar decisão' }));

    expect(await screen.findByText('Você não decide a própria reclamação.')).toBeInTheDocument();
  });

  it('profissionais: alerta de faltas, buscar e suspender com motivo', async () => {
    const { pedidos } = simularFetch((pedido) =>
      pedido.metodo === 'POST' ? new Response(null, { status: 204 }) : json({ itens: [PROFISSIONAL], temMais: false }),
    );
    const { container } = abrir('/admin/profissionais');

    expect(await screen.findByText('Alerta: 2 faltas na janela')).toBeInTheDocument();
    await semViolacoes(container);
    await userEvent.type(screen.getByLabelText('Buscar profissional pelo nome'), 'valdir');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Suspender Valdir Schmitt' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar suspensão' }));
    expect(screen.getByText('Explique o motivo (10 letras ou mais).')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Motivo da suspensão de Valdir Schmitt'), 'Faltas seguidas sem aviso.');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar suspensão' }));

    expect(pedidos.some((p) => p.url === '/api/admin/profissionais?busca=valdir&pagina=0')).toBe(true);
    const suspensao = pedidos.find((p) => p.url === '/api/admin/profissionais/p1/suspender');
    expect(JSON.parse(suspensao?.corpo ?? '{}')).toEqual({
      motivo: 'Faltas seguidas sem aviso.',
    });
  });

  it('profissional suspenso: reativar; lista vazia', async () => {
    const { pedidos } = simularFetch((pedido) =>
      pedido.metodo === 'POST'
        ? new Response(null, { status: 204 })
        : json({
            itens: [
              {
                ...PROFISSIONAL,
                status: 'suspenso',
                alertaFaltas: false,
                faltasNaJanela: 1,
              },
            ],
            temMais: false,
          }),
    );
    const primeiro = abrir('/admin/profissionais');
    expect(await screen.findByText('1 falta na janela')).toBeInTheDocument();
    expect(screen.getByText(/· suspenso/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reativar Valdir Schmitt' }));
    expect(pedidos.some((p) => p.url === '/api/admin/profissionais/p1/reativar')).toBe(true);
    primeiro.unmount();
    vi.unstubAllGlobals();

    simularFetch(() => json({ itens: [], temMais: false }));
    abrir('/admin/profissionais');
    expect(await screen.findByText('Nenhum profissional encontrado.')).toBeInTheDocument();
  });

  it('contas: contato mascarado, reativar a conta em análise; erro da API aparece', async () => {
    const { pedidos } = simularFetch((pedido) =>
      pedido.metodo === 'POST'
        ? problema(409, 'conta-ativa', 'Essa conta já está ativa.')
        : json({
            itens: [
              CONTA,
              {
                ...CONTA,
                id: 'u3',
                nome: 'Admin',
                papeis: ['ADMIN'],
                status: 'ativo',
                celular: null,
                email: null,
              },
            ],
            temMais: false,
          }),
    );
    const { container } = abrir('/admin/contas');

    expect(await screen.findByText('(47) 9****-0001 · b***@teste.coe.local')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Suspender Admin' })).not.toBeInTheDocument();
    await semViolacoes(container);
    await userEvent.click(screen.getByRole('button', { name: 'Reativar Bruna Teste' }));

    expect(await screen.findByText('Essa conta já está ativa.')).toBeInTheDocument();
    expect(pedidos.some((p) => p.url === '/api/admin/usuarios/u2/reativar')).toBe(true);
  });

  it('contas vazias e erro ao carregar', async () => {
    simularFetch(() => json({ itens: [], temMais: false }));
    const primeiro = abrir('/admin/contas');
    expect(await screen.findByText('Nenhuma conta encontrada.')).toBeInTheDocument();
    primeiro.unmount();
    vi.unstubAllGlobals();

    simularFetch(() => problema(404, 'nao-encontrado', 'Painel indisponível.'));
    abrir('/admin');
    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });
});
