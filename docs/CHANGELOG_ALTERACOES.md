# Registro Completo de Alterações e Novas Especificações (Changelog)

Este documento registra todas as evoluções, novas especificações e arquivos criados/alterados desde a Especificação Inicial (v1.0) até a versão atual (**v2.1**).

---

## 1. Resumo das Novas Especificações Incorporadas

| Área | Especificação Incorporada | Onde foi implementado |
| :--- | :--- | :--- |
| **Perfis RBAC** | Criação da **Visão Exclusiva da Aluna** (`aluna`), semelhante à do Responsável porém **sem nenhuma tela ou dado de pagamento**. Perfil `professor` mantido preparado no banco para o futuro. | `supabase/migrations/0005_aluna_e_rifas_extras.sql`, `apps/mobile/app/(aluna)/*`, `apps/mobile/src/contexts/AppContext.tsx` |
| **Navegação Mobile** | Substituição da Bottom Tab Bar por um **Menu Lateral Recolhível Flutuante (Drawer)** acionado por botão no canto superior esquerdo, abrindo janela lateral animada à esquerda da tela em todos os perfis. | `apps/mobile/src/components/SideDrawerLayout.tsx`, `app/(admin)/_layout.tsx`, `app/(tabs)/_layout.tsx`, `app/(aluna)/_layout.tsx` |
| **UI/UX Mobile** | Design System escolar (`#8A1538` / `#F8F9FA`, cards `16px`, sombras suaves), **Seletor de Alunas Story-style** com avatar/foto e turma, **Card Financeiro com botão Copiar Pix direto**, **Próxima Aula**, **Acesso Rápido** e **Avisos com tags e Confirmação de Leitura**. | `apps/mobile/src/theme/colors.ts`, `SeletorAlunoHeader.tsx`, `app/(tabs)/index.tsx`, `app/(aluna)/index.tsx` |
| **Turmas, Horários e Valores** | Definição de **valor padrão da mensalidade por turma** (ex.: Baby Class R\$ 50, Ballet Infantil I R\$ 100), criação/edição de horários e salas, **adição de alunas em turmas via Dropbox de seleção de alunas já cadastradas** (sem digitação, com filtros **Sem turma**, **Todas** ou **Turmas específicas** + opção de transferir ou manter nas duas turmas), e **edição completa da aluna ao clicar no card** (dados cadastrais, responsável/WhatsApp, status ativa/inativa, LGPD, turma, desconto individual e medidas). | `supabase/migrations/0007_valor_mensalidade_turma.sql`, `apps/mobile/app/(admin)/agenda.tsx`, `apps/mobile/app/(admin)/alunos.tsx`, `AppContext.tsx` |
| **Pop-up de Resumo por Turma + Fotos** | Galeria com **fotos/avatares das alunas** em cada card de turma (`foto_url` com fallback para iniciais) e **Pop-up (Modal)** mostrando quem pagou no mês, quem ainda não pagou (com botão WhatsApp) e quantos/quais bolsistas há na turma. | `supabase/migrations/0004_aluno_foto_url.sql`, `apps/mobile/app/(admin)/agenda.tsx` |
| **Rifas Sazonais** | Criação de rifas pela Administradora com **distribuição automática por ordem alfabética** (`N` números por aluna), registro de comprador (nome e telefone) pela aluna/responsável, **exibição consolidada por turma** (total, vendidos e faltam) e **solicitação de números extras** ao zerar o bloco com **aprovação da Administradora aumentando o total da rifa**. | `supabase/migrations/0005_aluna_e_rifas_extras.sql`, `packages/shared/src/utils/rifas.ts`, `RifasTurmaResumoCard.tsx`, `RifasAlunaContent.tsx`, `app/(admin)/rifas.tsx`, `app/(aluna)/rifas.tsx`, `app/(tabs)/rifas.tsx` |
| **Chats por Turma + Chat Geral dos Pais** | Implementação das salas de chat por turma + **Chat Geral para os Pais** (`turma_id NULL`, oculto para o perfil Aluna) com **moderação da Administradora** (apagar mensagem via soft delete, silenciar/liberar usuário e alternar restrição infantil). | `supabase/migrations/0003_chat_geral_pais.sql`, `ChatScreenContent.tsx`, `app/(admin)/chat.tsx`, `app/(tabs)/chat.tsx`, `app/(aluna)/chat.tsx` |
| **Integrações Financeiras (v1.1)** | Pix Copia e Cola local com **valor fixo e custo zero** (BR Code / EMVCo + CRC16), botão **Cobrar no WhatsApp (`wa.me`)**, **Exportação Contábil (CSV/PDF)** e **Painel Web Administrativo**. | `packages/shared/src/utils/pix.ts`, `whatsapp.ts`, `financeiro.ts`, `apps/web/*` |
| **Convites WhatsApp, Username Único & Criptografia (v2.1)** | Geração de links de convite de uso único pela Administradora (Web e Mobile) com envio via WhatsApp (`wa.me`), vínculo automático do número do responsável e alunas opcionais, cadastro com `@username` único + senha, login por username no app, Deep Link `/convite/[token]` + `.well-known` (App Links/Universal Links) e criptografia **AES-256-GCM + Blind Index HMAC-SHA256** no servidor com descriptografia sob demanda para inadimplência. | `supabase/migrations/0008_convites_username_criptografia.sql`, `packages/shared/src/utils/convite.ts`, `apps/web/src/lib/criptografia.ts`, `apps/web/src/app/api/*`, `apps/web/src/app/convites/*`, `apps/web/src/app/convite/[token]/*`, `apps/web/src/app/.well-known/*`, `apps/mobile/app/(admin)/convites.tsx`, `apps/mobile/app/convite/[token].tsx`, `apps/mobile/app/login.tsx`, `docs/convites_e_criptografia.md` |
| **Álbuns de Fotos (`Ano > Evento`)** | Galeria hierárquica por Ano › Evento nos 3 perfis (`Admin`, `Responsável`, `Aluna`) e no Painel Web Administrativo com upload em lote, compressão/thumbnails, visualizador em tela cheia com download e **alerta/confirmação obrigatória LGPD** listando alunas sem autorização de imagem antes da publicação. | `apps/mobile/src/components/AlbunsScreenContent.tsx`, `app/(admin)/albuns.tsx`, `app/(tabs)/albuns.tsx`, `app/(aluna)/albuns.tsx`, `apps/web/src/app/albuns/page.tsx` |
| **Repasse Rifa, Estorno, Extras Mobile e QR Code Pix** | Envio de comprovante de repasse da rifa entrando direto na Fila de Conciliação (somando em Rifas Confirmadas ao aprovar), **Estorno de baixa** com justificativa obrigatória, lançamento de **Figurinos/Eventos parcelados** e **Outras Receitas** no Mobile Admin, **QR Code visual escaneável** do Pix (`PixQrCodeView`), **Upload de Foto da Aluna** (`expo-image-picker`) e **Edge Function de Push Notifications** (`enviar-push`). | `PixQrCodeView.tsx`, `RifasAlunaContent.tsx`, `app/(tabs)/financeiro.tsx`, `app/(admin)/index.tsx`, `app/(admin)/alunos.tsx`, `supabase/functions/enviar-push/index.ts` |
| **Pré-visualização no PC** | Suporte a `react-native-web` + modo de pré-visualização local com alternância de 1 toque entre **Admin | Responsável | Aluna** sem depender de credenciais Supabase para validação visual. | `apps/mobile/metro.config.js`, `PreviewRoleSwitch.tsx`, `previewData.ts` |

---

## 2. Banco de Dados — Ordem Oficial das Migrations (`supabase/migrations/`)

1. `0001_schema_inicial.sql` — Schema base (21 tabelas, enums, triggers e funções financeiras).
2. `0002_rls_policies.sql` — Políticas RLS por perfil e buckets `comprovantes` / `albuns`.
3. `0003_chat_geral_pais.sql` — Suporte ao Chat Geral para os Pais (`turma_id IS NULL`) + RLS.
4. `0004_aluno_foto_url.sql` — Coluna `foto_url` na tabela `alunos`.
5. `0005_aluna_e_rifas_extras.sql` — Perfil `'aluna'` no enum `perfil_usuario` + tabela `solicitacoes_numeros_rifa` + RLS.
6. `0006_correcoes_seguranca_integridade.sql` — Endurecimento de segurança RLS, `search_path` fixo, bloqueio de usuários inativos e proteção de colunas.
7. `0007_valor_mensalidade_turma.sql` — Coluna `valor_mensalidade_padrao` em `turmas` e função `fn_valor_base_efetivo_aluno`.
8. `0008_convites_username_criptografia.sql` — Coluna `username` única, colunas PII cifradas (`*_enc` + `telefone_whatsapp_hash`) e tabela `convites_cadastro` com `token_hash` + `aluno_ids` + RLS.
9. `seed.sql` — Dados iniciais de `configuracoes_escola` e versão 1.0 dos termos legais.

---

## 3. Validações e Testes Automatizados

- **Suíte Completa de Testes Unitários e Automatizados (`npm test`):** cobertura em `@ballet/shared`, `@ballet/web` (criptografia AES-256-GCM, APIs/SSR das páginas), `@ballet/mobile` (previewData, theme, supabase, regressões) e `supabase` (integridade do schema, RLS e migrations `0001`–`0008`).
- **Typecheck Mobile (`npm run typecheck:mobile`):** 0 erros.
- **Bundle Web Mobile (`npx --workspace=@ballet/mobile expo export --platform web`):** compilado com sucesso (828 módulos).
- **Build Painel Web (`npm run build:web`):** compilado com sucesso (Next.js 15).
