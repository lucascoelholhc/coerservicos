import { describe, expect, it } from 'vitest';

import { lerTextoLegal, sumario } from './textoLegal';

const EXEMPLO = `# Termos de exemplo

**Versão 1.0.** Vigente a partir de hoje.

Primeiro parágrafo
continua na linha de baixo.

## Parte um

### 1. Quem somos

1.1. A **COE** aproxima pessoas.

- **Conta**: o cadastro.
- **Diária**: um dia.

### 2. Ação e preço

| Dado | Prazo |
| --- | --- |
| Códigos | **15 dias** |
| IP | 6 meses |
`;

describe('lerTextoLegal', () => {
  it('lê título, parágrafos com negrito, listas, tabela e títulos com âncora sem acento', () => {
    const texto = lerTextoLegal(EXEMPLO);

    expect(texto.titulo).toBe('Termos de exemplo');
    expect(texto.blocos[0]).toEqual({
      tipo: 'paragrafo',
      trechos: [
        { texto: 'Versão 1.0.', forte: true },
        { texto: ' Vigente a partir de hoje.', forte: false },
      ],
    });
    expect(texto.blocos[1]).toEqual({
      tipo: 'paragrafo',
      trechos: [{ texto: 'Primeiro parágrafo continua na linha de baixo.', forte: false }],
    });
    expect(texto.blocos[2]).toEqual({ tipo: 'titulo', nivel: 2, texto: 'Parte um', id: 'parte-um' });
    expect(texto.blocos[3]).toEqual({ tipo: 'titulo', nivel: 3, texto: '1. Quem somos', id: '1-quem-somos' });
    expect(texto.blocos[5]).toEqual({
      tipo: 'lista',
      itens: [
        [
          { texto: 'Conta', forte: true },
          { texto: ': o cadastro.', forte: false },
        ],
        [
          { texto: 'Diária', forte: true },
          { texto: ': um dia.', forte: false },
        ],
      ],
    });
    expect(texto.blocos[6]).toMatchObject({ tipo: 'titulo', id: '2-acao-e-preco' });
    expect(texto.blocos[7]).toEqual({
      tipo: 'tabela',
      cabecalho: [[{ texto: 'Dado', forte: false }], [{ texto: 'Prazo', forte: false }]],
      linhas: [
        [[{ texto: 'Códigos', forte: false }], [{ texto: '15 dias', forte: true }]],
        [[{ texto: 'IP', forte: false }], [{ texto: '6 meses', forte: false }]],
      ],
    });
  });

  it('sem "##", os "###" viram o segundo nível (a página não pula de h1 para h3)', () => {
    const texto = lerTextoLegal('# Política\n\n### 1. Quem cuida\n\nTexto.\n\n### 2. Direitos\n');

    expect(texto.blocos.flatMap((b) => (b.tipo === 'titulo' ? [b.nivel] : []))).toEqual([2, 2]);
  });

  it('texto sem título de primeiro nível é recusado (o arquivo de origem está errado)', () => {
    expect(() => lerTextoLegal('Só um parágrafo.')).toThrow(/título/);
  });

  it('sumário: os títulos de segundo nível com os de terceiro dentro', () => {
    expect(sumario(lerTextoLegal(EXEMPLO))).toEqual([
      {
        texto: 'Parte um',
        id: 'parte-um',
        filhos: [
          { texto: '1. Quem somos', id: '1-quem-somos', filhos: [] },
          { texto: '2. Ação e preço', id: '2-acao-e-preco', filhos: [] },
        ],
      },
    ]);
  });

  it('sumário: título de terceiro nível antes de qualquer segundo fica no primeiro nível do sumário', () => {
    const texto = lerTextoLegal('# T\n\n### Solto\n\n## Parte\n\n### Dentro\n');

    expect(sumario(texto)).toEqual([
      { texto: 'Solto', id: 'solto', filhos: [] },
      { texto: 'Parte', id: 'parte', filhos: [{ texto: 'Dentro', id: 'dentro', filhos: [] }] },
    ]);
  });
});
