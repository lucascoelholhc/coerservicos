import { Link } from 'react-router';

import type { ProfissionalNaBusca } from '../../api/tipos';
import { caminhoDoPerfil } from '../../caminhos';
import { Avatar } from '../../componentes/Avatar/Avatar';
import { Ilustracao, temIlustracao } from '../../componentes/Ilustracao/Ilustracao';
import { Reputacao, SeloDocumento, SeloNr10 } from '../../componentes/Selos/Selos';
import { formatarReais } from '../../formatacao/dinheiro';
import { Icone } from '../../icones/Icone';
import estilos from './Busca.module.css';
import { textoDaExperiencia, textoDasProfissoes, textoDoProximoLivre } from './textos';

interface CartaoProps {
  profissional: ProfissionalNaBusca;
  nomeDaProfissao: (codigo: string) => string;
  /** Nome da cidade escolhida no filtro (a distância é até ela). */
  cidadeBuscada?: string;
  hoje: string;
  /** A busca de onde veio (o perfil volta para ela). */
  busca: string;
  /** Serviço do filtro: se for uma especialidade, é ela que aparece no cartão. */
  servicoBuscado?: string;
}

/** Como o backend compara (f_sem_acento): sem acento e sem diferença de maiúsculas. */
function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** A especialidade que o cartão mostra: a do serviço buscado, senão a primeira que o profissional escolheu. */
function especialidadeDoCartao(especialidades: readonly string[], servicoBuscado?: string): string | undefined {
  const alvo = servicoBuscado === undefined ? undefined : semAcento(servicoBuscado);
  const buscada = especialidades.find((e) => alvo !== undefined && semAcento(e) === alvo);
  return buscada ?? especialidades[0];
}

function textoDoLugar(profissional: ProfissionalNaBusca, cidadeBuscada?: string): string {
  const mora = `Mora em ${profissional.cidade.nome}`;
  if (profissional.distanciaKm === null || cidadeBuscada === undefined) {
    return mora;
  }
  const km = Math.round(Number(profissional.distanciaKm));
  return km < 1 ? `${mora}, na cidade buscada` : `${mora}, a ${km} km de ${cidadeBuscada}`;
}

/** Cartão da lista (protótipo: proCard). O link do nome cobre o cartão inteiro. */
export function CartaoDoProfissional({ profissional, nomeDaProfissao, cidadeBuscada, hoje, busca, servicoBuscado }: CartaoProps) {
  const especialidade = especialidadeDoCartao(profissional.especialidades, servicoBuscado);
  const trabalho = textoDasProfissoes([profissional.profissao, ...profissional.outrasProfissoes], nomeDaProfissao);
  return (
    <article className={estilos.cartao}>
      <div className={estilos.cartaoFoto}>
        {temIlustracao(profissional.profissao) ? (
          <Ilustracao profissao={profissional.profissao} formato="1:1" />
        ) : (
          <span className={estilos.semIlustracao} />
        )}
        <span className={estilos.cartaoAvatar}>
          <Avatar nome={profissional.nome} tamanho="sm" />
        </span>
      </div>
      <div className={estilos.cartaoCorpo}>
        <h2 className={estilos.cartaoNome}>
          <Link className={estilos.cartaoLink} to={caminhoDoPerfil(profissional.id)} state={{ busca }}>
            {profissional.nome}
          </Link>
        </h2>
        <p className={estilos.apoio}>
          {trabalho}, {textoDaExperiencia(profissional.experienciaAnos)} de experiência
        </p>
        {especialidade !== undefined && (
          <p className={estilos.especialidade}>
            <strong>Especialista em {especialidade}</strong> <span className={estilos.apoio}>(informado pelo profissional)</span>
          </p>
        )}
        <p className={estilos.meta}>
          <SeloDocumento />
          {profissional.seloNr10 && <SeloNr10 />}
          {profissional.novoNaCoe && <Reputacao novoNaCoe />}
        </p>
        <p className={estilos.meta}>
          <span className={estilos.comIcone}>
            <Icone nome="pin" tamanho={16} />
            {textoDoLugar(profissional, cidadeBuscada)}
          </span>
        </p>
      </div>
      <div className={estilos.cartaoLado}>
        <p className={estilos.preco}>
          <span className={`valor ${estilos.valorDoPreco}`}>{formatarReais(profissional.valorDiaria)}</span>{' '}
          <span>por dia</span>
        </p>
        <p className={profissional.proximoDiaLivre ? estilos.livre : estilos.semLivre}>
          <Icone nome="cal" tamanho={17} />
          {textoDoProximoLivre(profissional.proximoDiaLivre, hoje)}
        </p>
      </div>
    </article>
  );
}
