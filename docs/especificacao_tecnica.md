# Especificação Técnica Completa (PRD + Arquitetura + UX/UI)
## Aplicativo Mobile + Painel Web Administrativo — Escola de Ballet
**Versão:** 2.1 (Consolidada com Convites WhatsApp, Username Único e Criptografia AES-256-GCM)

> [!NOTE]
> Esta versão consolida a especificação original (v1.1) e todas as especificações novas solicitadas durante a construção e validação do produto: **Visão exclusiva da Aluna (sem pagamentos)**, **Menu Lateral Recolhível Flutuante (Drawer)**, **Design System escolar**, **Turmas com horário/valor padrão + descontos individuais + Pop-up de resumo com fotos**, **Chats por Turma + Chat Geral para os Pais** e **Sistema Completo de Rifas com distribuição alfabética e lotes extras aprovados pela Administradora**.

---

## 1. Perfis de Acesso (RBAC)

1. **Administrador (`admin` — Gestão da Escola):**
   - Acesso total no **App Mobile** e no **Painel Web Administrativo**.
   - Controla Dashboard Financeiro Unificado (entradas, saídas, saldo, previsão, exportação CSV/PDF), Conciliação Pix, Inadimplência (WhatsApp `wa.me` + Push), gestão de **Turmas (horários, salas e valor padrão da mensalidade)**, **Pop-up de resumo por turma** (fotos das alunas, quem pagou, quem não pagou e bolsistas), cadastro/edição de **Alunas com descontos individuais**, **Rifas Sazonais** (criação com distribuição alfabética, visão por turma e aprovação de números extras), **Chats (Turmas e Geral dos Pais)** com moderação, Mural de Avisos e Configurações (Pix, WhatsApp e Termos).
2. **Responsável (`aluno_responsavel`):**
   - Suporte a **múltiplos alunos vinculados** (irmãs) via **Seletor Story-style com avatar/foto e turma**.
   - Acesso ao Financeiro (Pix Copia e Cola com valor fixo, envio de comprovante, filtro por filho ou consolidado), Agenda/Ensaios, **Minhas Rifas**, **Chats (Chat Geral dos Pais + turmas dos filhos)**, Mural de Avisos (com confirmação de leitura), Medidas/Uniformes e Termos LGPD independentes por filho.
3. **Aluna (`aluna` — Novo Perfil):**
   - Interface parecida com a do Responsável, **porém sem nenhuma área ou informação de pagamentos/financeiro**.
   - Acesso a: Início (Próxima Aula, Rifa Ativa, Acesso Rápido e Últimos Avisos), Agenda e Ensaios, **Minhas Rifas** (registro de vendas e pedido de novos números), **Chat da Turma** (sem acesso ao Chat Geral dos Pais), Mural de Avisos e Minhas Medidas/Perfil.
   - **Aluna maior de idade (18+) = própria responsável (e ainda pode ter outro responsável):** quando todas as alunas vinculadas ao usuário têm 18 anos completos (`data_nascimento`), o perfil `aluna` é tratado como `aluno_responsavel` (acesso completo: financeiro, Pix, termos LGPD, Chat Geral). Calculado dinamicamente (`resolverPerfilEfetivo` em `packages/shared/src/utils/perfil.ts`), então vale também para contas existentes e quando a aluna completa 18 anos; convites de perfil `aluna` vinculados a alunas 18+ já nascem como `aluno_responsavel`. Mais de um usuário pode ter acesso à mesma aluna: `alunos.usuario_id` é o titular (responsável financeiro) e a tabela `alunos_acessos` (migration `0009`) lista todos com acesso (titular incluído); as políticas RLS usam `fn_eh_responsavel_do_aluno`, que consulta essa tabela. Aceitar um convite com alunas vinculadas apenas ACRESCENTA o acesso, sem remover o responsável. **Termos LGPD:** cada pessoa com acesso (aluna 18+ e responsável) assina os próprios termos; a autorização de uso de imagem só fica ativa se o último aceite de cada signatário for positivo (migration `0010`). **Titular opcional (`0011`):** a administradora cadastra a aluna com data de nascimento, sem responsável; o primeiro responsável (`aluno_responsavel`) que aceitar o convite vinculado a ela passa a ser o titular.
4. **Professor (`professor` — Preparado para Uso Futuro):**
   - Estrutura de banco (`perfil_usuario`, `turmas.professor_id` e policies RLS) já criada, permanecendo inativa na interface até a escola cadastrar professores.

---

## 2. Arquitetura e Stack Tecnológica

| Camada | Tecnologia | Observações |
| :--- | :--- | :--- |
| **Aplicativo Mobile** | **React Native (Expo Router + TypeScript)** + `react-native-web` | Roda em Android, iOS e navegador do PC (`http://localhost:8082`). Inclui `eas.json` para **Google Play Store (`.aab`)** e **Link Direto de Instalação Android (`.apk`)**. |
| **Painel Web Administrativo** | **Next.js 15 (App Router + Tailwind CSS + TypeScript)** | Acesso desktop para a Administradora (`http://localhost:3001`), conectado ao mesmo Supabase. |
| **Pacote Compartilhado** | **`@ballet/shared`** | Tipagem do banco, gerador local **Pix BR Code / EMVCo com valor fixo e CRC16 (custo R\$ 0,00)**, gerador de link **WhatsApp (`wa.me`)**, validações de **convites e username único**, cálculos de planos/descontos/parcelas, algoritmo de **Rifas** e exportação CSV. |
| **Backend / BaaS** | **Supabase (PostgreSQL + Auth + RLS + Storage + Realtime)** + **Next.js API Routes** | Banco relacional ACID com 8 migrations versionadas (`0001` a `0008`), criptografia **AES-256-GCM + Blind Index HMAC-SHA256** no servidor, funções SQL financeiras e buckets privados (`comprovantes` e `albuns`). |

### 2.1 Identidade Visual e Padrão UX/UI Mobile (v2.0)
- **Paleta:** Vinho/bordô institucional (`#8A1538`), fundo suave (`#F8F9FA`), cards brancos (`#FFFFFF`, `borderRadius: 16`, padding `18px`, sombra sutil), botões (`borderRadius: 12`), alertas em dourado/pêssego (`#FFF8EE` / `#C67D24`) e sucesso em verde petróleo (`#0F766E`).
- **Menu Lateral Recolhível Flutuante (Drawer):** Botão flutuante bordô no **canto superior esquerdo** (com indicador de notificações) que abre com animação suave uma janela lateral ocupando a esquerda da tela com os itens do perfil, badges de contagem e fechamento ao tocar fora ou no `X`. Substitui a barra inferior em todos os perfis (`Admin`, `Responsável` e `Aluna`).
- **Seletor de Alunas Story-style:** Avatares circulares com foto (`foto_url` com fallback para iniciais estilizadas), nome, turma/nível e destaque bordô com selo de check na aluna ativa.
- **Cards com Ação Direta (CTAs):** Card Financeiro (Responsável) com valor, vencimento e botão **Copiar código Pix** direto; Card **Próxima Aula** com horário, sala e uniforme/sapatilha; grade de **Acesso Rápido**; e **Últimos Avisos** com tags (`Festival`, `Feriado`), bolinha de não lido, modal de leitura completa e **Confirmar leitura** persistida localmente.

---

## 3. Especificações Funcionais Novas e Atualizadas

### 3.1 Turmas com Horário, Valor Padrão, Descontos Individuais e Pop-up de Resumo
- **Valor Padrão da Turma (`turmas.valor_mensalidade_padrao`):** A Administradora cria e edita qualquer turma definindo nome, dias/horário, sala e valor padrão da mensalidade (ex.: *Baby Class = R\$ 50,00*, *Ballet Infantil I = R\$ 100,00*).
- **Desconto Individual dentro da Turma:** Ao cadastrar ou editar uma aluna em uma turma específica, o sistema herda o valor da turma e permite aplicar:
  - Valor integral da turma;
  - **Desconto individual em R\$ fixo ou %** (ex.: *Maria do Baby Class com R\$ 20,00 de desconto paga R\$ 30,00*); ou
  - **Bolsista 100% (Isenta)** — nunca entra como inadimplente.
- **Visualização de Fotos e Pop-up de Resumo da Turma:**
  - Cada card de turma exibe uma galeria horizontal com as **fotos/avatares das alunas** (`foto_url` com fallback para iniciais) e ponto indicador de status no mês.
  - Ao tocar na turma, abre um **Pop-up (Modal)** contendo:
    1. **Indicadores:** Quantas pagaram no mês atual, quantas ainda não pagaram e quantos bolsistas existem na turma (separando integral 100% vs. com desconto);
    2. **Quem ainda não pagou no mês atual** (com foto, status, valor e botão rápido de **WhatsApp**);
    3. **Quem pagou no mês atual** (com foto e valor);
    4. **Bolsistas / Descontos da turma** (com foto e regra aplicada).

### 3.2 Sistema Completo de Rifas Sazonais
- **Criação e Distribuição em Ordem Alfabética (Admin):**
  - A Administradora cria uma rifa definindo nome, prêmio, valor por número (ex.: R\$ 10,00), data do sorteio e **quantidade de números por aluna** (ex.: 10).
  - O sistema ordena automaticamente todas as alunas ativas de **A a Z (`localeCompare('pt-BR')`)** e atribui faixas sequenciais sem sobreposição.
- **Registro de Venda (Aluna e Responsável):**
  - Ao tocar em um número da sua grade, registra **nome** e **telefone de contato** do comprador (com edição ou cancelamento).
- **Exibição por Turma:**
  - Visível para Administradora, Alunas e Responsáveis: exibe para cada turma **quantos números a turma tem**, **quantos já foram vendidos**, **quantos faltam** e a barra percentual de progresso.
- **Solicitação e Aprovação de Números Extras:**
  - Quando uma aluna vende **100% dos seus números atribuídos**, o botão **Solicitar mais números** é liberado.
  - A solicitação entra na fila da Administradora (`solicitacoes_numeros_rifa` com status `pendente`).
  - Ao **Aprovar**, o sistema **aumenta o número total da rifa (`numero_final`)** e gera automaticamente os novos números sequenciais exclusivamente para a aluna solicitante.

- **Persistência (modo conectado):** campanha, bilhetes, vendas, solicitações e acertos ficam em `rifas`, `bilhetes_rifa`, `solicitacoes_numeros_rifa` e `acertos_rifa`. As regras críticas rodam no servidor (migração `0012`): a solicitação só é aceita se a aluna vendeu todos os números e não tem outra pendente; a aprovação é atômica (`fn_aprovar_solicitacao_rifa`, só admin); o progresso por turma vem de `fn_resumo_rifa_por_turma` (apenas totais); um gatilho impede alterar número/aluna dos bilhetes. Sem rifa cadastrada, o app mostra "Nenhuma rifa ativa" (a Administradora cai direto na criação).

### 3.3 Chats por Turma + Chat Geral para os Pais
- **Chat Geral — Pais e Responsáveis (`turma_id IS NULL`):** Canal fixado no topo para troca geral entre pais/responsáveis e a diretoria (oculto para o perfil `Aluna`).
- **Chats por Turma:** Salas exclusivas por turma com indicador de proteção infantil (`faixa_etaria_restrita`).
- **Moderação da Administradora:**
  - **Apagar mensagem** (*soft delete* preservando auditoria e exibindo *"Mensagem removida pela moderação"*);
  - **Silenciar / Liberar usuário** por sala;
  - **Alternar restrição** (*Restrito a Responsáveis/Admin* vs. *Aberto*) por turma.

### 3.4 Convites via WhatsApp, Nome de Usuário Único e Criptografia de Dados Sensíveis (v2.1)
- **Geração de Link Único pela Administradora (Web e Mobile):** A administradora informa o WhatsApp do responsável (+ nome e alunas pré-vinculadas opcionais) e envia o convite pelo WhatsApp (`wa.me`). O token de 256 bits é salvo apenas como hash SHA-256 em `public.convites_cadastro` (uso único e validade configurável de 24h a 7 dias).
- **Cadastro com Username Único e Senha:** Ao abrir o link (no navegador em `/convite/[token]` ou direto no app via Deep Link `escolaballet://convite/[token]` / App Links), o responsável vê o WhatsApp já vinculado (mascarado) e escolhe seu `@username` único + senha forte (hash bcrypt no Supabase Auth).
- **Criptografia em Coluna (AES-256-GCM + Blind Index HMAC-SHA256):** Telefones WhatsApp, nomes em convites, e-mail interno e dados sensíveis são cifrados no servidor (`apps/web/src/lib/criptografia.ts`) antes de gravar no banco e descriptografados sob demanda apenas para administradores autenticados (ex.: `/api/admin/inadimplencia`). Detalhes em `docs/convites_e_criptografia.md`.

---

## 4. Modelagem do Banco de Dados (Migrations Versionadas)

Todas as migrations estão em `supabase/migrations/` e devem ser aplicadas em ordem numérica:

1. `0001_schema_inicial.sql` — 21 tabelas base, enums, triggers de integridade (`autorizacao_imagem_ativa`, `medidas_atualizadas_em`), `gerar_mensalidades_competencia` e `atualizar_cobrancas_vencidas`.
2. `0002_rls_policies.sql` — Políticas RLS por perfil e criação dos buckets `comprovantes` (privado) e `albuns`.
3. `0003_chat_geral_pais.sql` — Permite `turma_id NULL` em `mensagens_chat` e `chat_silenciamentos` para suportar o **Chat Geral dos Pais** com RLS dedicada.
4. `0004_aluno_foto_url.sql` — Adiciona coluna `foto_url` em `alunos` para exibição de fotos nos seletores e cards de turma.
5. `0005_aluna_e_rifas_extras.sql` — Adiciona valor `'aluna'` ao enum `perfil_usuario` e cria a tabela `solicitacoes_numeros_rifa` + RLS para pedidos de lotes extras.
6. `0006_correcoes_seguranca_integridade.sql` — Endurecimento de segurança RLS (restrição de colunas editáveis por responsável, `search_path` fixo em funções `SECURITY DEFINER`, bloqueio de contas inativas, silenciamento único no chat geral e leitura segura de autores).
7. `0007_valor_mensalidade_turma.sql` — Adiciona `valor_mensalidade_padrao` em `turmas` e função `fn_valor_base_efetivo_aluno` para herança de valor da turma com descontos individuais.
8. `0008_convites_username_criptografia.sql` — Suporte a `username` único em `usuarios`, colunas PII cifradas (`*_enc` + `telefone_whatsapp_hash`) e tabela `convites_cadastro` com `token_hash` e RLS restrito a admins.

---

## 5. Status de Entrega (Implementado vs. Próxima Fase)

### Já Implementado e Validado (App Mobile + Painel Web + Supabase + `@ballet/shared`)
- Auth, RBAC com 3 perfis ativos (`Admin`, `Responsável`, `Aluna`) + `Professor` preparado no banco, Onboarding LGPD por filho e Seletor Multi-Alunos Story-style.
- Menu Lateral Recolhível Flutuante (Drawer) no canto superior esquerdo em todos os perfis.
- Núcleo Financeiro completo: Dashboard Unificado, Exportação Contábil (CSV/PDF), Cobranças Extras (Figurinos/Eventos parcelados), Despesas, Pix Copia e Cola com valor fixo (custo zero), Fila de Conciliação e Inadimplência com botão WhatsApp (`wa.me`).
- Turmas com edição de horário/sala/valor padrão, cadastro de alunas com desconto individual, galeria de fotos e **Pop-up de resumo financeiro/bolsistas por turma**.
- **Rifas Sazonais completas:** criação com distribuição alfabética, registro de comprador/telefone, progresso por turma e solicitação/aprovação de lotes extras aumentando o total da rifa.
- **Chats por Turma + Chat Geral para os Pais** com moderação (apagar, silenciar, restringir turma).
- Agenda/Ensaios Extras, Mural de Avisos (com confirmação de leitura) e Ficha de Medidas + Exportação CSV por turma.

### Evoluções Futuras (Próxima Fase)
1. **Álbuns de Fotos:** Galeria hierárquica (`Ano > Evento`), upload em lote no Painel Web com compressão/thumbnails e alerta de autorização de imagem LGPD.
2. **Disparo Real de Push Notifications em Produção:** Edge Function conectada ao Expo Push / FCM.
3. **Ativação da Interface do Perfil Professor:** Quando a escola passar a cadastrar professores.
