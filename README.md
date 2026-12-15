# Aplicativo Mobile + Painel Web — Escola de Ballet

Monorepo completo baseado na [Especificação Técnica v1.1 (Aprovada)](docs/especificacao_tecnica.md).

## Estrutura do Projeto

- `docs/especificacao_tecnica.md` — Especificação Técnica v2.1 (PRD, arquitetura, modelagem, UX/UI e escopo consolidado).
- `docs/convites_e_criptografia.md` — Arquitetura completa de Convites via WhatsApp, Username Único, Deep Linking e Criptografia AES-256-GCM + Blind Index.
- `docs/CHANGELOG_ALTERACOES.md` — Registro detalhado de todas as alterações e novas especificações implementadas.
- `supabase/migrations/` — Migrations PostgreSQL ordenadas (`0001` a `0008`), RLS + Storage e `seed.sql`.
- `packages/shared/` — Tipagem TypeScript, gerador local de **Pix Copia e Cola com valor fixo (BR Code EMVCo — custo zero)**, gerador **WhatsApp (`wa.me`)**, validações de **convites e username único**, cálculos de planos/descontos/parcelas, algoritmo de **Rifas** e exportadores CSV.
- `apps/web/` — **Painel Web Administrativo** (Next.js + Tailwind CSS + Supabase).
- `apps/mobile/` — **Aplicativo Mobile** (React Native + Expo Router + Web Preview) com **Menu Lateral Recolhível Flutuante**, **3 perfis** (`Admin`, `Responsável`, `Aluna`), Turmas com valores/horários/fotos e Pop-up de resumo, Rifas completas, Chats por Turma + Chat Geral dos Pais e perfis EAS Build (**Play Store** e **Link APK**).

---

## 1. Configurar o Banco de Dados (Supabase)

1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. No **SQL Editor** do Supabase, execute os arquivos nesta ordem:
   1. `supabase/migrations/0001_schema_inicial.sql`
   2. `supabase/migrations/0002_rls_policies.sql`
   3. `supabase/migrations/0003_chat_geral_pais.sql`
   4. `supabase/migrations/0004_aluno_foto_url.sql`
   5. `supabase/migrations/0005_aluna_e_rifas_extras.sql`
   6. `supabase/migrations/0006_correcoes_seguranca_integridade.sql`
   7. `supabase/migrations/0007_valor_mensalidade_turma.sql`
   8. `supabase/migrations/0008_convites_username_criptografia.sql`
   9. `supabase/seed.sql`
3. (Opcional para automação mensal) Ative a extensão `pg_cron` em **Database > Extensions** e descomente os agendamentos no final de `0001_schema_inicial.sql`.
4. Crie seu primeiro usuário em **Authentication > Users** e cadastre o registro correspondente em `public.usuarios` com `perfil = 'admin'`.

---

## 2. Instalar e Rodar Localmente

```bash
# Na raiz do repositório
npm install

# Rodar toda a suíte de testes unitários e automatizados (shared + web + mobile + supabase)
npm test
```

### Painel Web Administrativo (`apps/web`)
1. Copie `apps/web/.env.example` para `apps/web/.env.local` e preencha `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATA_ENCRYPTION_KEY` e `NEXT_PUBLIC_APP_URL` (veja [docs/convites_e_criptografia.md](docs/convites_e_criptografia.md)).
2. Execute:
```bash
npm run dev:web
```
Acesse `http://localhost:3000`.

### Aplicativo Mobile (`apps/mobile`)
1. Copie `apps/mobile/.env.example` para `apps/mobile/.env.local` e preencha `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` e `EXPO_PUBLIC_WEB_APP_URL`.
2. Execute:
```bash
npm run dev:mobile
```
Escaneie o QR Code com o app **Expo Go** no celular ou rode em emulador Android/iOS.

---

## 3. Distribuir o App (Link Direto Android APK ou Google Play Store)

O arquivo `apps/mobile/eas.json` já vem pronto com os dois perfis:

- **Gerar link direto de instalação Android (`.apk`) sem loja:**
  ```bash
  cd apps/mobile
  npx eas login
  npm run build:apk
  ```
  Ao finalizar, o Expo gera um link direto seguro para compartilhar no WhatsApp com os responsáveis instalarem no Android.

- **Gerar pacote oficial para Google Play Store (`.aab`):**
  ```bash
  cd apps/mobile
  npm run build:playstore
  ```
