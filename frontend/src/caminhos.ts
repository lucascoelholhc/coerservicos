/** Rotas do front num lugar só: menu, herói, rodapé, páginas e testes usam estas constantes. */
export const CAMINHOS = {
  inicio: '/',
  busca: '/busca',
  perfil: '/profissionais',
  entrar: '/entrar',
  criarConta: '/criar-conta',
  criarContaCliente: '/criar-conta/cliente',
  criarContaProfissional: '/criar-conta/profissional',
  cadastro: '/cadastro',
  admin: '/admin',
  adminReclamacoes: '/admin/reclamacoes',
  adminProfissionais: '/admin/profissionais',
  adminContas: '/admin/contas',
  adminVerificacao: '/admin/verificacao',
  adminFinanceiro: '/admin/financeiro',
  adminFotos: '/admin/fotos',
  adminConfiguracao: '/admin/configuracao',
  conta: '/conta',
  confirmarCelular: '/conta/confirmar-celular',
  codigoNoLogin: '/conta/codigo-no-login',
  trocarSenha: '/conta/trocar-senha',
  recolocarContato: '/conta/recolocar-contato',
  esqueciSenha: '/esqueci-senha',
  redefinirSenha: '/redefinir-senha',
  confirmarEmail: '/confirmar-email',
  provarEmail: '/provar-email',
  termos: '/termos',
  privacidade: '/privacidade',
  comoFunciona: '/como-funciona',
  paraProfissionais: '/para-profissionais',
  contratar: '/contratar',
  contratos: '/contratos',
  mensagens: '/mensagens',
  conversar: '/conversar',
  profissionalHoje: '/profissional',
  profissionalAgenda: '/profissional/agenda',
  profissionalDinheiro: '/profissional/dinheiro',
  profissionalPerfil: '/profissional/perfil',
  profissionalContratos: '/profissional/contratos',
  profissionalTerminar: '/profissional/terminar',
} as const;

/** Um contrato visto pelo profissional (endereço e celular só depois do pagamento). */
export function caminhoDoContratoDoProfissional(id: string): string {
  return `${CAMINHOS.profissionalContratos}/${encodeURIComponent(id)}`;
}

/** "Terminei o dia" de uma diária. */
export function caminhoDeTerminar(diaria: string): string {
  return `${CAMINHOS.profissionalTerminar}/${encodeURIComponent(diaria)}`;
}

/** Seções do Início abertas por âncora (o Router rola até elas, sem recarregar). */
export const SECOES_DO_INICIO = {
  categorias: '/#categorias',
  comoFunciona: '/#como-funciona',
  paraProfissionais: '/#para-profissionais',
} as const;

/** /busca com os filtros escolhidos: código da profissão e código IBGE da cidade (vazios ficam de fora). */
export function caminhoDaBusca(filtros: { profissao?: string; cidade?: string }): string {
  const consulta = new URLSearchParams();
  if (filtros.profissao) {
    consulta.set('profissao', filtros.profissao);
  }
  if (filtros.cidade) {
    consulta.set('cidade', filtros.cidade);
  }
  const texto = consulta.toString();
  return texto === '' ? CAMINHOS.busca : `${CAMINHOS.busca}?${texto}`;
}

/** Uma reclamação vista e decidida pela equipe. */
export function caminhoDaReclamacaoDaEquipe(id: string): string {
  return `${CAMINHOS.adminReclamacoes}/${encodeURIComponent(id)}`;
}

/** Detalhe de um cadastro na verificação do admin. */
export function caminhoDaVerificacao(id: string): string {
  return `${CAMINHOS.adminVerificacao}/${encodeURIComponent(id)}`;
}

/** Perfil público de um profissional (DOM-04); o id é o do perfil, nunca o da conta. */
export function caminhoDoPerfil(id: string): string {
  return `${CAMINHOS.perfil}/${encodeURIComponent(id)}`;
}

/** Contratar um profissional (FE-05): o id é o do perfil público. */
export function caminhoDeContratar(perfil: string): string {
  return `${CAMINHOS.contratar}/${encodeURIComponent(perfil)}`;
}

/** Reclamar de um dia (cliente, a partir do dia da diária). */
export function caminhoDeReclamar(diaria: string): string {
  return `/diarias/${encodeURIComponent(diaria)}/reclamar`;
}

/** Uma reclamação (cliente e profissional da diária). */
export function caminhoDaReclamacao(id: string): string {
  return `/reclamacoes/${encodeURIComponent(id)}`;
}

/** Um contrato do cliente: pagamento, contato liberado e diárias. */
export function caminhoDoContrato(id: string): string {
  return `${CAMINHOS.contratos}/${encodeURIComponent(id)}`;
}

/** Uma conversa do chat. */
export function caminhoDaConversa(id: string): string {
  return `${CAMINHOS.mensagens}/${encodeURIComponent(id)}`;
}

/** Abre (ou reabre) a conversa com o profissional e vai para ela. */
export function caminhoDeConversarCom(perfil: string): string {
  return `${CAMINHOS.conversar}/${encodeURIComponent(perfil)}`;
}
