import { TEMPO_DO_UPLOAD_MS } from './cadastroProfissional';
import { chamar } from './cliente';
import type { MotivoDaReclamacao, Reclamacao } from './tipos';

/**
 * Reclamação de um dia (DOM-09): o cliente abre (a partir do dia da diária) e manda fotos; o profissional responde
 * uma vez; depois da falta confirmada, o cliente escolhe o que fazer com as outras diárias. A API decide tudo.
 */
const BASE = '/disputas';

export function abrirReclamacao(pedido: {
  diariaId: string;
  motivo: MotivoDaReclamacao;
  descricao: string;
}): Promise<Reclamacao> {
  return chamar<Reclamacao>(BASE, { metodo: 'POST', corpo: { ...pedido, descricao: pedido.descricao.trim() } });
}

/** Uma foto por vez (JPEG, PNG ou WebP), do cliente ou do profissional, antes da decisão. */
export async function enviarFotoDaReclamacao(id: string, arquivo: File): Promise<void> {
  const corpo = new FormData();
  corpo.append('disputa', id);
  corpo.append('arquivo', arquivo);
  await chamar<unknown>(`${BASE}/fotos`, {
    metodo: 'POST',
    corpo,
    tempoLimiteMs: TEMPO_DO_UPLOAD_MS,
  });
}

export function buscarReclamacao(id: string, sinal?: AbortSignal): Promise<Reclamacao> {
  return chamar<Reclamacao>(`${BASE}/${encodeURIComponent(id)}`, { sinal });
}

export function responderReclamacao(id: string, texto: string): Promise<Reclamacao> {
  return chamar<Reclamacao>(`${BASE}/${encodeURIComponent(id)}/resposta`, {
    metodo: 'POST',
    corpo: { texto: texto.trim() },
  });
}

export function escolherDemaisDiarias(id: string, acao: 'manter' | 'cancelar'): Promise<Reclamacao> {
  return chamar<Reclamacao>(`${BASE}/${encodeURIComponent(id)}/demais-diarias`, { metodo: 'POST', corpo: { acao } });
}
