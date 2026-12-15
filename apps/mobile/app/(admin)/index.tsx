import React, { useEffect, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  arredondarMoeda,
  formatarDataBR,
  formatarMoedaBRL,
  gerarCsvFechamentoFinanceiro,
  gerarLinkWhatsAppCobranca,
  obterDataLocalIso,
  type CategoriaDespesa,
} from '@ballet/shared';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { useApp } from '@/contexts/AppContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  PREVIEW_ADMIN_CONCILIACAO,
  PREVIEW_ADMIN_DESPESAS,
  PREVIEW_ADMIN_INADIMPLENCIA,
  type AdminConciliacaoItem,
  type AdminDespesaItem,
  type AdminInadimplenciaItem,
} from '@/lib/previewData';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

type SubAba = 'resumo' | 'conciliacao' | 'inadimplencia' | 'lancamentos';

const CATEGORIAS_DESPESA: Array<{ valor: CategoriaDespesa; label: string }> = [
  { valor: 'aluguel', label: 'Aluguel' },
  { valor: 'costureira_figurinos', label: 'Costureira / Figurinos' },
  { valor: 'professores', label: 'Professores' },
  { valor: 'manutencao', label: 'Manutenção' },
  { valor: 'luz_agua', label: 'Luz / Água' },
  { valor: 'outros', label: 'Outros' },
];

function rotuloCategoriaDespesa(cat: string): string {
  return CATEGORIAS_DESPESA.find((c) => c.valor === cat)?.label ?? cat;
}

function deslocarCompetencia(competencia: string, deltaMeses: number): string {
  const [mStr, aStr] = competencia.split('/');
  const m = Number(mStr);
  const a = Number(aStr);
  const d = new Date(a, m - 1 + deltaMeses, 1);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export default function AdminFinanceiroScreen() {
  const {
    configEscola,
    setAdminConciliacaoBadgeCount,
    acertosRifa,
    responderAcertoRifa,
    turmasAdmin,
  } = useApp();
  const [subAba, setSubAba] = useState<SubAba>('resumo');
  const [tipoLancamento, setTipoLancamento] = useState<'despesa' | 'extra' | 'receita'>('despesa');
  const [mesSelecionado, setMesSelecionado] = useState(() => {
    if (!isSupabaseConfigured) return '05/2026';
    const hoje = new Date();
    return `${String(hoje.getMonth() + 1).padStart(2, '0')}/${hoje.getFullYear()}`;
  });

  // Dados Financeiros
  const [mensalidadesPagas, setMensalidadesPagas] = useState(isSupabaseConfigured ? 0 : 4860);
  const [figurinosPagos, setFigurinosPagos] = useState(isSupabaseConfigured ? 0 : 1450);
  const [rifasConfirmadas, setRifasConfirmadas] = useState(isSupabaseConfigured ? 0 : 620);
  const [outrasReceitas, setOutrasReceitas] = useState(isSupabaseConfigured ? 0 : 250);
  const [previsaoPendente, setPrevisaoPendente] = useState(isSupabaseConfigured ? 0 : 985);
  const [despesas, setDespesas] = useState<AdminDespesaItem[]>(
    isSupabaseConfigured ? [] : PREVIEW_ADMIN_DESPESAS
  );
  const [filaConciliacao, setFilaConciliacao] = useState<AdminConciliacaoItem[]>(
    isSupabaseConfigured ? [] : PREVIEW_ADMIN_CONCILIACAO
  );
  const [inadimplentes, setInadimplentes] = useState<AdminInadimplenciaItem[]>(
    isSupabaseConfigured ? [] : PREVIEW_ADMIN_INADIMPLENCIA
  );
  const [filtroInad, setFiltroInad] = useState<'ativo' | 'inativo'>('ativo');

  // Modal de rejeicao de comprovante / estorno de baixa
  const [itemRejeitando, setItemRejeitando] = useState<AdminConciliacaoItem | null>(null);
  const [motivoRejeicao, setMotivoRejeicao] = useState('');
  const [aprovadosRecentes, setAprovadosRecentes] = useState<AdminConciliacaoItem[]>([]);
  const [itemEstornando, setItemEstornando] = useState<AdminConciliacaoItem | null>(null);
  const [motivoEstorno, setMotivoEstorno] = useState('');

  // Form rapido de despesa, cobranca extra (figurino/evento) e outra receita
  const [despDescricao, setDespDescricao] = useState('');
  const [despValor, setDespValor] = useState('');
  const [despCategoria, setDespCategoria] = useState<CategoriaDespesa>('aluguel');
  const [extraAlunoId, setExtraAlunoId] = useState<string>(() => turmasAdmin[0]?.alunas[0]?.id ?? '');
  const [extraDescricao, setExtraDescricao] = useState('');
  const [extraValorParcela, setExtraValorParcela] = useState('');
  const [extraParcelas, setExtraParcelas] = useState('1');
  const [receitaDesc, setReceitaDesc] = useState('');
  const [receitaValor, setReceitaValor] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const acertosRifaEmAnalise = acertosRifa.filter((a) => a.status === 'em_analise');
  const totalFilaConciliacao = filaConciliacao.length + acertosRifaEmAnalise.length;

  useEffect(() => {
    setAdminConciliacaoBadgeCount(totalFilaConciliacao);
  }, [totalFilaConciliacao, setAdminConciliacaoBadgeCount]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;

    const [mesStr, anoStr] = mesSelecionado.split('/');
    const mes = Number(mesStr);
    const ano = Number(anoStr);
    const inicioMes = `${ano}-${String(mes).padStart(2, '0')}-01`;
    const proximoMes = mes === 12 ? `${ano + 1}-01-01` : `${ano}-${String(mes + 1).padStart(2, '0')}-01`;
    const inicioMesTs = new Date(ano, mes - 1, 1).toISOString();
    const proximoMesTs = new Date(ano, mes, 1).toISOString();

    async function carregarReal() {
      const [mensRes, extrasRes, despRes, outrasRes, rifasRes] = await Promise.all([
        supabase
          .from('mensalidades')
          .select('id, competencia, valor_cobrado, data_vencimento, status, comprovante_url, comprovante_enviado_em, alunos(nome_completo, status, usuarios(nome_completo, telefone_whatsapp))')
          .eq('competencia', mesSelecionado),
        supabase
          .from('cobrancas_extras')
          .select('id, descricao, valor_cobrado, data_vencimento, status, comprovante_url, comprovante_enviado_em, alunos(nome_completo, status, usuarios(nome_completo, telefone_whatsapp))')
          .gte('data_vencimento', inicioMes)
          .lt('data_vencimento', proximoMes),
        supabase
          .from('despesas')
          .select('id, categoria, descricao, valor, data_despesa')
          .gte('data_despesa', inicioMes)
          .lt('data_despesa', proximoMes)
          .order('data_despesa', { ascending: false }),
        supabase
          .from('outras_receitas')
          .select('valor')
          .gte('data_recebimento', inicioMes)
          .lt('data_recebimento', proximoMes),
        supabase
          .from('acertos_rifa')
          .select('valor_total')
          .eq('status', 'confirmado')
          .gte('validado_em', inicioMesTs)
          .lt('validado_em', proximoMesTs),
      ]);

      if (cancelled) return;

      let mPagas = 0;
      let fPagos = 0;
      let prev = 0;
      const fila: AdminConciliacaoItem[] = [];
      const inad: AdminInadimplenciaItem[] = [];

      type AlunoJoin = {
        nome_completo?: string;
        status?: 'ativo' | 'inativo';
        usuarios?: { nome_completo?: string; telefone_whatsapp?: string | null } | null;
      } | null;

      for (const m of mensRes.data ?? []) {
        const val = Number(m.valor_cobrado);
        const a = m.alunos as unknown as AlunoJoin;
        if (m.status === 'pago') mPagas += val;
        else if (m.status === 'em_analise') {
          prev += val;
          fila.push({
            id: m.id,
            origem: 'mensalidades',
            alunoNome: a?.nome_completo ?? 'Aluno',
            turma: 'Mensalidade',
            descricao: `Mensalidade ${m.competencia}`,
            valor: val,
            vencimento: m.data_vencimento,
            enviadoEm: m.comprovante_enviado_em ?? m.data_vencimento,
            comprovanteUrl: m.comprovante_url,
          });
        } else if (m.status === 'vencido') {
          prev += val;
          inad.push({
            id: m.id,
            origem: 'mensalidades',
            alunoNome: a?.nome_completo ?? 'Aluno',
            alunoStatus: a?.status ?? 'ativo',
            responsavelNome: a?.usuarios?.nome_completo ?? 'Responsável',
            telefoneWhatsapp: a?.usuarios?.telefone_whatsapp ?? null,
            descricao: `Mensalidade ${m.competencia}`,
            valor: val,
            vencimento: m.data_vencimento,
          });
        } else if (m.status === 'pendente') {
          prev += val;
        }
      }

      for (const c of extrasRes.data ?? []) {
        const val = Number(c.valor_cobrado);
        const a = c.alunos as unknown as AlunoJoin;
        if (c.status === 'pago') fPagos += val;
        else if (c.status === 'em_analise') {
          prev += val;
          fila.push({
            id: c.id,
            origem: 'cobrancas_extras',
            alunoNome: a?.nome_completo ?? 'Aluno',
            turma: 'Evento / Figurino',
            descricao: c.descricao,
            valor: val,
            vencimento: c.data_vencimento,
            enviadoEm: c.comprovante_enviado_em ?? c.data_vencimento,
            comprovanteUrl: c.comprovante_url,
          });
        } else if (c.status === 'vencido') {
          prev += val;
          inad.push({
            id: c.id,
            origem: 'cobrancas_extras',
            alunoNome: a?.nome_completo ?? 'Aluno',
            alunoStatus: a?.status ?? 'ativo',
            responsavelNome: a?.usuarios?.nome_completo ?? 'Responsável',
            telefoneWhatsapp: a?.usuarios?.telefone_whatsapp ?? null,
            descricao: c.descricao,
            valor: val,
            vencimento: c.data_vencimento,
          });
        } else if (c.status === 'pendente') {
          prev += val;
        }
      }

      const rConfirmadas = (rifasRes.data ?? []).reduce((acc, r) => acc + Number(r.valor_total), 0);
      const oReceitas = (outrasRes.data ?? []).reduce((acc, o) => acc + Number(o.valor), 0);

      setMensalidadesPagas(arredondarMoeda(mPagas));
      setFigurinosPagos(arredondarMoeda(fPagos));
      setRifasConfirmadas(arredondarMoeda(rConfirmadas));
      setOutrasReceitas(arredondarMoeda(oReceitas));
      setPrevisaoPendente(arredondarMoeda(prev));
      setFilaConciliacao(fila);
      setInadimplentes(inad);
      setDespesas(
        (despRes.data ?? []).map((d) => ({
          id: d.id,
          categoria: d.categoria,
          descricao: d.descricao,
          valor: Number(d.valor),
          data: d.data_despesa,
        }))
      );
    }

    carregarReal();
    return () => {
      cancelled = true;
    };
  }, [mesSelecionado]);

  const totalEntradas = arredondarMoeda(
    mensalidadesPagas + figurinosPagos + rifasConfirmadas + outrasReceitas
  );
  const totalSaidas = arredondarMoeda(despesas.reduce((acc, d) => acc + d.valor, 0));
  const saldoLiquido = arredondarMoeda(totalEntradas - totalSaidas);

  async function abrirComprovante(item: AdminConciliacaoItem) {
    if (!isSupabaseConfigured || !item.comprovanteUrl) {
      setFeedback('Pré-visualização de comprovante disponível apenas com arquivo enviado ao Supabase.');
      return;
    }
    const { data, error } = await supabase.storage
      .from('comprovantes')
      .createSignedUrl(item.comprovanteUrl, 300);
    if (error || !data?.signedUrl) {
      setFeedback('Não foi possível gerar o link seguro do comprovante.');
      return;
    }
    await Linking.openURL(data.signedUrl);
  }

  async function aprovarComprovante(item: AdminConciliacaoItem) {
    if (isSupabaseConfigured) {
      const { data: userData } = await supabase.auth.getUser();
      const { error } = await supabase
        .from(item.origem)
        .update({
          status: 'pago',
          pago_em: new Date().toISOString(),
          validado_por: userData.user?.id ?? null,
          motivo_rejeicao: null,
        })
        .eq('id', item.id);
      if (error) {
        setFeedback(`Erro ao aprovar pagamento: ${error.message}`);
        return;
      }
    }

    setFilaConciliacao((prev) => prev.filter((i) => !(i.id === item.id && i.origem === item.origem)));
    setAprovadosRecentes((prev) => [item, ...prev]);
    if (item.origem === 'mensalidades') {
      setMensalidadesPagas((v) => arredondarMoeda(v + item.valor));
    } else {
      setFigurinosPagos((v) => arredondarMoeda(v + item.valor));
    }
    setPrevisaoPendente((v) => Math.max(0, arredondarMoeda(v - item.valor)));
    setFeedback(
      `Pagamento de ${item.alunoNome} (${formatarMoedaBRL(item.valor)}) aprovado e somado ao caixa!`
    );
  }

  async function confirmarEstornoBaixa() {
    if (!itemEstornando || !motivoEstorno.trim()) return;
    const hojeIso = obterDataLocalIso();
    const novoStatus = itemEstornando.vencimento < hojeIso ? 'vencido' : 'pendente';

    if (isSupabaseConfigured) {
      await supabase
        .from(itemEstornando.origem)
        .update({
          status: novoStatus,
          pago_em: null,
          motivo_rejeicao: `Estorno: ${motivoEstorno.trim()}`,
        })
        .eq('id', itemEstornando.id);
    }

    setAprovadosRecentes((prev) =>
      prev.filter((i) => !(i.id === itemEstornando.id && i.origem === itemEstornando.origem))
    );
    if (itemEstornando.origem === 'mensalidades') {
      setMensalidadesPagas((v) => Math.max(0, arredondarMoeda(v - itemEstornando.valor)));
    } else {
      setFigurinosPagos((v) => Math.max(0, arredondarMoeda(v - itemEstornando.valor)));
    }
    setPrevisaoPendente((v) => arredondarMoeda(v + itemEstornando.valor));
    setFeedback(
      `Baixa de ${itemEstornando.alunoNome} estornada (${formatarMoedaBRL(itemEstornando.valor)} removido do caixa).`
    );
    setItemEstornando(null);
    setMotivoEstorno('');
  }

  function aprovarRepasseRifa(acertoId: string) {
    const res = responderAcertoRifa(acertoId, true);
    if (res) {
      setRifasConfirmadas((v) => arredondarMoeda(v + res.valorTotal));
      setFeedback(
        `Repasse de rifa de ${res.alunoNome} (${formatarMoedaBRL(res.valorTotal)}) aprovado e somado ao Dashboard!`
      );
    }
  }

  function rejeitarRepasseRifa(acertoId: string) {
    const res = responderAcertoRifa(acertoId, false, 'Comprovante divergente');
    if (res) {
      setFeedback(`Repasse de rifa de ${res.alunoNome} recusado.`);
    }
  }

  function registrarCobrancaExtraMobile() {
    const val = Number(extraValorParcela.replace(',', '.'));
    const qtd = Math.max(1, Math.min(12, Number(extraParcelas) || 1));
    if (!extraDescricao.trim() || !Number.isFinite(val) || val <= 0 || !extraAlunoId) {
      setFeedback('Selecione a aluna, informe descrição e valor válido para a cobrança extra.');
      return;
    }
    const aluna = turmasAdmin.flatMap((t) => t.alunas).find((a) => a.id === extraAlunoId);
    setPrevisaoPendente((v) => arredondarMoeda(v + val * qtd));
    setExtraDescricao('');
    setExtraValorParcela('');
    setExtraParcelas('1');
    setFeedback(
      `Cobrança extra (${qtd}x de ${formatarMoedaBRL(val)}) lançada para ${aluna?.nome ?? 'aluna'} sem misturar com mensalidades!`
    );
  }

  function registrarOutraReceitaMobile() {
    const val = Number(receitaValor.replace(',', '.'));
    if (!receitaDesc.trim() || !Number.isFinite(val) || val <= 0) {
      setFeedback('Informe descrição e valor válido para a receita avulsa.');
      return;
    }
    setOutrasReceitas((v) => arredondarMoeda(v + arredondarMoeda(val)));
    setFeedback(`Outra receita "${receitaDesc.trim()}" (${formatarMoedaBRL(val)}) somada ao caixa!`);
    setReceitaDesc('');
    setReceitaValor('');
  }

  async function confirmarRejeicao() {
    if (!itemRejeitando || !motivoRejeicao.trim()) return;
    const hojeIso = obterDataLocalIso();
    const novoStatus = itemRejeitando.vencimento < hojeIso ? 'vencido' : 'pendente';

    if (isSupabaseConfigured) {
      const { error } = await supabase
        .from(itemRejeitando.origem)
        .update({
          status: novoStatus,
          motivo_rejeicao: motivoRejeicao.trim(),
        })
        .eq('id', itemRejeitando.id);
      if (error) {
        setFeedback(`Erro ao rejeitar comprovante: ${error.message}`);
        return;
      }
    }

    setFilaConciliacao((prev) =>
      prev.filter((i) => !(i.id === itemRejeitando.id && i.origem === itemRejeitando.origem))
    );
    setFeedback(
      `Comprovante de ${itemRejeitando.alunoNome} rejeitado. Status retornou para "${novoStatus}".`
    );
    setItemRejeitando(null);
    setMotivoRejeicao('');
  }

  function cobrarWhatsApp(item: AdminInadimplenciaItem) {
    if (!item.telefoneWhatsapp) {
      setFeedback(`Responsável de ${item.alunoNome} não possui WhatsApp cadastrado.`);
      return;
    }
    try {
      const url = gerarLinkWhatsAppCobranca({
        telefoneWhatsapp: item.telefoneWhatsapp,
        template:
          configEscola?.whatsapp_template_cobranca ??
          'Olá {nome_responsavel}, pendência de {descricao} ({nome_aluno}) no valor de {valor}, vencimento {vencimento}.',
        nomeResponsavel: item.responsavelNome,
        nomeAluno: item.alunoNome,
        descricao: item.descricao,
        valorFormatado: formatarMoedaBRL(item.valor),
        vencimentoFormatado: formatarDataBR(item.vencimento),
      });
      Linking.openURL(url);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Telefone WhatsApp inválido.');
    }
  }

  async function exportarFechamentoCsv() {
    const [mesStr, anoStr] = mesSelecionado.split('/');
    const dataRef = `${anoStr}-${mesStr}-01`;
    const csv = gerarCsvFechamentoFinanceiro(mesSelecionado, [
      {
        data: dataRef,
        tipo: 'Entrada',
        categoria: 'Mensalidades',
        descricao: `Mensalidades Pagas ${mesSelecionado}`,
        status: 'pago',
        valor: mensalidadesPagas,
      },
      {
        data: dataRef,
        tipo: 'Entrada',
        categoria: 'Figurinos e Eventos',
        descricao: 'Pagamentos de Figurinos/Eventos',
        status: 'pago',
        valor: figurinosPagos,
      },
      {
        data: dataRef,
        tipo: 'Entrada',
        categoria: 'Rifas',
        descricao: 'Repasses de Rifas Confirmados',
        status: 'confirmado',
        valor: rifasConfirmadas,
      },
      {
        data: dataRef,
        tipo: 'Entrada',
        categoria: 'Outras Receitas',
        descricao: 'Outras Receitas do Período',
        status: 'pago',
        valor: outrasReceitas,
      },
      ...despesas.map((d) => ({
        data: d.data,
        tipo: 'Saida' as const,
        categoria: d.categoria,
        descricao: d.descricao,
        status: 'pago',
        valor: d.valor,
      })),
    ]);

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fechamento-${mesSelecionado.replace('/', '-')}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback('Relatório contábil CSV exportado com sucesso!');
    } else {
      try {
        await Share.share({
          title: `Fechamento Financeiro ${mesSelecionado}`,
          message: csv,
        });
        setFeedback('Relatório CSV compartilhado com sucesso!');
      } catch {
        setFeedback('Não foi possível abrir o compartilhamento do CSV.');
      }
    }
  }

  async function registrarDespesaRapida() {
    const valorNum = Number(despValor.replace(',', '.'));
    if (!despDescricao.trim() || !Number.isFinite(valorNum) || valorNum <= 0) {
      setFeedback('Preencha descrição e valor válido para lançar a despesa.');
      return;
    }

    const dataLocal = obterDataLocalIso();
    let nova: AdminDespesaItem = {
      id: `desp-${Date.now()}`,
      categoria: despCategoria,
      descricao: despDescricao.trim(),
      valor: arredondarMoeda(valorNum),
      data: dataLocal,
    };

    if (isSupabaseConfigured) {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        setFeedback('Sessão expirada. Faça login novamente.');
        return;
      }
      const { data, error } = await supabase
        .from('despesas')
        .insert({
          categoria: despCategoria,
          descricao: nova.descricao,
          valor: nova.valor,
          data_despesa: nova.data,
          criado_por: userData.user.id,
        })
        .select('id, categoria, descricao, valor, data_despesa')
        .single();

      if (error) {
        setFeedback(`Erro ao salvar despesa: ${error.message}`);
        return;
      }
      if (data) {
        nova = {
          id: data.id,
          categoria: data.categoria,
          descricao: data.descricao,
          valor: Number(data.valor),
          data: data.data_despesa,
        };
      }
    }

    setDespesas((prev) => [nova, ...prev]);
    setDespDescricao('');
    setDespValor('');
    setFeedback(`Despesa "${nova.descricao}" (${formatarMoedaBRL(nova.valor)}) lançada no caixa!`);
  }

  const inadFiltrados = inadimplentes.filter((i) => i.alunoStatus === filtroInad);

  return (
    <View style={styles.screen}>
      <PreviewRoleSwitch />

      {/* Navegacao interna em pills */}
      <View style={styles.subTabsBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subTabsContent}>
          <SubTabBtn
            label="Dashboard"
            ativo={subAba === 'resumo'}
            onPress={() => setSubAba('resumo')}
          />
          <SubTabBtn
            label={`Conciliação (${totalFilaConciliacao})`}
            ativo={subAba === 'conciliacao'}
            destaque={totalFilaConciliacao > 0}
            onPress={() => setSubAba('conciliacao')}
          />
          <SubTabBtn
            label={`Inadimplência (${inadimplentes.filter((i) => i.alunoStatus === 'ativo').length})`}
            ativo={subAba === 'inadimplencia'}
            onPress={() => setSubAba('inadimplencia')}
          />
          <SubTabBtn
            label="Lançamentos"
            ativo={subAba === 'lancamentos'}
            onPress={() => setSubAba('lancamentos')}
          />
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {feedback && (
          <View style={styles.feedbackBox}>
            <Ionicons name="checkmark-circle" size={16} color={COLORS.successText} />
            <Text style={styles.feedbackText}>{feedback}</Text>
            <TouchableOpacity onPress={() => setFeedback(null)}>
              <Ionicons name="close" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>
        )}

        {/* SUB-ABA 1: DASHBOARD UNIFICADO */}
        {subAba === 'resumo' && (
          <>
            <View style={styles.periodRow}>
              <View>
                <Text style={styles.title}>Visão Consolidada</Text>
                <Text style={styles.subtitle}>Competência {mesSelecionado}</Text>
              </View>
              <View style={styles.periodActions}>
                <View style={styles.monthChip}>
                  <TouchableOpacity
                    onPress={() => setMesSelecionado((m) => deslocarCompetencia(m, -1))}
                    accessibilityLabel="Mês anterior"
                  >
                    <Ionicons name="chevron-back" size={16} color={COLORS.primary} />
                  </TouchableOpacity>
                  <Text style={styles.monthChipText}>{mesSelecionado}</Text>
                  <TouchableOpacity
                    onPress={() => setMesSelecionado((m) => deslocarCompetencia(m, 1))}
                    accessibilityLabel="Próximo mês"
                  >
                    <Ionicons name="chevron-forward" size={16} color={COLORS.primary} />
                  </TouchableOpacity>
                </View>
                <TouchableOpacity style={styles.exportChip} onPress={exportarFechamentoCsv}>
                  <Ionicons name="download-outline" size={15} color="#FFFFFF" />
                  <Text style={styles.exportChipText}>CSV</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Card Saldo Liquido */}
            <View style={[styles.card, styles.saldoCard]}>
              <Text style={styles.saldoOverline}>SALDO LÍQUIDO DO PERÍODO</Text>
              <Text style={styles.saldoValor}>{formatarMoedaBRL(saldoLiquido)}</Text>
              <View style={styles.saldoRow}>
                <View style={styles.saldoMini}>
                  <Ionicons name="arrow-up-circle" size={16} color="#A7F3D0" />
                  <View>
                    <Text style={styles.saldoMiniLabel}>Entradas</Text>
                    <Text style={styles.saldoMiniVal}>{formatarMoedaBRL(totalEntradas)}</Text>
                  </View>
                </View>
                <View style={styles.saldoMini}>
                  <Ionicons name="arrow-down-circle" size={16} color="#FECDD3" />
                  <View>
                    <Text style={styles.saldoMiniLabel}>Saídas</Text>
                    <Text style={styles.saldoMiniVal}>{formatarMoedaBRL(totalSaidas)}</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Alerta rapido de Conciliacao se houver comprovantes */}
            {filaConciliacao.length > 0 && (
              <TouchableOpacity
                activeOpacity={0.85}
                style={[styles.card, styles.alertCard]}
                onPress={() => setSubAba('conciliacao')}
              >
                <View style={styles.alertLeft}>
                  <View style={styles.iconWarm}>
                    <Ionicons name="document-text-outline" size={20} color={COLORS.accentWarmIcon} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.alertTitle}>
                      {filaConciliacao.length} comprovante(s) Pix aguardando análise
                    </Text>
                    <Text style={styles.alertSub}>Toque para aprovar e atualizar o fluxo de caixa</Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.accentWarmText} />
              </TouchableOpacity>
            )}

            {/* Entradas segmentadas */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Entradas por Categoria</Text>
              <SegmentoLinha icon="card-outline" label="Mensalidades Pagas" valor={mensalidadesPagas} />
              <SegmentoLinha icon="sparkles-outline" label="Figurinos e Eventos" valor={figurinosPagos} />
              <SegmentoLinha icon="ticket-outline" label="Rifas Confirmadas" valor={rifasConfirmadas} />
              <SegmentoLinha icon="add-circle-outline" label="Outras Receitas" valor={outrasReceitas} last />
            </View>

            {/* Previsao de recebimento */}
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.cardOverline}>PREVISÃO A RECEBER</Text>
                  <Text style={styles.previsaoVal}>{formatarMoedaBRL(previsaoPendente)}</Text>
                  <Text style={styles.previsaoSub}>Cobranças ativas pendentes e em análise</Text>
                </View>
                <TouchableOpacity
                  style={styles.btnSecundario}
                  onPress={() => setSubAba('inadimplencia')}
                >
                  <Text style={styles.btnSecundarioText}>Ver vencidas</Text>
                </TouchableOpacity>
              </View>
            </View>
          </>
        )}

        {/* SUB-ABA 2: FILA DE CONCILIACAO PIX */}
        {subAba === 'conciliacao' && (
          <>
            <Text style={styles.title}>Fila de Conciliação Pix</Text>
            <Text style={styles.subtitle}>
              Valide os comprovantes enviados pelos responsáveis. Ao aprovar, o valor entra imediatamente no Dashboard.
            </Text>

            {totalFilaConciliacao === 0 ? (
              <View style={styles.card}>
                <Text style={styles.vazio}>Nenhum comprovante aguardando validação. Tudo em dia!</Text>
              </View>
            ) : (
              <>
                {acertosRifaEmAnalise.map((ac) => (
                  <View key={ac.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pillCategory}>Repasse de Rifa • {ac.turmaNome}</Text>
                        <Text style={styles.itemNome}>{ac.alunoNome}</Text>
                        <Text style={styles.itemDesc}>
                          {ac.quantidadeBilhetes} bilhete(s) vendido(s) ({ac.comprovanteNome})
                        </Text>
                        <Text style={styles.itemMeta}>Enviado em {formatarDataBR(ac.enviadoEm)}</Text>
                      </View>
                      <Text style={styles.itemValor}>{formatarMoedaBRL(ac.valorTotal)}</Text>
                    </View>
                    <View style={styles.actionsRow}>
                      <TouchableOpacity
                        style={styles.btnAprovar}
                        onPress={() => aprovarRepasseRifa(ac.id)}
                      >
                        <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                        <Text style={styles.btnPrimarioText}>Aprovar Rifa</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.btnRejeitar}
                        onPress={() => rejeitarRepasseRifa(ac.id)}
                      >
                        <Ionicons name="close-circle-outline" size={17} color={COLORS.dangerText} />
                        <Text style={styles.btnRejeitarText}>Recusar</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}

                {filaConciliacao.map((item) => (
                  <View key={item.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pillCategory}>{item.turma}</Text>
                        <Text style={styles.itemNome}>{item.alunoNome}</Text>
                        <Text style={styles.itemDesc}>{item.descricao}</Text>
                        <Text style={styles.itemMeta}>
                          Enviado em {formatarDataBR(item.enviadoEm)} • Venc. {formatarDataBR(item.vencimento)}
                        </Text>
                      </View>
                      <Text style={styles.itemValor}>{formatarMoedaBRL(item.valor)}</Text>
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.comprovantePreview}
                      onPress={() => abrirComprovante(item)}
                    >
                      <Ionicons name="receipt-outline" size={20} color={COLORS.primary} />
                      <Text style={styles.comprovantePreviewText}>
                        {item.comprovanteUrl
                          ? `Abrir comprovante Pix (${formatarMoedaBRL(item.valor)})`
                          : `Comprovante Pix anexado (${formatarMoedaBRL(item.valor)})`}
                      </Text>
                    </TouchableOpacity>

                    <View style={styles.actionsRow}>
                      <TouchableOpacity
                        style={styles.btnAprovar}
                        onPress={() => aprovarComprovante(item)}
                      >
                        <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                        <Text style={styles.btnPrimarioText}>Aprovar</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.btnRejeitar}
                        onPress={() => setItemRejeitando(item)}
                      >
                        <Ionicons name="close-circle-outline" size={17} color={COLORS.dangerText} />
                        <Text style={styles.btnRejeitarText}>Rejeitar</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </>
            )}

            {aprovadosRecentes.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Aprovados Recentemente (Estorno)</Text>
                {aprovadosRecentes.map((ap) => (
                  <View key={`${ap.origem}-${ap.id}`} style={styles.despLinha}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.despDesc}>
                        {ap.alunoNome} — {ap.descricao}
                      </Text>
                      <Text style={styles.itemMeta}>{formatarMoedaBRL(ap.valor)} • Pago</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.btnSecundario}
                      onPress={() => setItemEstornando(ap)}
                    >
                      <Text style={styles.btnSecundarioText}>Estornar</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </>
        )}

        {/* SUB-ABA 3: INADIMPLENCIA COM WHATSAPP */}
        {subAba === 'inadimplencia' && (
          <>
            <Text style={styles.title}>Controle de Inadimplência</Text>
            <Text style={styles.subtitle}>
              Bolsistas 100% são excluídos automaticamente. Cobre direto pelo WhatsApp com texto pronto.
            </Text>

            <View style={styles.segmentControl}>
              <TouchableOpacity
                style={[styles.segBtn, filtroInad === 'ativo' && styles.segBtnAtivo]}
                onPress={() => setFiltroInad('ativo')}
              >
                <Text style={[styles.segText, filtroInad === 'ativo' && styles.segTextAtivo]}>
                  Alunos Ativos
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.segBtn, filtroInad === 'inativo' && styles.segBtnAtivo]}
                onPress={() => setFiltroInad('inativo')}
              >
                <Text style={[styles.segText, filtroInad === 'inativo' && styles.segTextAtivo]}>
                  Inativos com Pendência
                </Text>
              </TouchableOpacity>
            </View>

            {inadFiltrados.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.vazio}>Nenhuma pendência vencida neste filtro.</Text>
              </View>
            ) : (
              inadFiltrados.map((item) => (
                <View key={item.id} style={[styles.card, styles.inadCard]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemNome}>{item.alunoNome}</Text>
                      <Text style={styles.itemDesc}>Resp.: {item.responsavelNome}</Text>
                      <Text style={styles.itemMeta}>
                        {item.descricao} • Venceu em {formatarDataBR(item.vencimento)}
                      </Text>
                    </View>
                    <Text style={[styles.itemValor, { color: COLORS.dangerText }]}>
                      {formatarMoedaBRL(item.valor)}
                    </Text>
                  </View>

                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={styles.btnWhats}
                      onPress={() => cobrarWhatsApp(item)}
                    >
                      <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                      <Text style={styles.btnPrimarioText}>Cobrar no WhatsApp</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.btnSecundario}
                      onPress={() =>
                        setFeedback(
                          'Serviço de notificações Push ainda não configurado. Utilize o WhatsApp para cobrar o responsável.'
                        )
                      }
                    >
                      <Ionicons name="notifications-outline" size={15} color={COLORS.primary} />
                      <Text style={styles.btnSecundarioText}>Push</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </>
        )}

        {/* SUB-ABA 4: LANCAMENTOS (DESPESAS, FIGURINOS/EVENTOS E OUTRAS RECEITAS) */}
        {subAba === 'lancamentos' && (
          <>
            <View style={styles.segmentControl}>
              <TouchableOpacity
                style={[styles.segBtn, tipoLancamento === 'despesa' && styles.segBtnAtivo]}
                onPress={() => setTipoLancamento('despesa')}
              >
                <Text style={[styles.segText, tipoLancamento === 'despesa' && styles.segTextAtivo]}>
                  Despesa
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.segBtn, tipoLancamento === 'extra' && styles.segBtnAtivo]}
                onPress={() => setTipoLancamento('extra')}
              >
                <Text style={[styles.segText, tipoLancamento === 'extra' && styles.segTextAtivo]}>
                  Figurino/Evento
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.segBtn, tipoLancamento === 'receita' && styles.segBtnAtivo]}
                onPress={() => setTipoLancamento('receita')}
              >
                <Text style={[styles.segText, tipoLancamento === 'receita' && styles.segTextAtivo]}>
                  Outra Receita
                </Text>
              </TouchableOpacity>
            </View>

            {tipoLancamento === 'extra' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Lançar Cobrança Extra (Figurino / Evento)</Text>
                <Text style={styles.subtitle}>
                  Lançamento separado da mensalidade, à vista ou parcelado.
                </Text>
                <View style={styles.catRow}>
                  {turmasAdmin
                    .flatMap((t) => t.alunas.map((a) => ({ ...a, turma: t.nome })))
                    .slice(0, 8)
                    .map((a) => (
                      <TouchableOpacity
                        key={a.id}
                        onPress={() => setExtraAlunoId(a.id)}
                        style={[styles.catChip, extraAlunoId === a.id && styles.catChipAtivo]}
                      >
                        <Text
                          style={[
                            styles.catChipText,
                            extraAlunoId === a.id && styles.catChipTextAtivo,
                          ]}
                        >
                          {a.nome}
                        </Text>
                      </TouchableOpacity>
                    ))}
                </View>
                <TextInput
                  style={styles.input}
                  placeholder="Descrição (ex.: Figurino Festival de Inverno)"
                  value={extraDescricao}
                  onChangeText={setExtraDescricao}
                />
                <View style={styles.actionsRow}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Valor parcela (R$)"
                    keyboardType="decimal-pad"
                    value={extraValorParcela}
                    onChangeText={setExtraValorParcela}
                  />
                  <TextInput
                    style={[styles.input, { width: 92 }]}
                    placeholder="Parcelas"
                    keyboardType="number-pad"
                    value={extraParcelas}
                    onChangeText={setExtraParcelas}
                  />
                </View>
                <TouchableOpacity style={styles.btnPrimario} onPress={registrarCobrancaExtraMobile}>
                  <Ionicons name="sparkles-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.btnPrimarioText}>Gerar Cobrança Extra</Text>
                </TouchableOpacity>
              </View>
            )}

            {tipoLancamento === 'receita' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Lançar Outra Receita (Entrada)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Descrição (ex.: Venda de sapatilhas / patrocínio)"
                  value={receitaDesc}
                  onChangeText={setReceitaDesc}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Valor em R$"
                  keyboardType="decimal-pad"
                  value={receitaValor}
                  onChangeText={setReceitaValor}
                />
                <TouchableOpacity style={styles.btnAprovar} onPress={registrarOutraReceitaMobile}>
                  <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.btnPrimarioText}>Registrar Entrada no Caixa</Text>
                </TouchableOpacity>
              </View>
            )}

            {tipoLancamento === 'despesa' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Lançar Nova Despesa</Text>
              <View style={styles.catRow}>
                {CATEGORIAS_DESPESA.map((cat) => (
                  <TouchableOpacity
                    key={cat.valor}
                    onPress={() => setDespCategoria(cat.valor)}
                    style={[styles.catChip, despCategoria === cat.valor && styles.catChipAtivo]}
                  >
                    <Text
                      style={[
                        styles.catChipText,
                        despCategoria === cat.valor && styles.catChipTextAtivo,
                      ]}
                    >
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={styles.input}
                placeholder="Descrição (ex.: Tecidos para figurino)"
                value={despDescricao}
                onChangeText={setDespDescricao}
              />
              <TextInput
                style={styles.input}
                placeholder="Valor em R$ (ex.: 350.00)"
                keyboardType="decimal-pad"
                value={despValor}
                onChangeText={setDespValor}
              />
              <TouchableOpacity style={styles.btnPrimario} onPress={registrarDespesaRapida}>
                <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                <Text style={styles.btnPrimarioText}>Registrar Saída no Caixa</Text>
              </TouchableOpacity>
            </View>
            )}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Despesas do Período ({formatarMoedaBRL(totalSaidas)})</Text>
              {despesas.map((d, idx) => (
                <View
                  key={d.id}
                  style={[styles.despLinha, idx === 0 && { borderTopWidth: 0, paddingTop: 4 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.despDesc}>{d.descricao}</Text>
                    <Text style={styles.itemMeta}>
                      {rotuloCategoriaDespesa(d.categoria)} • {formatarDataBR(d.data)}
                    </Text>
                  </View>
                  <Text style={styles.despValor}>- {formatarMoedaBRL(d.valor)}</Text>
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>

      {/* Modal de Motivo de Rejeicao */}
      <Modal
        visible={Boolean(itemRejeitando)}
        transparent
        animationType="fade"
        onRequestClose={() => setItemRejeitando(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>Rejeitar Comprovante</Text>
            <Text style={styles.subtitle}>
              Informe o motivo para notificar o responsável de {itemRejeitando?.alunoNome}:
            </Text>
            <TextInput
              style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
              multiline
              placeholder="Ex.: Imagem ilegível ou valor divergente"
              value={motivoRejeicao}
              onChangeText={setMotivoRejeicao}
            />
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.btnSecundario}
                onPress={() => {
                  setItemRejeitando(null);
                  setMotivoRejeicao('');
                }}
              >
                <Text style={styles.btnSecundarioText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnPrimario} onPress={confirmarRejeicao}>
                <Text style={styles.btnPrimarioText}>Confirmar Rejeição</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal de Estorno de Baixa (Desfazer Pagamento Aprovado) */}
      <Modal
        visible={Boolean(itemEstornando)}
        transparent
        animationType="fade"
        onRequestClose={() => setItemEstornando(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>Estornar Pagamento Aprovado</Text>
            <Text style={styles.subtitle}>
              Informe a justificativa para desfazer a baixa de {itemEstornando?.alunoNome} (
              {itemEstornando ? formatarMoedaBRL(itemEstornando.valor) : ''}):
            </Text>
            <TextInput
              style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
              multiline
              placeholder="Ex.: Aprovado por engano / comprovante duplicado"
              value={motivoEstorno}
              onChangeText={setMotivoEstorno}
            />
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.btnSecundario}
                onPress={() => {
                  setItemEstornando(null);
                  setMotivoEstorno('');
                }}
              >
                <Text style={styles.btnSecundarioText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnPrimario} onPress={confirmarEstornoBaixa}>
                <Text style={styles.btnPrimarioText}>Confirmar Estorno</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function SubTabBtn({
  label,
  ativo,
  destaque,
  onPress,
}: {
  label: string;
  ativo: boolean;
  destaque?: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[
        styles.subTabBtn,
        ativo && styles.subTabBtnAtivo,
        !ativo && destaque && styles.subTabBtnDestaque,
      ]}
    >
      <Text
        style={[
          styles.subTabText,
          ativo && styles.subTabTextAtivo,
          !ativo && destaque && styles.subTabTextDestaque,
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function SegmentoLinha({
  icon,
  label,
  valor,
  last,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  valor: number;
  last?: boolean;
}) {
  return (
    <View style={[styles.segLinha, last && { borderBottomWidth: 0, paddingBottom: 0 }]}>
      <View style={styles.segLinhaLeft}>
        <View style={styles.segIconBox}>
          <Ionicons name={icon} size={16} color={COLORS.primary} />
        </View>
        <Text style={styles.segLabel}>{label}</Text>
      </View>
      <Text style={styles.segVal}>{formatarMoedaBRL(valor)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  subTabsBar: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 10,
  },
  subTabsContent: { paddingHorizontal: 16, gap: 8 },
  subTabBtn: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  subTabBtnAtivo: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  subTabBtnDestaque: { backgroundColor: COLORS.accentWarmBg, borderColor: COLORS.accentWarmBorder },
  subTabText: { fontSize: 12.5, fontWeight: '600', color: COLORS.textSecondary },
  subTabTextAtivo: { color: '#FFFFFF', fontWeight: '700' },
  subTabTextDestaque: { color: COLORS.accentWarmText, fontWeight: '700' },
  content: { padding: 18, paddingBottom: 28, gap: 14 },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: 12,
    padding: 12,
  },
  feedbackText: { flex: 1, fontSize: 12.5, color: COLORS.successText, fontWeight: '600' },
  periodRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  periodActions: { flexDirection: 'row', gap: 8 },
  monthChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  monthChipText: { fontSize: 12.5, fontWeight: '700', color: COLORS.primary },
  exportChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  exportChipText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
    ...CARD_SHADOW,
  },
  saldoCard: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primaryDark,
  },
  saldoOverline: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, color: '#FECDD3' },
  saldoValor: { fontSize: 30, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.6 },
  saldoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.18)',
  },
  saldoMini: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  saldoMiniLabel: { fontSize: 11.5, color: '#FFE4E6' },
  saldoMiniVal: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.accentWarmBg,
    borderColor: COLORS.accentWarmBorder,
  },
  alertLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  iconWarm: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertTitle: { fontSize: 14, fontWeight: '700', color: COLORS.accentWarmText },
  alertSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  cardOverline: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, color: COLORS.textMuted },
  segLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  segLinhaLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  segIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segLabel: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '500' },
  segVal: { fontSize: 14.5, fontWeight: '700', color: COLORS.textPrimary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  previsaoVal: { fontSize: 22, fontWeight: '800', color: COLORS.accentWarmText, marginTop: 3 },
  previsaoSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  pillCategory: {
    alignSelf: 'flex-start',
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 4,
  },
  itemNome: { fontSize: 15.5, fontWeight: '700', color: COLORS.textPrimary },
  itemDesc: { fontSize: 13.5, color: COLORS.textSecondary, marginTop: 2 },
  itemMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 3 },
  itemValor: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
  comprovantePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.background,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  comprovantePreviewText: { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary },
  actionsRow: { flexDirection: 'row', gap: 10 },
  btnPrimario: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  btnPrimarioText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  btnAprovar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0F766E',
    borderRadius: 12,
    paddingVertical: 12,
  },
  btnRejeitar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: 12,
    paddingVertical: 12,
  },
  btnRejeitarText: { color: COLORS.dangerText, fontSize: 13.5, fontWeight: '700' },
  btnWhats: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#15803D',
    borderRadius: 12,
    paddingVertical: 12,
  },
  btnSecundario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  btnSecundarioText: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
  segmentControl: {
    flexDirection: 'row',
    backgroundColor: '#ECEEF2',
    borderRadius: 12,
    padding: 4,
  },
  segBtn: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 9 },
  segBtnAtivo: { backgroundColor: COLORS.surface, ...CARD_SHADOW },
  segText: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  segTextAtivo: { color: COLORS.primary, fontWeight: '700' },
  inadCard: { borderLeftWidth: 4, borderLeftColor: COLORS.dangerText },
  catRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  catChipAtivo: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
  catChipText: { fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' },
  catChipTextAtivo: { color: COLORS.primary, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  despLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  despDesc: { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  despValor: { fontSize: 14, fontWeight: '700', color: COLORS.dangerText },
  vazio: { fontSize: 13.5, color: COLORS.textMuted, textAlign: 'center', paddingVertical: 8 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: COLORS.surface, borderRadius: 20, padding: 20, gap: 12 },
});
