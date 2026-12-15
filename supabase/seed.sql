-- ============================================================================
-- seed.sql
-- Dados iniciais obrigatorios para primeiro uso do aplicativo
-- ============================================================================

insert into public.configuracoes_escola (
  nome_escola,
  pix_chave,
  pix_nome_recebedor,
  pix_cidade_recebedor
)
values (
  'Escola de Ballet',
  '00000000000000',
  'ESCOLA DE BALLET',
  'SAO PAULO'
);

insert into public.termos_versoes (tipo, versao, conteudo_texto, ativo)
values
  (
    'regulamento_interno',
    '1.0',
    'REGULAMENTO INTERNO DA ESCOLA DE BALLET (Versão 1.0)

1. Matrículas e Mensalidades: As mensalidades possuem vencimento mensal conforme plano acordado no cadastro. Reajustes futuros preservam integralmente o histórico financeiro anterior.
2. Uniformes e Figurinos: Taxas de espetáculos, festivais e aquisição/aluguel de figurinos são lançadas separadamente da mensalidade regular.
3. Pontualidade e Ensaios: Os horários regulares e ensaios extras são comunicados oficialmente pela agenda e mural de avisos do aplicativo.
4. Comunicação e Conduta: O ambiente do aplicativo é exclusivo para a comunidade escolar, estando sujeito à moderação da administração.',
    true
  ),
  (
    'uso_imagem',
    '1.0',
    'TERMO DE AUTORIZAÇÃO DE USO DE IMAGEM (LGPD — Versão 1.0)

Autorizo, de forma livre, informada e inequívoca (Lei nº 13.709/2018 - LGPD), a utilização da imagem e voz do(a) aluno(a) captadas durante aulas, ensaios, festivais e apresentações promovidas pela Escola de Ballet, para exibição nos álbuns internos do aplicativo e divulgação institucional da escola.

Esta autorização pode ser revogada ou alterada a qualquer momento diretamente na aba Perfil > Documentos e Termos do aplicativo.',
    true
  );
