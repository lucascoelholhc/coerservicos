import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { CadastroDoProfissional } from '../../api/tipos';
import { semViolacoes } from '../../teste/axe';
import { CADASTRO_VAZIO } from '../../teste/dadosDoCadastro';
import { json, problema, simularFetch } from '../../teste/fetchSimulado';
import { EditorDeEspecialidades } from './EditorDeEspecialidades';

const CADASTRO: CadastroDoProfissional = {
  ...CADASTRO_VAZIO,
  profissao: 'pedreiro',
  servicos: [
    { profissao: 'pedreiro', nome: 'Alvenaria' },
    { profissao: 'pedreiro', nome: 'Reboco' },
    { profissao: 'pedreiro', nome: 'Acabamento' },
    { profissao: 'pedreiro', nome: 'Contrapiso' },
  ],
  especialidades: [{ profissao: 'pedreiro', servico: 'Reboco', anos: 6, frase: null }],
};

describe('EditorDeEspecialidades', () => {
  it('mostra as já salvas, deixa escolher até 3 entre os serviços marcados e salva com anos e frase', async () => {
    const { pedidos } = simularFetch(() => json({ ...CADASTRO, especialidades: [] }));
    const aoSalvar = vi.fn();
    const { container } = render(<EditorDeEspecialidades cadastro={CADASTRO} aoSalvar={aoSalvar} />);

    expect(screen.getByRole('checkbox', { name: 'Reboco' })).toBeChecked();
    expect(screen.getByLabelText('Anos em Reboco')).toHaveValue('6');
    expect(screen.getByText(/aparece no seu perfil como informado por você/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('checkbox', { name: 'Alvenaria' }));
    await userEvent.type(screen.getByLabelText('Anos em Alvenaria'), '12');
    await userEvent.type(screen.getByLabelText('Uma frase sobre Alvenaria (opcional)'), 'Parede no prumo.');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Acabamento' }));
    await userEvent.type(screen.getByLabelText('Anos em Acabamento'), '3');
    // já são 3: a quarta não pode ser marcada
    expect(screen.getByRole('checkbox', { name: 'Contrapiso' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Salvar especialidades' }));

    const pedido = pedidos.find((p) => p.url === '/api/profissional/cadastro/especialidades');
    expect(pedido?.metodo).toBe('PUT');
    expect(JSON.parse(pedido?.corpo ?? '{}')).toEqual({
      itens: [
        { profissao: 'pedreiro', servico: 'Reboco', anos: 6, frase: null },
        { profissao: 'pedreiro', servico: 'Alvenaria', anos: 12, frase: 'Parede no prumo.' },
        { profissao: 'pedreiro', servico: 'Acabamento', anos: 3, frase: null },
      ],
    });
    expect(await screen.findByText('Especialidades salvas.')).toBeInTheDocument();
    expect(aoSalvar).toHaveBeenCalledTimes(1);
    await semViolacoes(container);
  });

  it('anos em branco: avisa no campo e não chama a API', async () => {
    const { pedidos } = simularFetch(() => json(CADASTRO));
    render(<EditorDeEspecialidades cadastro={{ ...CADASTRO, especialidades: [] }} aoSalvar={vi.fn()} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Alvenaria' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar especialidades' }));

    expect(screen.getByLabelText('Anos em Alvenaria')).toHaveAccessibleDescription('Diga há quantos anos (de 0 a 60).');
    expect(pedidos).toHaveLength(0);
  });

  it('frase com contato: a mensagem da API aparece', async () => {
    simularFetch(() => problema(422, 'texto-com-contato', 'Tire o telefone, e-mail ou rede social do texto.'));
    render(<EditorDeEspecialidades cadastro={CADASTRO} aoSalvar={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Salvar especialidades' }));

    expect(await screen.findByText('Tire o telefone, e-mail ou rede social do texto.')).toBeInTheDocument();
  });

  it('sem serviços marcados: explica que primeiro marca os serviços', () => {
    render(<EditorDeEspecialidades cadastro={{ ...CADASTRO, servicos: [], especialidades: [] }} aoSalvar={vi.fn()} />);

    expect(screen.getByText(/Marque primeiro os serviços que você faz/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Salvar especialidades' })).not.toBeInTheDocument();
  });
});
