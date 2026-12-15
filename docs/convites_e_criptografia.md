# Convites via WhatsApp, Nome de Usuário Único, Deep Linking e Criptografia de Dados Sensíveis

Documentação técnica e operacional do módulo de convites e proteção de dados pessoais (PII) da **Escola de Ballet** — 100% custo zero utilizando **Next.js (Vercel Hobby) + Supabase Free + Expo Deep Linking + WhatsApp `wa.me`**.

---

## 1. Fluxo Completo de Ponta a Ponta

```mermaid
sequenceDiagram
    actor Admin as Administradora (Web/Mobile)
    participant API as Next.js API (/api/convites)
    participant DB as Supabase PostgreSQL + Auth
    participant WA as WhatsApp (wa.me)
    actor Resp as Responsável / Aluna
    participant Page as Web (/convite/[token]) ou App (Deep Link)

    Admin->>API: POST /api/convites (Bearer Admin + WhatsApp + nome/alunas opcionais)
    API->>API: Normaliza telefone + AES-256-GCM + Blind Index HMAC-SHA256 + Token 256-bit (SHA-256)
    API->>DB: INSERT public.convites_cadastro (somente token_hash e PII cifrada)
    API-->>Admin: linkConvite + linkWhatsApp + telefoneMascara
    Admin->>WA: Envia mensagem pronta com link HTTPS pelo WhatsApp
    WA->>Resp: Responsável toca no link
    Resp->>Page: Abre /convite/<token> (App via App Links ou navegador)
    Page->>API: GET /api/convites/<token>
    API->>DB: Valida token_hash (ativo, não usado, não revogado, não expirado)
    API-->>Page: Nome da escola + WhatsApp mascarado (ex: (11) •••••-4321)
    Resp->>Page: Informa nome completo, @username único e senha forte
    Page->>API: POST /api/convites/<token>
    API->>DB: Cria usuário no Supabase Auth (bcrypt) + public.usuarios (PII cifrada) + vincula aluno_ids
    API->>DB: Marca convite como usado (atômico, com rollback se houver concorrência)
    API-->>Page: Sucesso + deepLinkApp (escolaballet://login)
    Resp->>API: Login no App Mobile via POST /api/auth/login-username (@username + senha)
```

---

## 2. Arquitetura de Criptografia de Dados Sensíveis (PII)

Implementada em `apps/web/src/lib/criptografia.ts` usando exclusivamente a biblioteca nativa `node:crypto` (executada **somente no servidor**, nunca no cliente web ou mobile):

| Dado | Algoritmo | Onde é salvo | Observação |
| :--- | :--- | :--- | :--- |
| **Senhas** | **bcrypt** (Supabase Auth) | `auth.users` | Hash irreversível gerenciado pelo Supabase Auth. Nunca armazenada em `public.*`. |
| **Token do convite** | **SHA-256** (256 bits de entropia via `randomBytes(32)`) | `convites_cadastro.token_hash` | O token puro só existe no link enviado à administradora; mesmo em caso de vazamento do banco, convites abertos não podem ser usados. |
| **WhatsApp / Nome no convite / E-mail interno / PII de alunos** | **AES-256-GCM** (IV aleatório de 12 bytes + Auth Tag de 16 bytes) | `*_enc` (`v1:<iv>:<tag>:<ciphertext>`) | Confidencialidade + integridade autenticada. Qualquer alteração de 1 bit invalida a descriptografia. |
| **Busca e unicidade de WhatsApp** | **HMAC-SHA256** (Blind Index determinístico) | `telefone_whatsapp_hash` | Permite consultar/vincular números duplicados sem expor o telefone em texto puro. Subchave derivada de `DATA_ENCRYPTION_KEY` (ou `DATA_HMAC_KEY` dedicada). |
| **Exibição segura em telas públicas** | Máscara determinística | `telefone_whatsapp_mascara` / `usuarios.telefone_whatsapp` | Exibe apenas DDD + últimos 4 dígitos, ex.: `(11) •••••-4321`. |

### Como gerar e configurar as chaves (obrigatório em produção)

```bash
# Gera uma chave AES-256 segura (32 bytes = 64 caracteres hexadecimais)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Configure em `apps/web/.env.local` (desenvolvimento) e nas **Environment Variables da Vercel** (produção):

| Variável | Visibilidade | Descrição |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Pública | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Pública | Chave `anon` do Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secreta (Servidor)** | Chave `service_role` do Supabase (usada somente em `/api/*`) |
| `DATA_ENCRYPTION_KEY` | **Secreta (Servidor)** | Chave mestra AES-256 (64 chars hex ou 32 bytes base64) |
| `DATA_HMAC_KEY` | **Secreta (Opcional)** | Chave dedicada para Blind Index HMAC-SHA256 (se omitida, deriva com segurança da `DATA_ENCRYPTION_KEY`) |
| `NEXT_PUBLIC_APP_URL` | Pública | URL pública do painel web (ex.: `https://sua-escola.vercel.app`) |
| `ANDROID_APP_SHA256_CERT_FINGERPRINT` | Pública (Opcional) | SHA-256 do certificado Android para habilitar Android App Links em `/.well-known/assetlinks.json` |
| `APPLE_TEAM_ID` | Pública (Opcional) | Team ID da Apple Developer para habilitar iOS Universal Links em `/.well-known/apple-app-site-association` |

No **App Mobile (`apps/mobile/.env.local`)**:
- `EXPO_PUBLIC_WEB_APP_URL`: mesma URL do painel web (ex.: `https://sua-escola.vercel.app`), usada para gerar convites pelo app admin, aceitar convites via deep link e autenticar por `@username`.

> [!CAUTION]
> **Backup da `DATA_ENCRYPTION_KEY`:** Guarde uma cópia segura (gerenciador de senhas da diretoria). Se essa chave for perdida, os dados já cifrados nas colunas `*_enc` não poderão ser descriptografados.

---

## 3. Contratos das APIs Server-Side (`apps/web/src/app/api/`)

### 3.1 `POST /api/convites` (Admin Bearer)
Gera um novo link de convite de uso único.
- **Header:** `Authorization: Bearer <access_token_admin>`
- **Body:**
  ```json
  {
    "telefoneWhatsapp": "(11) 98765-4321",
    "nomeResponsavel": "Ana Paula",
    "perfilDestino": "aluno_responsavel",
    "expiracaoHoras": 72,
    "alunoIds": ["uuid-opcional-da-aluna"]
  }
  ```
- **Resposta `201`:** `{ id, linkConvite, linkWhatsApp, telefoneMascara, expiraEm }`

### 3.2 `GET /api/convites` e `PATCH /api/convites` (Admin Bearer)
- `GET`: lista os últimos 30 convites com status (`Ativo`, `Utilizado`, `Expirado`, `Revogado`) e nome descriptografado sob demanda.
- `PATCH` (`{ id }`): revoga um convite ainda não utilizado (`revogado_em = now()`).

### 3.3 `GET /api/convites/[token]` (Público)
Valida o link sem expor dados sensíveis.
- **Resposta `200`:** `{ valido: true, telefoneMascara, nomeResponsavel, perfilDestino, expiraEm, nomeEscola }`
- **Erros:** `400` (formato inválido), `404` (não encontrado), `410` (expirado, usado ou revogado).

### 3.4 `POST /api/convites/[token]` (Público)
Conclui o cadastro do responsável/aluna.
- **Body:** `{ nomeCompleto, username, senha }`
- **Regras:**
  - `username`: 3–30 chars, `[a-z0-9._]`, sem `.` ou `_` no início/fim, sem `..`, não reservado, único (case-insensitive).
  - `senha`: mínimo 8 caracteres com pelo menos 1 letra e 1 número.
  - Se `aluno_ids` foi definido no convite, transfere automaticamente `alunos.usuario_id` para o novo responsável.
- **Resposta `201`:** `{ ok: true, username, telefoneMascara, deepLinkApp: "escolaballet://login" }`
- **Erros:** `400` (validação), `409` (`username` já em uso ou corrida simultânea), `410` (convite expirado/usado/revogado).

### 3.5 `POST /api/auth/login-username` (Público + CORS)
Autentica usando `username` único (ou e-mail) + senha sem expor enumeração de contas.
- **Body:** `{ identificador, senha }`
- **Resposta `200`:** `{ access_token, refresh_token, user: { id, email } }`
- **Erro `401`:** `{ erro: "Usuário ou senha inválidos." }`

### 3.6 `GET /api/admin/inadimplencia` (Admin Bearer)
Retorna as cobranças vencidas (mensalidades + cobranças extras) com o `telefoneWhatsapp` **descriptografado em memória no servidor** apenas para administradores ativos, mantendo a compatibilidade com o botão **Cobrar no WhatsApp** mesmo para responsáveis cadastrados via convite criptografado.

---

## 4. Deep Linking (Abrir Direto no App Mobile)

1. **Custom Scheme (já ativo imediatamente):**
   - `escolaballet://login` (abre o login do app após cadastro na web)
   - `escolaballet://convite/<token>` (abre a tela nativa `apps/mobile/app/convite/[token].tsx`)
2. **Android App Links e iOS Universal Links (opcional para abrir links `https://` direto no app):**
   - Os endpoints `/.well-known/assetlinks.json` e `/.well-known/apple-app-site-association` já estão prontos em `apps/web/src/app/.well-known/`.
   - Basta definir `ANDROID_APP_SHA256_CERT_FINGERPRINT` e/ou `APPLE_TEAM_ID` na Vercel e adicionar o domínio final em `apps/mobile/app.json` (`android.intentFilters` / `ios.associatedDomains`).
   - Se o responsável **não** tiver o app instalado, o mesmo link HTTPS abre automaticamente a página web `/convite/[token]` como fallback.
