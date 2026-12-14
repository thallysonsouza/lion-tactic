# LionTactic 2.0

Plataforma responsiva em React + TypeScript + Vite, preparada para desktop e Android (PWA).

## Requisitos
- Node.js LTS
- npm
- Projeto Supabase

## Instalação
```bash
npm install
cp .env.example .env.local
npm run dev
```
No Windows PowerShell, use `Copy-Item .env.example .env.local` no lugar de `cp`.

Preencha `.env.local` com:
```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sua_chave_publica
```
Encontre a URL e a chave publicável no painel Supabase, em Project Settings / API Keys ou no diálogo Connect.

## Configuração do Supabase
1. Crie ou selecione o projeto Supabase.
2. Preencha as duas variáveis em `.env.local`.
3. No SQL Editor do Supabase, execute `supabase/migrations/20261210000100_auth_billing_foundation.sql`.
4. Em Authentication / URL Configuration, configure a URL local `http://localhost:5173` e a URL do domínio de produção na lista de Redirect URLs.
5. Configure o envio de e-mails e a confirmação de endereço antes de abrir o cadastro ao público.
6. Reinicie o Vite após alterar `.env.local`.

## Autenticação disponível
- Login por e-mail e senha.
- Cadastro com nome e senha.
- Confirmação de e-mail conforme configuração do Supabase Auth.
- Recuperação e redefinição de senha.
- Sessão persistente e logout.
- Aplicação interna protegida por sessão.

Sem as variáveis do Supabase, o formulário fica em modo de configuração e não simula autenticação.

## Pagamentos
A base SQL inclui `plans`, `subscriptions` e `payment_events`, além da função `has_active_premium()`. As gravações de assinatura e eventos devem ser feitas exclusivamente por Edge Functions confiáveis após confirmação do gateway. Nenhuma credencial privada de pagamento deve ser colocada em variáveis `VITE_*`.

O gateway ainda precisa ser escolhido. Consulte `docs/PAYMENTS.md`.

## Verificações
```bash
npm run build
npm run lint
```

## Layout
- Header, Sidebar desktop expansível por sobreposição, Bottom Panel e navegação inferior mobile.
- Páginas internas mantidas vazias para construção incremental.


## Ajustes de autenticação — Facebook e campos escuros

- O formulário agora oferece login OAuth com Facebook para login e cadastro.
- O retorno OAuth usa a raiz da aplicação (`window.location.origin`) para funcionar com a SPA sem depender de uma rota `/app`.
- Os campos de e-mail e senha têm tratamento de `:-webkit-autofill` para manter o fundo escuro no Chrome.
- Erros comuns de chave inválida, rede e provedor OAuth desativado recebem mensagens mais claras.

### Configuração obrigatória do Facebook

O código do botão não ativa o provedor sozinho. No Supabase do LionTactic:
1. Abra **Authentication → Sign In / Providers → Facebook**.
2. Ative o provedor e informe o Facebook App ID e App Secret já usados na integração antiga.
3. Copie a URL de callback OAuth exibida pelo Supabase e confirme que ela está cadastrada como **Valid OAuth Redirect URI** no Meta for Developers.
4. Em **Authentication → URL Configuration**, adicione as URLs locais e de produção em Redirect URLs, incluindo `http://localhost:5173/**` para desenvolvimento.

### Diagnóstico do login por e-mail

O login de e-mail e senha depende de o `.env.local` apontar para o mesmo projeto Supabase em que a conta foi criada e a senha foi redefinida. O projeto antigo aponta para `swxrxamgnjpokcecgadf.supabase.co`; confira se o novo projeto está usando esse mesmo projeto e a chave publicável correspondente. Não compartilhe `service_role`, App Secret ou outras chaves privadas.


## Album

A página Album usa a estrutura original já existente no projeto Supabase:
- `sticker_albums`
- `sticker_collections`
- `stickers`
- `user_stickers`
- `profiles`

As coleções são identificadas pelo `sticker_collections.id` / `stickers.collection_id`, nunca pelo nome. Os nomes apresentados na interface ficam configurados em `src/components/album/Album.tsx`, portanto podem ser alterados sem modificar os IDs ou os registros das figurinhas.

**Não execute uma nova migração para o Album.** O projeto reutiliza as tabelas originais; `stickers` contém os 198 registros e a página filtra cada coleção por `collection_id`. As quantidades continuam salvas por usuário em `user_stickers`, e as configurações de Matches usam `profiles`, conforme a implementação original.


## Interface language

The Home and Album interfaces use English for all user-facing labels, descriptions, messages, accessibility labels, and collection names. Collection names are configured locally in `src/components/album/Album.tsx`; their numeric IDs remain unchanged and continue to map to the original Supabase `sticker_collections.id` values.

## Smart Auction region calibration (`/debug`)

In the local Vite development server, open `http://localhost:5173/debug` to share the Top Eleven window and draw a rectangle around the complete auction table. The calibration tool outputs normalized coordinates (0–1), so they are relative to the captured video frame rather than fixed monitor pixels.

After selecting the region, use **COPY PROJECT CONFIG** and replace the `AUCTION_REGION` value in `src/engine/auction/auctionRegion.ts` with the generated object. Restart/reload the app and Smart Auction will crop the selected region before invoking `scan-auction-openai`. Until a calibration is saved, the scanner safely falls back to the full captured frame. `/debug` is only exposed in Vite development mode and is not available in production builds.
