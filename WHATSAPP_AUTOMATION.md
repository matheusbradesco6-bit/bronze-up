# Automação de WhatsApp

Esta base usa a API oficial do WhatsApp Business para responder mensagens e confirmar agendamentos em fluxo controlado.

## O que já foi implementado

- Webhook em `GET/POST /api/whatsapp/webhook`
- Consulta de disponibilidade em `POST /api/agendamentos/disponibilidade`
- Confirmação de agendamento em `POST /api/agendamentos/confirmar`
- Regras iniciais de conversa para:
  - agendamento
  - disponibilidade
  - preço
  - localização
  - transferência para atendente

## Variáveis de ambiente

Use o `.env.example` como referência:

```bash
WHATSAPP_VERIFY_TOKEN=defina-um-token-seguro
WHATSAPP_ACCESS_TOKEN=cole-o-token-da-meta
WHATSAPP_PHONE_NUMBER_ID=numero-id-do-whatsapp-business
SUPABASE_DB_URL=postgresql://postgres.PROJECT_REF:SENHA@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require&pgbouncer=true
DATABASE_URL=
GOOGLE_CALENDAR_ID=bronzeup@group.calendar.google.com
GOOGLE_SERVICE_ACCOUNT_EMAIL=bronze-up-calendar@projeto.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nSUA_CHAVE\n-----END PRIVATE KEY-----\n"
GOOGLE_CALENDAR_TIME_ZONE=America/Sao_Paulo
GOOGLE_CALENDAR_APPOINTMENT_DURATION_MINUTES=60
```

Use `SUPABASE_DB_URL` com a URL do Transaction Pooler do Supabase. `DATABASE_URL` continua como fallback. A tabela `whatsapp_appointments` é criada automaticamente na primeira operação.

## Como configurar no Supabase

1. Criar um projeto no Supabase.
2. Abrir `Project Settings > Database`.
3. Copiar a connection string do `Transaction pooler`.
4. Colar essa string em `SUPABASE_DB_URL` no ambiente do Bronze Up.
5. Abrir o SQL Editor do Supabase e executar a migration deste repositório, se quiser criar a tabela manualmente antes do primeiro uso.

O backend do Bronze Up usa conexão PostgreSQL server-side. Para este fluxo de WhatsApp, você não precisa expor `NEXT_PUBLIC_SUPABASE_URL` nem `anon key` no frontend.

## Como conectar no Google Calendar

1. Criar um projeto no Google Cloud com a API do Google Calendar habilitada.
2. Criar uma service account.
3. Gerar uma chave JSON dessa service account.
4. Copiar o `client_email` para `GOOGLE_SERVICE_ACCOUNT_EMAIL`.
5. Copiar o `private_key` para `GOOGLE_PRIVATE_KEY`, preservando quebras de linha com `\n`.
6. Criar ou escolher uma agenda no Google Calendar.
7. Compartilhar essa agenda com o e-mail da service account com permissão para criar eventos.
8. Copiar o ID da agenda para `GOOGLE_CALENDAR_ID`.

Quando essas variáveis estiverem preenchidas, o Bronze Up passa a:

- bloquear horários já ocupados no Google Calendar ao responder disponibilidade
- criar um evento na agenda quando o agendamento for confirmado pelo WhatsApp

## Como conectar na Meta

1. Criar ou usar uma conta Meta Business.
2. Ativar o WhatsApp Business Platform.
3. Obter `WHATSAPP_ACCESS_TOKEN` e `WHATSAPP_PHONE_NUMBER_ID`.
4. Configurar o webhook apontando para `/api/whatsapp/webhook`.
5. Informar o mesmo `WHATSAPP_VERIFY_TOKEN` no painel da Meta e no ambiente do projeto.

## Testes locais úteis

Consultar disponibilidade:

```bash
curl -X POST http://localhost:3000/api/agendamentos/disponibilidade \
  -H "Content-Type: application/json" \
  -d '{"date":"12/08/2026"}'
```

Confirmar agendamento:

```bash
curl -X POST http://localhost:3000/api/agendamentos/confirmar \
  -H "Content-Type: application/json" \
  -d '{
    "customerName":"Maria",
    "customerPhone":"5511999999999",
    "service":"Bronze natural",
    "date":"12/08/2026",
    "time":"14:00"
  }'
```

## Persistência

- O projeto agora grava agendamentos no PostgreSQL usando a tabela `whatsapp_appointments`.
- Existe uma restrição única por `appointment_date` e `appointment_time` para impedir dupla reserva do mesmo horário.
- O schema é criado automaticamente pela aplicação na primeira consulta ou gravação.
- Também existe uma migration SQL pronta para uso em `supabase/migrations`.
- Se o Google Calendar estiver configurado, a disponibilidade passa a considerar eventos já existentes na agenda externa.

## Limites desta base

- Ainda não existe integração com Google Calendar, CRM ou painel administrativo.
- O fluxo atual não usa IA generativa; ele responde por regras para evitar erro operacional.

## Próximo passo recomendado

Criar um painel interno para visualizar os agendamentos gravados no banco e sinalizar os casos que precisam de atendimento humano.