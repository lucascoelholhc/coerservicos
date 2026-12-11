import { chamar } from './cliente';
import type { SituacaoDaAvaliacao } from './tipos';

/** Avaliações (DOM-10): uma por lado por contrato, só depois de um dia liberado. A API decide se pode. */
export async function avaliar(pedido: { contratoId: string; nota: number; comentario: string }): Promise<void> {
  const comentario = pedido.comentario.trim();
  await chamar<unknown>('/avaliacoes', {
    metodo: 'POST',
    corpo:
      comentario === ''
        ? { contratoId: pedido.contratoId, nota: pedido.nota }
        : { contratoId: pedido.contratoId, nota: pedido.nota, comentario },
  });
}

export function buscarAvaliacaoDoContrato(contrato: string, sinal?: AbortSignal): Promise<SituacaoDaAvaliacao> {
  return chamar<SituacaoDaAvaliacao>(`/avaliacoes/contratos/${encodeURIComponent(contrato)}`, { sinal });
}
