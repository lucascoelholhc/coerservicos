import { describe, expect, it } from 'vitest';

import { json, simularFetch } from '../teste/fetchSimulado';
import {
  buscarReclamacaoDaEquipe,
  buscarVisaoGeral,
  decidirReclamacao,
  listarContas,
  listarProfissionais,
  listarReclamacoes,
  reativarConta,
  reativarProfissional,
  suspenderConta,
  suspenderProfissional,
} from './painelDaEquipe';

describe('API do painel da equipe', () => {
  it('chama as rotas certas, com filtros só quando preenchidos', async () => {
    const { pedidos } = simularFetch(() => json({ itens: [], temMais: false }));

    await buscarVisaoGeral();
    await listarReclamacoes(0);
    await buscarReclamacaoDaEquipe('r 1');
    await decidirReclamacao('r1', 'cliente', ' Profissional não apareceu. ');
    await listarProfissionais({ busca: 'val', status: '', pagina: 1 });
    await suspenderProfissional('p1', ' Faltas seguidas sem aviso. ');
    await reativarProfissional('p1');
    await listarContas({ pagina: 0 });
    await suspenderConta('u1', ' Tentou passar contato. ');
    await reativarConta('u1');

    expect(pedidos.map((p) => `${p.metodo} ${p.url}`)).toEqual([
      'GET /api/admin/visao-geral',
      'GET /api/admin/disputas?pagina=0',
      'GET /api/admin/disputas/r%201',
      'POST /api/admin/disputas/r1/decisao',
      'GET /api/admin/profissionais?busca=val&pagina=1',
      'POST /api/admin/profissionais/p1/suspender',
      'POST /api/admin/profissionais/p1/reativar',
      'GET /api/admin/usuarios?pagina=0',
      'POST /api/admin/usuarios/u1/suspender',
      'POST /api/admin/usuarios/u1/reativar',
    ]);
    expect(JSON.parse(pedidos[3]?.corpo ?? '{}')).toEqual({ favor: 'cliente', justificativa: 'Profissional não apareceu.' });
    expect(JSON.parse(pedidos[5]?.corpo ?? '{}')).toEqual({ motivo: 'Faltas seguidas sem aviso.' });
    expect(JSON.parse(pedidos[8]?.corpo ?? '{}')).toEqual({ motivo: 'Tentou passar contato.' });
  });

  it('sem filtro nenhum, sem "?"', async () => {
    const { pedidos } = simularFetch(() => json({ itens: [], temMais: false }));

    await listarContas({ busca: '', pagina: undefined as unknown as number });

    expect(pedidos[0]?.url).toBe('/api/admin/usuarios');
  });
});
