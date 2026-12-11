import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Reclamacao as DadosDaReclamacao } from '../../api/tipos';
import { semViolacoes } from '../../teste/axe';
import { HOST_DO_BUCKET_LOCAL } from '../../teste/dadosDaBusca';
import { json, problema, simularFetch } from '../../teste/fetchSimulado';
import { Reclamacao } from './Reclamacao';
import { Reclamar } from './Reclamar';

export const RECLAMACAO: DadosDaReclamacao = {
  id: 'r1',
  diariaId: 'd1',
  contratoId: 'c1',
  data: '2026-10-26',
  motivo: 'qualidade',
  descricao: 'O reboco ficou torto na parede da sala.',
  status: 'aberta',
  respostaProfissional: null,
  respondidaEm: null,
  prazoDecisaoEm: '2026-10-28T15:00:00Z',
  favor: null,
  justificativa: null,
  decididaEm: null,
  demaisDiarias: null,
  podeEscolherDemais: false,
  valorDoDia: '308.00',
  cliente: 'Ana S.',
  profissional: 'Valdir S.',
  criadoEm: '2026-10-26T15:00:00Z',
  souCliente: true,
  fotos: [
    {
      id: 'f1',
      url: `${HOST_DO_BUCKET_LOCAL}/coe-arquivos-local/disputa/123e4567-e89b-12d3-a456-426614174000.jpg?X-Amz-Signature=x`,
      expiraEm: '2099-01-01T00:00:00Z',
      doCliente: true,
    },
  ],
};

const [FOTO] = RECLAMACAO.fotos;
if (!FOTO) throw new Error('RECLAMACAO sem fotos');

function OndeEstou() {
  return <p>{`Fui para ${useLocation().pathname}`}</p>;
}

function abrir(caminho: string) {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[caminho]}>
        <Routes>
          <Route path="/diarias/:id/reclamar" element={<Reclamar />} />
          <Route path="/reclamacoes/:id" element={<Reclamacao />} />
          <Route path="*" element={<OndeEstou />} />
        </Routes>
      </MemoryRouter>
    </StrictMode>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('Reclamar do dia', () => {
  it('sem motivo e sem texto: avisa nos campos e não chama a API', async () => {
    const { pedidos } = simularFetch(() => json(RECLAMACAO));
    const { container } = abrir('/diarias/d1/reclamar');

    await userEvent.click(screen.getByRole('button', { name: 'Enviar reclamação' }));

    expect(screen.getByText('Escolha o que aconteceu.')).toBeInTheDocument();
    expect(screen.getByText('Conte o que aconteceu (10 letras ou mais).')).toBeInTheDocument();
    expect(pedidos).toHaveLength(0);
    await semViolacoes(container);
  });

  it('manda motivo, texto e a foto e vai para a reclamação', async () => {
    const { pedidos } = simularFetch(() => json(RECLAMACAO, 201));
    abrir('/diarias/d1/reclamar');

    await userEvent.click(screen.getByRole('radio', { name: 'O serviço ficou mal feito' }));
    await userEvent.type(screen.getByLabelText('Conte o que aconteceu'), 'O reboco ficou torto na parede.');
    await userEvent.upload(screen.getByLabelText('Foto (se tiver)'), new File(['x'], 'parede.jpg', { type: 'image/jpeg' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar reclamação' }));

    expect(await screen.findByText('Recebemos sua reclamação. O profissional pode responder.')).toBeInTheDocument();
    expect(pedidos.map((p) => `${p.metodo} ${p.url}`).slice(0, 2)).toEqual(['POST /api/disputas', 'POST /api/disputas/fotos']);
    expect(JSON.parse(pedidos[0]?.corpo ?? '{}')).toEqual({
      diariaId: 'd1',
      motivo: 'qualidade',
      descricao: 'O reboco ficou torto na parede.',
    });
  });

  it('reclamação criada, mas a foto falha: fica na tela, avisa e oferece ver a reclamação', async () => {
    simularFetch((pedido) =>
      pedido.url === '/api/disputas/fotos'
        ? problema(415, 'arquivo-tipo-invalido', 'Mande uma foto em JPEG, PNG ou WebP.')
        : json(RECLAMACAO, 201),
    );
    abrir('/diarias/d1/reclamar');

    await userEvent.click(screen.getByRole('radio', { name: 'O serviço ficou mal feito' }));
    await userEvent.type(screen.getByLabelText('Conte o que aconteceu'), 'O reboco ficou torto na parede.');
    await userEvent.upload(screen.getByLabelText('Foto (se tiver)'), new File(['x'], 'parede.jpg', { type: 'image/jpeg' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar reclamação' }));

    expect(
      await screen.findByText('Sua reclamação foi enviada, mas a foto não: Mande uma foto em JPEG, PNG ou WebP.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver a reclamação' })).toHaveAttribute('href', '/reclamacoes/r1');
  });

  it('a API recusa (antes do dia): a mensagem aparece', async () => {
    simularFetch(() => problema(422, 'reclamacao-antes-do-dia', 'Só dá para reclamar a partir do dia da diária.'));
    abrir('/diarias/d1/reclamar');

    await userEvent.click(screen.getByRole('radio', { name: 'Outro problema' }));
    await userEvent.type(screen.getByLabelText('Conte o que aconteceu'), 'Quero avisar antes do dia.');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar reclamação' }));

    expect(await screen.findByText('Só dá para reclamar a partir do dia da diária.')).toBeInTheDocument();
  });
});

describe('Reclamação', () => {
  it('cliente: situação, motivo, texto, prazo e a foto do bucket', async () => {
    simularFetch(() => json(RECLAMACAO));
    const { container } = abrir('/reclamacoes/r1');

    expect(await screen.findByText('Recebemos sua reclamação. O profissional pode responder.')).toBeInTheDocument();
    expect(screen.getByText('O serviço ficou mal feito')).toBeInTheDocument();
    expect(screen.getByText('O reboco ficou torto na parede da sala.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Foto 1, mandada pelo cliente' })).toHaveAttribute(
      'src',
      RECLAMACAO.fotos[0]?.url,
    );
    expect(screen.queryByRole('heading', { name: 'Sua resposta' })).not.toBeInTheDocument();
    await semViolacoes(container);
  });

  it('profissional responde uma vez', async () => {
    const { pedidos } = simularFetch((pedido) =>
      pedido.metodo === 'POST'
        ? json({ ...RECLAMACAO, souCliente: false, respostaProfissional: 'Volto amanhã para arrumar.' })
        : json({ ...RECLAMACAO, souCliente: false }),
    );
    abrir('/reclamacoes/r1');

    await userEvent.type(await screen.findByLabelText('O que você quer contar'), 'Volto amanhã para arrumar.');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar resposta' }));

    expect(await screen.findByText('Volto amanhã para arrumar.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sua resposta' })).not.toBeInTheDocument();
    expect(pedidos.at(-1)?.url).toBe('/api/disputas/r1/resposta');
  });

  it('falta confirmada: o cliente escolhe cancelar os outros dias', async () => {
    const falta: DadosDaReclamacao = {
      ...RECLAMACAO,
      motivo: 'nao_compareceu',
      status: 'favor_cliente',
      favor: 'cliente',
      justificativa: 'O profissional não apareceu.',
      podeEscolherDemais: true,
      fotos: [],
    };
    const { pedidos } = simularFetch((pedido) =>
      pedido.metodo === 'POST' ? json({ ...falta, podeEscolherDemais: false, demaisDiarias: 'cancelar' }) : json(falta),
    );
    abrir('/reclamacoes/r1');

    expect(await screen.findByText(/Decidido a seu favor/)).toBeInTheDocument();
    expect(screen.getByText(/Valor que volta para você/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar os outros dias' }));

    expect(JSON.parse(pedidos.at(-1)?.corpo ?? '{}')).toEqual({ acao: 'cancelar' });
    expect(await screen.findByText('Nenhuma foto ainda.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar os outros dias' })).not.toBeInTheDocument();
  });

  it('manda mais uma foto e mostra a lista atualizada; erro de foto vira aviso', async () => {
    let fotos = 1;
    simularFetch((pedido) => {
      if (pedido.url === '/api/disputas/fotos') {
        fotos += 1;
        return fotos > 2 ? problema(422, 'limite-de-fotos', 'Cada lado manda até 5 fotos na reclamação.') : json({});
      }
      const lista = Array.from({ length: Math.min(fotos, 2) }, (_, i) => ({ ...FOTO, id: `f${i}` }));
      return json({ ...RECLAMACAO, fotos: lista });
    });
    abrir('/reclamacoes/r1');

    const campo = await screen.findByLabelText('Mandar uma foto');
    await userEvent.upload(campo, new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByRole('img', { name: 'Foto 2, mandada pelo cliente' })).toBeInTheDocument();

    await userEvent.upload(screen.getByLabelText('Mandar uma foto'), new File(['x'], 'b.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByText('Cada lado manda até 5 fotos na reclamação.')).toBeInTheDocument();
  });

  it('erro ao carregar: Tentar de novo', async () => {
    simularFetch(() => problema(404, 'nao-encontrado', 'Reclamação não encontrada.'));
    abrir('/reclamacoes/r1');

    expect(await screen.findByText('Reclamação não encontrada.')).toBeInTheDocument();
  });
});
