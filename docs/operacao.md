# Operação do campeonato

## Preparação de um evento

1. O administrador developer cria uma edição no painel de eventos. Ela começa em preparação.
2. Em **Configurações**, a organização define nome, data, local, abertura e encerramento das inscrições e da pesagem. Sem janelas completas, o sistema não abre esses fluxos.
3. Cadastre as categorias oficiais e confira seus nomes e ordem. Designe exatamente cinco juízes ativos, além dos perfis de credenciamento, pesagem, fotografia e coordenação necessários.
4. Abra o evento somente depois de revisar os prazos. Os horários são tratados no fuso de Fortaleza.

Datas de ensaio como **01/04/2027 08:00 a 08/04/2027 18:00** são somente para testes. O sistema aceita o instante inicial e final, rejeita datas impossíveis e bloqueia a operação enquanto o evento estiver em preparação. Um administrador pode registrar uma exceção fora do prazo em evento aberto, sempre com justificativa.

## Atendimento ao atleta

- Busque pelo nome antes de criar o cadastro. O endereço é opcional; o CEP auxilia o preenchimento e os campos continuam editáveis. O endereço é cifrado no banco.
- Inscreva o atleta nas categorias desejadas, informe o treinador e imprima a ficha individual. Confira a assinatura e registre a referência do documento físico.
- O pedido de cancelamento pode ser protocolado mesmo depois de sete dias. O sistema registra o prazo calculado desde a inscrição; a equipe deve analisar os direitos aplicáveis. Depois da pesagem ou do fechamento da categoria, o pedido permanece registrado para análise e não altera automaticamente resultados já apurados.
- Na pesagem, registre medidas, aptidão e número do atleta. O fotógrafo localiza o participante por número.

## Julgamento e súmula

Cada juiz salva seu rascunho e envia a nota individual. Rascunhos são privados. A nota enviada fica visível aos demais juízes e não é editada por eles. A coordenação fecha a súmula quando os cinco juízes ativos enviaram as notas para todos os atletas aptos e numerados. Ela informa a pontuação final, pois o cálculo e o desempate dependem do regulamento oficial ainda não confirmado. O fechamento cria uma versão com hash SHA-256; a reabertura exige justificativa e preserva a versão anterior.

## Acesso e segurança

- Usuários novos recebem senha temporária de ao menos seis caracteres e precisam alterá-la no primeiro acesso. Redefinições encerram sessões anteriores.
- A administração pode desativar uma conta, encerrando suas sessões e bloqueando acesso em todos os eventos. Reativar preserva o histórico.
- O segredo `AUTH_PEPPER` é necessário para validar senhas e derivar a chave de cifragem de endereços. Faça backup seguro antes de qualquer rotação: sem o segredo antigo, endereços já cifrados não poderão ser lidos.
- Não compartilhe contas. O administrador deve atribuir os papéis de cada evento individualmente.

## Antes do uso oficial

- Confirmar as datas, locais, categorias e regras oficiais de pontuação e desempate com a organização.
- Validar as políticas de backup, restauração e retenção de documentos com o serviço de banco e a hospedagem.
- A cópia manual da branch principal do Neon não substitui um backup da branch de desenvolvimento usada pelo serviço de teste. Antes de promover dados ou operar um evento real, configure backup da branch efetiva e execute uma restauração de ensaio em ambiente isolado.
- Executar um ensaio completo com representantes de cada perfil no ambiente de teste, incluindo impressão da ficha e da súmula e conferência em papel.

O botão **Imprimir / salvar PDF** usa a impressão do navegador. Os links **Baixar PDF** geram o documento no servidor para a ficha e para a súmula; confira o layout antes do evento oficial.
