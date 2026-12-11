import { chamar } from './cliente';
import type { Reclamacao } from './tipos';

/** Painel da equipe (FE-07, 10/12). Só ADMIN; a API confere o papel no banco. Só números e textos que a API manda. */
export interface VisaoGeral {
  verificacoesPendentes: number;
  fotosPendentes: number;
  reclamacoesAbertas: number;
  reclamacoesVencidas: number;
  denunciasAbertas: number;
  contasEmAnalise: number;
  alertasFinanceiros: number;
  profissionaisAtivos: number;
  contratosPagos: number;
}

export interface ReclamacaoNaFila {
  id: string;
  diariaId: string;
  data: string;
  motivo: Reclamacao['motivo'];
  status: Reclamacao['status'];
  prazoDecisaoEm: string;
  respondida: boolean;
  cliente: string;
  profissional: string;
}

export interface ProfissionalNoPainel {
  id: string;
  usuarioId: string;
  nome: string;
  profissao: string;
  cidade: { nome: string; uf: string } | null;
  status: string;
  faltasNaJanela: number;
  alertaFaltas: boolean;
  notaMedia: string | number | null;
  totalAvaliacoes: number;
}

export interface ContaNoPainel {
  id: string;
  nome: string;
  papeis: string[];
  status: string;
  motivoStatus: string | null;
  celular: string | null;
  email: string | null;
  celularConfirmado: boolean;
  emailConfirmado: boolean;
  criadoEm: string;
}

export interface Pagina<T> {
  itens: T[];
  temMais: boolean;
}

function consulta(filtros: Record<string, string | number | undefined>): string {
  const parametros = new URLSearchParams();
  for (const [chave, valor] of Object.entries(filtros)) {
    if (valor !== undefined && valor !== '') parametros.set(chave, String(valor));
  }
  const texto = parametros.toString();
  return texto === '' ? '' : `?${texto}`;
}

export function buscarVisaoGeral(sinal?: AbortSignal): Promise<VisaoGeral> {
  return chamar<VisaoGeral>('/admin/visao-geral', { sinal });
}

export function listarReclamacoes(pagina: number, sinal?: AbortSignal): Promise<Pagina<ReclamacaoNaFila>> {
  return chamar<Pagina<ReclamacaoNaFila>>(`/admin/disputas${consulta({ pagina })}`, { sinal });
}

export function buscarReclamacaoDaEquipe(id: string, sinal?: AbortSignal): Promise<Reclamacao> {
  return chamar<Reclamacao>(`/admin/disputas/${encodeURIComponent(id)}`, { sinal });
}

export function decidirReclamacao(
  id: string,
  favor: 'cliente' | 'profissional',
  justificativa: string,
): Promise<Reclamacao> {
  return chamar<Reclamacao>(`/admin/disputas/${encodeURIComponent(id)}/decisao`, {
    metodo: 'POST',
    corpo: { favor, justificativa: justificativa.trim() },
  });
}

export function listarProfissionais(
  filtros: { busca?: string; status?: string; pagina: number },
  sinal?: AbortSignal,
): Promise<Pagina<ProfissionalNoPainel>> {
  return chamar<Pagina<ProfissionalNoPainel>>(`/admin/profissionais${consulta(filtros)}`, { sinal });
}

export async function suspenderProfissional(id: string, motivo: string): Promise<void> {
  await chamar<unknown>(`/admin/profissionais/${encodeURIComponent(id)}/suspender`, {
    metodo: 'POST',
    corpo: { motivo: motivo.trim() },
  });
}

export async function reativarProfissional(id: string): Promise<void> {
  await chamar<unknown>(`/admin/profissionais/${encodeURIComponent(id)}/reativar`, { metodo: 'POST' });
}

export function listarContas(
  filtros: { busca?: string; papel?: string; status?: string; pagina: number },
  sinal?: AbortSignal,
): Promise<Pagina<ContaNoPainel>> {
  return chamar<Pagina<ContaNoPainel>>(`/admin/usuarios${consulta(filtros)}`, { sinal });
}

export async function suspenderConta(id: string, motivo: string): Promise<void> {
  await chamar<unknown>(`/admin/usuarios/${encodeURIComponent(id)}/suspender`, {
    metodo: 'POST',
    corpo: { motivo: motivo.trim() },
  });
}

export async function reativarConta(id: string): Promise<void> {
  await chamar<unknown>(`/admin/usuarios/${encodeURIComponent(id)}/reativar`, { metodo: 'POST' });
}
