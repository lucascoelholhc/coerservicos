package br.com.coe.servicos.usuario;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import br.com.coe.servicos.usuario.validacao.CelularBrasileiro;
import br.com.coe.servicos.usuario.validacao.CepValido;
import br.com.coe.servicos.usuario.validacao.EmailValido;
import br.com.coe.servicos.usuario.validacao.NomeDePessoa;
import br.com.coe.servicos.usuario.validacao.SenhaPermitida;

/**
 * Pedido de cadastro de cliente (RF03). Só estes campos: qualquer outro no JSON é recusado (400),
 * então ninguém consegue mandar papel, status ou id (mass assignment).
 */
@SenhaPermitida
public record NovoClienteRequest(
        @NotBlank @NomeDePessoa String nome,
        @NotBlank @CelularBrasileiro String celular,
        @NotBlank @EmailValido String email,
        @NotBlank @CepValido String cep,
        @NotBlank String senha,
        @NotBlank @Size(max = 20) String versaoTermosAceita,

        @NotNull(message = MENSAGEM_MAIORIDADE) @AssertTrue(message = MENSAGEM_MAIORIDADE)
        Boolean declaroMaiorDeIdade,

        @Size(max = 64) String comprovanteCelular,
        @Size(max = 64) String comprovanteEmail) {

    /** Decisão de 10/12: quem cria a conta declara ter 18 anos ou mais, junto com o aceite dos termos. */
    static final String MENSAGEM_MAIORIDADE = "Para criar a conta é preciso ter 18 anos ou mais.";

    /** Só para testes do pacote: cadastro sem comprovante de posse, com a declaração de 18 anos ou mais. */
    NovoClienteRequest(String nome, String celular, String email, String cep, String senha, String versaoTermosAceita) {
        this(nome, celular, email, cep, senha, versaoTermosAceita, true, null, null);
    }

    /** Nunca mostra a senha nem os contatos (nem em log de depuração). */
    @Override
    public String toString() {
        return "NovoClienteRequest[dados omitidos]";
    }
}
