# Bronze Up

Fundação do site institucional premium da Bronze Up, construída com Next.js, TypeScript e Tailwind CSS.

## Desenvolvimento

```bash
npm install
npm run dev
```

Abra `http://localhost:3000`.

As fotografias oficiais devem ser adicionadas em `public/images/bronze-up`. Consulte o README dessa pasta para nomes, proporções e direção de fotografia.

As metas mensais da clínica são compartilhadas entre dispositivos pelo Supabase. A área financeira também inclui catálogo versionado e rentabilidade por protocolo, com composição de 1 a 5 produtos por sessão e configuração de consumo elétrico individual para as máquinas Sunray e Fiorini. Informe a potência em watts e a tarifa em R$/kWh para calcular kWh e custo por hora; o custo proporcional à duração é registrado nos novos snapshots de venda, sem alterar os históricos. Para habilitar esses recursos, aplique as migrations financeiras na ordem pelo processo aprovado do banco; elas não são aplicadas automaticamente. A rentabilidade usa `supabase/migrations/202611130002_protocol_profitability.sql` após a migration base do catálogo `202611070001_clinic_finance_catalog_history.sql`; a configuração de energia usa `supabase/migrations/202611140001_clinic_machine_energy_settings.sql`. Consulte `supabase/FINANCE_MIGRATION_BACKUP.md` antes de alterar o banco de produção.

O botão de exclusão de um lançamento pede confirmação e remove o registro da clínica do Supabase. O cancelamento continua disponível separadamente no campo de situação; quando instalada, a auditoria financeira registra a exclusão.

O portal usa `SUPABASE_DB_URL` ou `DATABASE_URL`. Aplique em ordem as migrations `supabase/migrations/202611210001_portal_services.sql`, `supabase/migrations/202611220001_portal_appointments.sql` e `supabase/migrations/202611220002_portal_blocks.sql`. O acesso ocorre pelo botão Portal na home e exige login separado da Administração; tanto a página quanto as APIs do portal exigem uma sessão válida. Os dados do portal são separados do Google Calendar e da agenda de WhatsApp: os bloqueios não impedem reservas nesses sistemas. O histórico de alterações ainda não está disponível.

Para habilitar o login, aplique `supabase/migrations/202611220008_portal_login_limit.sql` e configure `BRONZEUP_PORTAL_PASSWORD` e `BRONZEUP_PORTAL_SESSION_SECRET` no servidor, sem incluí-los no código. Use um segredo aleatório independente com pelo menos 32 caracteres e prefira uma senha forte: uma senha numérica curta é vulnerável. Configure as mesmas variáveis no ambiente de implantação e reinicie ou publique novamente para aplicá-las. São permitidas cinco tentativas de login para todo o portal a cada 15 minutos, inclusive acessos bem-sucedidos; depois disso, todos aguardam o fim da janela. A sessão dura oito horas e o botão Sair encerra a sessão no navegador. Se o banco ou a configuração não estiverem disponíveis, o login é negado.

Em desenvolvimento, `http://localhost:3000/preview/portal` mostra a página inicial do portal sem login, com agenda e estoque simulados. A prévia não consulta nem altera dados reais; as demais seções ainda não estão disponíveis nela. O agendamento simulado não salva dados e o estoque é mantido somente em memória.

Em Horários disponíveis, no menu abaixo de Agenda, escolha o dia no calendário e o atendimento com ou sem banho de lua para exibir uma arte para compartilhar. Sem banho, são sugeridos inícios de hora em hora, das 9h às 18h, com duração de uma hora; com banho, a duração e o intervalo são de 1h30, com a sequência reiniciada às 13h e último início até as 18h. Nenhum atendimento atravessa o intervalo de almoço das 12h às 13h. A tela consulta agendamentos e bloqueios e separa Fiorini (em pé) de Sunray (deitada); agendamentos sem máquina identificada bloqueiam ambas por segurança. Horários passados não são sugeridos. A consulta é atualizada periodicamente, não faz reservas e deve ser atualizada antes do compartilhamento. Se a consulta falhar ou demorar mais de 15 segundos, a tela informa o erro sem exibir horários. Na prévia local, os horários são simulados.

Na listagem de agendamentos, **Salvar em PDF** abre a impressão do navegador; escolha salvar como PDF. O relatório inclui todos os resultados dos filtros aplicados, inclusive os de outras páginas.

Para registrar banho de lua nos agendamentos, aplique `supabase/migrations/202611220003_portal_appointment_moon_bath.sql`. É possível deixar a escolha sem resposta ou selecionar “Não informado”; agendamentos antigos permanecem com essa informação não informada.

Para registrar a data de nascimento opcional no agendamento, aplique `supabase/migrations/202611220004_portal_appointment_birth_date.sql`. A data não é exibida na listagem de agendamentos nem no PDF.

Agendamentos no portal exigem data, nome do cliente, serviço, hora e duração. Para permitir durações entre 1 e 1.440 minutos, aplique `supabase/migrations/202611220005_portal_appointment_duration.sql`. É possível escolher 30, 60, 75 ou 90 minutos ou informar outro valor inteiro. Pela listagem é possível pesquisar, editar e excluir agendamentos, inclusive mudar a data, horário e duração; períodos bloqueados continuam indisponíveis.

Para habilitar Clientes / Listagem, aplique `supabase/migrations/202611220006_portal_clients.sql` depois das migrations anteriores. Novos agendamentos criam um cadastro ou utilizam o cadastro com o mesmo telefone (comparando somente dígitos); se o nome for diferente, a associação requer confirmação. Sem telefone, cada agendamento cria um novo cadastro. Agendamentos antigos permanecem sem vínculo. Os códigos são permanentes e não são renumerados; mesclar mantém o código escolhido e elimina o outro. A listagem permite pesquisar, cadastrar, editar, excluir cadastros sem agendamentos, mesclar dois cadastros e exportar os resultados filtrados em CSV. Na mesclagem, dados já preenchidos no cadastro mantido prevalecem e campos vazios são preenchidos com os do outro. Os dados editados no cadastro não alteram o registro histórico exibido na agenda; ao editar um agendamento vinculado, os dados atuais do cadastro são carregados e podem ser atualizados. Pagamentos, visitas e faltas não são registrados e aparecem indisponíveis. Importação por PDF, e-mail e WhatsApp ficaram para depois.

Para habilitar **Bronze das amigas**, aplique `supabase/migrations/202612010001_portal_appointment_companion.sql` após as migrations do portal e antes de atualizar a aplicação. O botão no agendamento adiciona uma segunda cliente com nome obrigatório e telefone, e-mail e data de nascimento opcionais. As duas ficam vinculadas ao mesmo horário e aos serviços da mesma lista dos atendimentos avulsos; quando informados, os telefones devem ser diferentes. O atendimento conta para ambas em Sumidos e Fidelidade. Excluir o agendamento preserva os cadastros; desativar a opção durante a edição desvincula a amiga, sem excluir seu cadastro. Não é possível mesclar duas clientes vinculadas ao mesmo agendamento. Em desenvolvimento, `http://localhost:3000/preview/agendamento` mostra o formulário sem acessar o banco ou salvar dados e usa apenas um serviço de exemplo.

Para registrar um sinal no agendamento, aplique `supabase/migrations/202612010002_portal_appointment_deposit.sql` antes de atualizar a aplicação. O valor é opcional, de R$ 10 a R$ 100 em intervalos de R$ 10, e pode ser alterado ou removido ao editar. Quando informado, aparece como “A cliente deu ... em sinal” no formulário, na agenda e na listagem. A informação é inserida manualmente: não realiza cobrança, não confirma recebimento automaticamente e não gera lançamento financeiro.

Em Clientes / Aniversários, são exibidas as clientes com data de nascimento cadastrada, filtradas pelo mês atual no fuso de São Paulo ou por todos os meses. A tela permite abrir o cadastro. Clientes sem data informada não aparecem; nascidos em 29 de fevereiro são listados em fevereiro. O envio de mensagens não está disponível.

Em Clientes / Sumidos, a última visita e a quantidade são estimadas a partir de agendamentos passados vinculados a cada cliente; o sistema não confirma a presença. Agendamentos antigos sem vínculo não são contados. Clientes com agendamento futuro ou em andamento são excluídas, usando o horário de São Paulo. É possível filtrar por nome, meses e quantidade, abrir o cadastro, imprimir os resultados em PDF e abrir individualmente o aplicativo de e-mail ou WhatsApp quando os dados necessários estiverem cadastrados. Essas ações não enviam mensagens automaticamente.

Em Clientes / Fidelidade, o ranking considera todo o histórico de agendamentos finalizados vinculados às clientes, independentemente do serviço. Cada data distinta vale 100 pontos, mesmo com mais de um agendamento no dia; horários futuros ou em andamento não contam. O horário é de São Paulo, e agendamentos não comprovam a presença. O pódio mostra as três primeiras clientes e, em caso de empate, a ordem é pelo nome. A pontuação é calculada a partir dos agendamentos existentes e pode mudar se eles forem editados ou excluídos; registros antigos sem vínculo não contam.

O botão Pódio em Fidelidade abre uma imagem para redes sociais com as três primeiras colocadas do ano atual em São Paulo, usando a mesma regra de pontos, independentemente da busca e do ranking de todo o histórico. Posições sem classificação são identificadas; o PNG só pode ser baixado quando há pelo menos uma cliente classificada. Antes de publicar, obtenha autorização para divulgar os nomes.

Em Serviços, é possível pesquisar, cadastrar, editar e excluir os serviços do portal. **Salvar em PDF** abre a impressão do navegador; escolha salvar como PDF. O relatório inclui todos os serviços dos filtros aplicados, inclusive os de outras páginas. A exclusão remove o serviço das opções para novos agendamentos, mas mantém os nomes registrados nos agendamentos existentes, que continuam editáveis. Alterações no nome do serviço não modificam os nomes já gravados nos agendamentos.

Para Serviços / Pacotes, aplique `supabase/migrations/202611220007_portal_packages.sql`. Cada pacote tem nome, valor e um ou mais serviços distintos com quantidades de sessões; é possível pesquisar, editar, excluir e imprimir os resultados filtrados como PDF. Serviços excluídos permanecem no pacote e podem ser removidos ou mantidos na edição. O cadastro de pacotes não registra vendas, consumo de sessões ou agendamentos.

Bloqueios do portal afetam ambas as máquinas e impedem novos agendamentos sobrepostos no portal. Um bloqueio não pode ser criado onde já houver um agendamento do portal; agendamentos ainda podem se sobrepor entre si. A data final de um bloqueio de dia inteiro é inclusiva; nos demais, o horário final não é incluído. Para repetições semanais, aplique `supabase/migrations/202611290001_portal_block_series.sql`. A frequência pode ser única, de terça a sábado, de segunda a sábado ou com dias personalizados. Selecione o período de datas inclusivo; cada ocorrência usa os mesmos horários no mesmo dia, com limite de 5.000 ocorrências. Se houver conflito com um agendamento, nenhuma ocorrência é criada. Na listagem é possível remover ocorrências selecionadas ou toda a repetição, inclusive fora do filtro.

As gravações em `portal_blocks` e `portal_appointments` exigem transações com isolamento `READ COMMITTED`, para que a verificação de conflitos após o bloqueio de concorrência enxergue os registros confirmados.

No calendário, as colunas Sunray e Fiorini são determinadas pelos nomes dos serviços, independentemente da coluna clicada. Serviços que mencionam as duas máquinas aparecem em ambas; agendamentos sem nenhuma delas no nome aparecem separadamente abaixo da grade. A classificação não impede sobreposições na mesma máquina.

Bloqueios de dia inteiro aparecem nas visões diária e semanal como uma única marca-d’água “FOLGA” sobre as duas máquinas; o motivo continua registrado no bloqueio.

Ao salvar um agendamento com banho de lua e menos de 90 minutos, o portal recomenda pelo menos 90 minutos e pede confirmação para salvar com o tempo escolhido.

A visão mensal mostra agendamentos, observações e bloqueios por dia; selecione o número de um dia para abrir a visão diária. As setas da barra superior avançam ou retornam um dia, uma semana ou um mês conforme a visão selecionada. As setas do mini-calendário mudam o mês.

O mini-calendário destaca os feriados nacionais e lista os do mês selecionado, incluindo a Paixão de Cristo. Pontos facultativos e feriados estaduais ou municipais não são incluídos. A indicação não bloqueia horários automaticamente.

A seção Lembretes apresenta os recados salvos para cada data e permite confirmar a leitura pelo botão OK. A confirmação é compartilhada pelo portal e não identifica quem leu; alterações no texto exigem nova confirmação. Em Cadastrar lembretes, Enter cria um novo tópico; é possível editar e salvar até 5.000 caracteres por dia, compartilhados entre usuários do portal. O calendário permite navegar pelas datas. Alterações não salvas permanecem na tela durante a navegação, mas não são compartilhadas até salvar. Para habilitar o recurso, aplique as migrations `supabase/migrations/202611300001_portal_reminders.sql` e `supabase/migrations/202611300002_portal_reminder_acknowledgement.sql`; conflitos de edição exigem atualizar antes de salvar novamente.

O sino de Lembretes sinaliza o recado não confirmado do dia atual em São Paulo. Ao salvar o texto vazio, o sinal é removido; um novo recado salvo para o dia volta a acioná-lo. O estado é atualizado após salvar ou confirmar, ao voltar à aba e a cada 30 segundos. Com movimento reduzido, o destaque permanece estático.

Em Estoque, aplique, em ordem, as migrations `supabase/migrations/202611300003_portal_stock.sql` até `supabase/migrations/202611300006_portal_stock_withdrawal_quantity.sql`. É possível criar categorias e cadastrar produtos com foto opcional (cole ou selecione PNG, JPEG ou WebP de até 1 MB), nome, categoria, quantidade inteira e custo unitário; categorias informadas em novos produtos também são cadastradas. O total soma as unidades, o custo soma quantidade × custo unitário e baixo estoque conta os produtos com quantidade zero. A busca filtra pelo nome e **Ordenar por** permite mostrar apenas uma categoria. Em **Retirada de produto**, busque ou filtre por categoria, selecione o produto e informe a quantidade a retirar. Nos detalhes do produto, **Retirar produto** continua retirando uma unidade. As retiradas não podem deixar o estoque negativo e atualizam os totais; o cadastro e as saídas aparecem nas movimentações. A listagem completa de movimentos e o gráfico de consumo ainda não estão disponíveis. Não há edição, exclusão ou reposição de produtos nesta versão.

## Automação de WhatsApp

O projeto agora inclui uma base para automação via API oficial do WhatsApp Business:

- `GET/POST /api/whatsapp/webhook` para verificação e recebimento de mensagens da Meta.
- `POST /api/agendamentos/disponibilidade` para consultar horários.
- `POST /api/agendamentos/confirmar` para registrar um agendamento.

Configure as variáveis do arquivo `.env.example` no seu ambiente antes de validar a integração com a Meta. Para Supabase, use `SUPABASE_DB_URL` com a string do Transaction Pooler. Se quiser bloquear horários do Google Calendar e criar eventos automaticamente, preencha também as variáveis `GOOGLE_CALENDAR_*`.

O fluxo implementado é controlado: o cliente pede disponibilidade, envia nome, serviço, data e horário, e recebe confirmação automática.
