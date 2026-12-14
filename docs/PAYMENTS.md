# LionTactic — preparação para pagamentos

## Estado atual

A base de dados já prevê planos, assinaturas e eventos de pagamento. O navegador não pode criar ou alterar assinaturas nem liberar recursos Premium diretamente. Essas operações deverão ocorrer em funções server-side confiáveis, após confirmação do gateway.

## Próximas etapas

1. Escolher o provedor de pagamento.
2. Criar credenciais de teste no painel do provedor.
3. Implementar uma função server-side para iniciar o checkout/assinatura.
4. Implementar webhook com validação criptográfica da origem, idempotência e consulta do estado real da transação no provedor.
5. Atualizar `subscriptions` somente após confirmação verificada.
6. Criar políticas de autorização para recursos Premium, usando o estado da assinatura no backend/banco.
7. Testar pagamentos aprovados, recusados, pendentes, cancelados, estornos e renovações antes de produção.

## Segurança

- `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` são configurações públicas do cliente.
- Nunca colocar Supabase `service_role`, access token do gateway ou segredo de webhook em variáveis `VITE_*` ou em código entregue ao navegador.
- Segredos do gateway e `SUPABASE_SERVICE_ROLE_KEY` devem ficar apenas nos secrets das Supabase Edge Functions.
- O webhook deve validar assinatura/autenticidade e deduplicar eventos usando `(provider, provider_event_id)`.
- Não liberar Premium por parâmetros de URL, estado local ou retorno visual do checkout.

## Provedor a definir

Mercado Pago é uma opção natural para o lançamento no Brasil, incluindo assinaturas recorrentes. A implementação real do checkout e webhook depende da confirmação do provedor e da configuração das credenciais de teste.

## Lion Premium — pre-launch product definition

The Lion Premium page is available in the application as a pre-launch preview. Checkout is intentionally disabled until the payment provider, prices, AI allowances, and subscription terms are approved.

Current feature boundary:
- Free: core LionTactic tools, manual Auction Analyzer calculations, and the complete Album experience. Album access and sticker tracking must never be Premium-gated.
- Premium: OpenAI Vision player scanning and Smart Auction desktop monitoring, including player-match and disconnection alerts.
- AI request allowances and plan prices remain unpublished until cost tests and commercial terms are finalized.

No payment provider has been selected or connected yet. Do not activate the seeded Premium plans or accept payments until checkout and webhook verification are implemented and tested.
