import { describe, expect, it } from 'vitest';

import { json, simularFetch } from '../teste/fetchSimulado';
import { avaliar, buscarAvaliacaoDoContrato } from './avaliacoes';
import { cancelarDia } from './diarias';
import {
  abrirReclamacao,
  buscarReclamacao,
  enviarFotoDaReclamacao,
  escolherDemaisDiarias,
  responderReclamacao,
} from './reclamacoes';

describe('API da reclamação, do cancelamento e da avaliação', () => {
  it('chama as rotas certas com o método e o corpo certos', async () => {
    const { pedidos } = simularFetch(() => json({ id: 'r1' }));
    const sinal = new AbortController().signal;

    await abrirReclamacao({ diariaId: 'd1', motivo: 'qualidade', descricao: ' Ficou torto o reboco. ' });
    await enviarFotoDaReclamacao('r 1', new File(['x'], 'f.jpg', { type: 'image/jpeg' }));
    await buscarReclamacao('r1', sinal);
    await responderReclamacao('r1', ' Volto para arrumar. ');
    await escolherDemaisDiarias('r1', 'cancelar');
    await cancelarDia('d 1');
    await avaliar({ contratoId: 'c1', nota: 5, comentario: '  ' });
    await avaliar({ contratoId: 'c1', nota: 4, comentario: ' Caprichoso. ' });
    await buscarAvaliacaoDoContrato('c 1', sinal);

    expect(pedidos.map((p) => `${p.metodo} ${p.url}`)).toEqual([
      'POST /api/disputas',
      'POST /api/disputas/fotos',
      'GET /api/disputas/r1',
      'POST /api/disputas/r1/resposta',
      'POST /api/disputas/r1/demais-diarias',
      'POST /api/diarias/d%201/cancelar',
      'POST /api/avaliacoes',
      'POST /api/avaliacoes',
      'GET /api/avaliacoes/contratos/c%201',
    ]);
    expect(JSON.parse(pedidos[0]?.corpo ?? '{}')).toEqual({
      diariaId: 'd1',
      motivo: 'qualidade',
      descricao: 'Ficou torto o reboco.',
    });
    expect(JSON.parse(pedidos[3]?.corpo ?? '{}')).toEqual({ texto: 'Volto para arrumar.' });
    expect(JSON.parse(pedidos[4]?.corpo ?? '{}')).toEqual({ acao: 'cancelar' });
    expect(JSON.parse(pedidos[6]?.corpo ?? '{}')).toEqual({ contratoId: 'c1', nota: 5 });
    expect(JSON.parse(pedidos[7]?.corpo ?? '{}')).toEqual({ contratoId: 'c1', nota: 4, comentario: 'Caprichoso.' });
  });
});
