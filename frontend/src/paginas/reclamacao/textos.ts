import type { MotivoDaReclamacao, SituacaoDaReclamacao } from '../../api/tipos';

/** Os motivos como a pessoa fala (os códigos são os da API). */
export const MOTIVOS: Record<MotivoDaReclamacao, string> = {
  nao_compareceu: 'O profissional não veio',
  servico_incompleto: 'O serviço ficou pela metade',
  qualidade: 'O serviço ficou mal feito',
  dano: 'Algo foi danificado',
  outro: 'Outro problema',
};

/** Em que pé está, do jeito que cada lado entende. */
export function textoDaSituacao(situacao: SituacaoDaReclamacao, souCliente: boolean): string {
  switch (situacao) {
    case 'aberta':
      return souCliente ? 'Recebemos sua reclamação. O profissional pode responder.' : 'O cliente reclamou deste dia.';
    case 'em_analise':
      return 'A equipe COE está analisando.';
    case 'favor_cliente':
      return souCliente
        ? 'Decidido a seu favor: o que você pagou por este dia volta para você.'
        : 'Decidido a favor do cliente: o valor deste dia volta para ele.';
    case 'favor_profissional':
      return souCliente
        ? 'Decidido a favor do profissional: o valor deste dia foi liberado para ele.'
        : 'Decidido a seu favor: o valor deste dia foi liberado para você.';
    case 'cancelada':
      return 'Reclamação encerrada.';
  }
}

export const EM_ABERTO: readonly SituacaoDaReclamacao[] = ['aberta', 'em_analise'];
