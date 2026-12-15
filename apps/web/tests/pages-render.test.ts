import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const webRoot = path.resolve(import.meta.dirname, '..');
const srcRoot = path.join(webRoot, 'src');

// Garante modo preview local (sem chamadas reais ao Supabase durante SSR)
delete process.env.NEXT_PUBLIC_SUPABASE_URL;
delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const mockNextLinkUrl = pathToFileURL(path.join(webRoot, '__mock_next_link__.mjs')).href;
const mockNextNavUrl = pathToFileURL(path.join(webRoot, '__mock_next_navigation__.mjs')).href;

// Hooks de resolucao e transpilacao TSX para executar componentes Next.js no node:test
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'next/link') {
      return { url: mockNextLinkUrl, shortCircuit: true };
    }
    if (specifier === 'next/navigation') {
      return { url: mockNextNavUrl, shortCircuit: true };
    }
    if (specifier.startsWith('@/')) {
      const base = path.join(srcRoot, specifier.slice(2));
      for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === mockNextLinkUrl) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          import React from 'react';
          export default function Link({ href, children, ...props }) {
            return React.createElement('a', { href, ...props }, children);
          }
        `,
      };
    }
    if (url === mockNextNavUrl) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export function usePathname() { return '/'; }
          export function useRouter() { return { push() {}, replace() {} }; }
        `,
      };
    }
    if (url.startsWith('file://') && url.endsWith('.tsx')) {
      const filePath = fileURLToPath(url);
      const raw = fs.readFileSync(filePath, 'utf8');
      const transpiled = ts.transpileModule(raw, {
        fileName: filePath,
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
        },
      });
      return {
        format: 'module',
        shortCircuit: true,
        source: transpiled.outputText,
      };
    }
    return nextLoad(url, context);
  },
});

test('AdminShell: renderiza navegacao completa e aviso de pre-visualizacao quando sem Supabase', async () => {
  const { AdminShell } = await import('../src/components/AdminShell.tsx');
  const html = renderToStaticMarkup(
    React.createElement(AdminShell, null, React.createElement('div', null, 'Conteudo Teste'))
  );

  assert.ok(html.includes('Escola de Ballet'));
  assert.ok(html.includes('Dashboard Financeiro'));
  assert.ok(html.includes('Conciliação Pix'));
  assert.ok(html.includes('Inadimplência'));
  assert.ok(html.includes('Alunos e Medidas'));
  assert.ok(html.includes('Convites WhatsApp'));
  assert.ok(html.includes('Figurinos e Despesas'));
  assert.ok(html.includes('Agenda e Avisos'));
  assert.ok(html.includes('Configurações'));
  assert.ok(html.includes('Modo de Pré-visualização Local'));
  assert.ok(html.includes('Conteudo Teste'));
});

test('DashboardFinanceiroPage: renderiza KPIs, segmentos e botoes de exportacao/impressao', async () => {
  const { default: DashboardFinanceiroPage } = await import('../src/app/page.tsx');
  const html = renderToStaticMarkup(React.createElement(DashboardFinanceiroPage));

  assert.ok(html.includes('Dashboard Financeiro Unificado'));
  assert.ok(html.includes('Total de Entradas'));
  assert.ok(html.includes('Total de Saídas (Despesas)'));
  assert.ok(html.includes('Saldo Líquido do Período'));
  assert.ok(html.includes('Previsão a Receber (Pendente)'));
  assert.ok(html.includes('Mensalidades Pagas'));
  assert.ok(html.includes('Figurinos e Eventos'));
  assert.ok(html.includes('Rifas Confirmadas'));
  assert.ok(html.includes('Outras Receitas'));
  assert.ok(html.includes('Exportar CSV'));
  assert.ok(html.includes('Imprimir / PDF'));
});

test('AlunosPage: renderiza filtros de status, busca, tabela e botao de exportar medidas', async () => {
  const { default: AlunosPage } = await import('../src/app/alunos/page.tsx');
  const html = renderToStaticMarkup(React.createElement(AlunosPage));

  assert.ok(html.includes('Alunos, Planos e Medidas'));
  assert.ok(html.includes('Exportar Medidas (CSV)'));
  assert.ok(html.includes('Uso de Imagem (LGPD)'));
  assert.ok(html.includes('Somente Ativos'));
  assert.ok(html.includes('Somente Inativos'));
  assert.ok(html.includes('Nenhum aluno encontrado.'));
});

test('ConciliacaoPage: renderiza fila vazia e area de analise de comprovante', async () => {
  const { default: ConciliacaoPage } = await import('../src/app/conciliacao/page.tsx');
  const html = renderToStaticMarkup(React.createElement(ConciliacaoPage));

  assert.ok(html.includes('Mesa de Conciliação Pix'));
  assert.ok(html.includes('Fila em Análise (0)'));
  assert.ok(html.includes('Nenhum comprovante aguardando aprovação.'));
});

test('InadimplenciaPage: renderiza filtros de ativos/inativos e tabela de pendencias', async () => {
  const { default: InadimplenciaPage } = await import('../src/app/inadimplencia/page.tsx');
  const html = renderToStaticMarkup(React.createElement(InadimplenciaPage));

  assert.ok(html.includes('Controle de Inadimplência'));
  assert.ok(html.includes('Alunos Ativos'));
  assert.ok(html.includes('Inativos com Pendência'));
  assert.ok(html.includes('Nenhuma pendência vencida para o filtro selecionado.'));
});

test('FinanceiroLancamentosPage: renderiza formularios de cobranca extra, despesa e rotina mensal', async () => {
  const { default: FinanceiroLancamentosPage } = await import('../src/app/financeiro/page.tsx');
  const html = renderToStaticMarkup(React.createElement(FinanceiroLancamentosPage));

  assert.ok(html.includes('Figurinos, Eventos e Despesas'));
  assert.ok(html.includes('Gerar Mensalidades do Mês Atual'));
  assert.ok(html.includes('Nova Cobrança Extra (Figurino / Evento)'));
  assert.ok(html.includes('Lançar Despesa da Escola (Saída)'));
});

test('AgendaAvisosPage: renderiza formularios de mural de avisos e calendario de ensaios', async () => {
  const { default: AgendaAvisosPage } = await import('../src/app/agenda/page.tsx');
  const html = renderToStaticMarkup(React.createElement(AgendaAvisosPage));

  assert.ok(html.includes('Agenda, Ensaios Extras e Mural de Avisos'));
  assert.ok(html.includes('Publicar Comunicado no Mural'));
  assert.ok(html.includes('Cadastrar Ensaio Extra / Recesso'));
  assert.ok(html.includes('Destacar como alteração da grade normal'));
});

test('ConfiguracoesPage: renderiza parametros Pix, template WhatsApp e botao de teste Pix', async () => {
  const { default: ConfiguracoesPage } = await import('../src/app/configuracoes/page.tsx');
  const html = renderToStaticMarkup(React.createElement(ConfiguracoesPage));

  assert.ok(html.includes('Configurações da Escola'));
  assert.ok(html.includes('Chave Pix da Escola'));
  assert.ok(html.includes('Template de Cobrança WhatsApp'));
  assert.ok(html.includes('Testar Geração Pix (R$ 150,00)'));
});

test('ConvitesPage: renderiza formulario de link de convite WhatsApp e historico', async () => {
  const { default: ConvitesPage } = await import('../src/app/convites/page.tsx');
  const html = renderToStaticMarkup(React.createElement(ConvitesPage));

  assert.ok(html.includes('Convites de Cadastro via WhatsApp'));
  assert.ok(html.includes('WhatsApp do Responsável'));
  assert.ok(html.includes('Gerar Link de Cadastro'));
  assert.ok(html.includes('Convites Emitidos Recentemente'));
});

test('regressao (web/financeiro): pagina usa calcularDatasParcelas e obterDataLocalIso sem overflow de fevereiro', () => {
  const src = fs.readFileSync(path.join(srcRoot, 'app/financeiro/page.tsx'), 'utf8');
  assert.ok(src.includes('calcularDatasParcelas'));
  assert.ok(src.includes('obterDataLocalIso'));
  assert.equal(src.includes('new Date(ano, mes - 1 + idx, dia)'), false);
});

test('regressao (web/AdminShell): valida perfil admin e ativo === true com controle de unmount', () => {
  const src = fs.readFileSync(path.join(srcRoot, 'components/AdminShell.tsx'), 'utf8');
  assert.ok(src.includes("select('perfil, ativo')"));
  assert.ok(src.includes("perfilData?.perfil === 'admin' && perfilData?.ativo === true"));
  assert.ok(src.includes('mounted = false'));
});

test('regressao (web/conciliacao): evita race condition em signedUrl, usa data local e trata erros', () => {
  const src = fs.readFileSync(path.join(srcRoot, 'app/conciliacao/page.tsx'), 'utf8');
  assert.ok(src.includes('cancelled = true'));
  assert.ok(src.includes('obterDataLocalIso()'));
  assert.ok(src.includes('Erro ao aprovar pagamento'));
  assert.ok(src.includes('Erro ao rejeitar comprovante'));
});

test('web/inadimplencia e .well-known: descriptografia admin sob demanda e endpoints App Links/Universal Links existem', () => {
  const inadPage = fs.readFileSync(path.join(srcRoot, 'app/inadimplencia/page.tsx'), 'utf8');
  assert.ok(inadPage.includes('/api/admin/inadimplencia'));

  const inadApi = fs.readFileSync(path.join(srcRoot, 'app/api/admin/inadimplencia/route.ts'), 'utf8');
  assert.ok(inadApi.includes('descriptografarTexto'));
  assert.ok(inadApi.includes('exigirAdmin'));
  const apiHelpers = fs.readFileSync(path.join(srcRoot, 'lib/apiHelpers.ts'), 'utf8');
  assert.ok(apiHelpers.includes('verificarAdminPorBearer'));

  const assetLinks = fs.readFileSync(
    path.join(srcRoot, 'app/.well-known/assetlinks.json/route.ts'),
    'utf8'
  );
  assert.ok(assetLinks.includes('com.escoladeballet.app'));

  const aasa = fs.readFileSync(
    path.join(srcRoot, 'app/.well-known/apple-app-site-association/route.ts'),
    'utf8'
  );
  assert.ok(aasa.includes('/convite/*'));
});
