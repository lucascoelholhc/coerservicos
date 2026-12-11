/**
 * Leitor do markdown dos termos e da política (docs/legal, fonte única do texto jurídico). Entende só o que esses
 * textos usam: títulos (#, ##, ###), parágrafos, listas com "-", tabelas e **negrito**. O resultado vira elementos
 * React (nunca HTML cru), então nada do arquivo é interpretado como código.
 */
export interface Trecho {
  texto: string;
  forte: boolean;
}

export type Bloco =
  | { tipo: 'titulo'; nivel: 2 | 3; texto: string; id: string }
  | { tipo: 'paragrafo'; trechos: Trecho[] }
  | { tipo: 'lista'; itens: Trecho[][] }
  | { tipo: 'tabela'; cabecalho: Trecho[][]; linhas: Trecho[][][] };

export interface TextoLegal {
  titulo: string;
  blocos: Bloco[];
}

export interface ItemDoSumario {
  texto: string;
  id: string;
  filhos: ItemDoSumario[];
}

/** Âncora sem acento: "2. Ação e preço" → "2-acao-e-preco". */
function ancora(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function trechos(linha: string): Trecho[] {
  return linha
    .split('**')
    .map((texto, i) => ({ texto, forte: i % 2 === 1 }))
    .filter((t) => t.texto !== '');
}

function celulas(linha: string): Trecho[][] {
  return linha
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => trechos(c.trim()));
}

/** Um grupo de linhas seguidas (nunca vazio). */
type Grupo = [string, ...string[]];

function comoGrupo(linhas: string[]): Grupo | undefined {
  const [primeira, ...resto] = linhas;
  return primeira === undefined ? undefined : [primeira, ...resto];
}

/** Junta as linhas em grupos separados por linha em branco. */
function grupos(markdown: string): Grupo[] {
  const resultado: Grupo[] = [];
  let atual: string[] = [];
  const fechar = () => {
    const grupo = comoGrupo(atual);
    if (grupo !== undefined) resultado.push(grupo);
    atual = [];
  };
  for (const linha of markdown.replace(/\r\n/g, '\n').split('\n')) {
    if (linha.trim() === '') {
      fechar();
    } else {
      atual.push(linha.trim());
    }
  }
  fechar();
  return resultado;
}

function bloco(linhas: Grupo, temSegundoNivel: boolean): Bloco {
  const primeira = linhas[0];
  const titulo = /^(#{2,3}) (.+)$/.exec(primeira);
  if (titulo?.[1] !== undefined && titulo[2] !== undefined) {
    const texto = titulo[2].trim();
    const nivel = titulo[1].length === 3 && temSegundoNivel ? 3 : 2;
    return { tipo: 'titulo', nivel, texto, id: ancora(texto) };
  }
  if (primeira.startsWith('- ')) {
    return { tipo: 'lista', itens: linhas.map((l) => trechos(l.slice(2))) };
  }
  if (primeira.startsWith('|')) {
    const [cabecalho, , ...linhasDaTabela] = linhas;
    return { tipo: 'tabela', cabecalho: celulas(cabecalho), linhas: linhasDaTabela.map(celulas) };
  }
  return { tipo: 'paragrafo', trechos: trechos(linhas.join(' ')) };
}

export function lerTextoLegal(markdown: string): TextoLegal {
  const todos = grupos(markdown);
  const inicio = todos.findIndex((g) => g[0].startsWith('# '));
  const grupoDoTitulo = todos[inicio];
  if (grupoDoTitulo === undefined) {
    throw new Error('Texto legal sem título de primeiro nível (# ...).');
  }
  const [linhaDoTitulo, ...depoisDoTitulo] = grupoDoTitulo;
  const titulo = linhaDoTitulo.slice(2).trim();
  const primeiroGrupo = comoGrupo(depoisDoTitulo);
  const resto: Grupo[] = [...(primeiroGrupo === undefined ? [] : [primeiroGrupo]), ...todos.slice(inicio + 1)];
  const temSegundoNivel = resto.some((g) => g[0].startsWith('## '));
  return { titulo, blocos: resto.map((g) => bloco(g, temSegundoNivel)) };
}

/** Títulos para o "Nesta página": os de segundo nível com os de terceiro dentro. */
export function sumario(texto: TextoLegal): ItemDoSumario[] {
  const itens: ItemDoSumario[] = [];
  let parte: ItemDoSumario | undefined;
  for (const b of texto.blocos) {
    if (b.tipo !== 'titulo') continue;
    const item: ItemDoSumario = { texto: b.texto, id: b.id, filhos: [] };
    if (b.nivel === 3 && parte !== undefined) {
      parte.filhos.push(item);
    } else {
      itens.push(item);
      parte = b.nivel === 2 ? item : undefined;
    }
  }
  return itens;
}
