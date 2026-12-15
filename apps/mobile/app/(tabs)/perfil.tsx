import React, { useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { formatarDataBR, parseMedidaNumerica } from '@ballet/shared';
import { SeletorAlunoHeader } from '@/components/SeletorAlunoHeader';
import { useApp } from '@/contexts/AppContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

export default function PerfilScreen() {
  const { usuario, alunoSelecionado, recarregarContexto, sair } = useApp();
  const [altura, setAltura] = useState('');
  const [busto, setBusto] = useState('');
  const [cintura, setCintura] = useState('');
  const [quadril, setQuadril] = useState('');
  const [collant, setCollant] = useState('');
  const [sapatilha, setSapatilha] = useState('');
  const [autorizacaoImagem, setAutorizacaoImagem] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [salvandoLgpd, setSalvandoLgpd] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setFeedback(null);
    if (!alunoSelecionado) return;
    setAltura(alunoSelecionado.medida_altura_cm?.toString() ?? '');
    setBusto(alunoSelecionado.medida_busto_cm?.toString() ?? '');
    setCintura(alunoSelecionado.medida_cintura_cm?.toString() ?? '');
    setQuadril(alunoSelecionado.medida_quadril_cm?.toString() ?? '');
    setCollant(alunoSelecionado.tamanho_collant ?? '');
    setSapatilha(alunoSelecionado.numeracao_sapatilha ?? '');
    setAutorizacaoImagem(alunoSelecionado.autorizacao_imagem_ativa);
  }, [alunoSelecionado]);

  async function salvarMedidas() {
    if (!alunoSelecionado) return;

    const pAltura = parseMedidaNumerica(altura);
    const pBusto = parseMedidaNumerica(busto);
    const pCintura = parseMedidaNumerica(cintura);
    const pQuadril = parseMedidaNumerica(quadril);

    if (!pAltura.valido || !pBusto.valido || !pCintura.valido || !pQuadril.valido) {
      const msg = 'Informe apenas números positivos válidos (até 300 cm) para as medidas.';
      setFeedback(msg);
      Alert.alert('Medida inválida', msg);
      return;
    }

    if (!isSupabaseConfigured) {
      setFeedback(`Medidas de ${alunoSelecionado.nome_completo} salvas na pré-visualização!`);
      return;
    }
    setSalvando(true);
    const { error } = await supabase
      .from('alunos')
      .update({
        medida_altura_cm: pAltura.numero,
        medida_busto_cm: pBusto.numero,
        medida_cintura_cm: pCintura.numero,
        medida_quadril_cm: pQuadril.numero,
        tamanho_collant: collant.trim() || null,
        numeracao_sapatilha: sapatilha.trim() || null,
      })
      .eq('id', alunoSelecionado.id);
    setSalvando(false);

    if (error) {
      Alert.alert('Erro', error.message);
    } else {
      await recarregarContexto();
      setFeedback(`Medidas de ${alunoSelecionado.nome_completo} atualizadas com sucesso.`);
      Alert.alert('Medidas salvas!', 'A ficha de medidas e uniformes foi atualizada.');
    }
  }

  async function alterarAutorizacaoImagem(novoValor: boolean) {
    if (!alunoSelecionado) return;
    setAutorizacaoImagem(novoValor);

    if (!isSupabaseConfigured || !usuario) {
      setFeedback(
        novoValor
          ? `Autorização de uso de imagem ativada para ${alunoSelecionado.nome_completo} (pré-visualização).`
          : `Autorização de uso de imagem revogada para ${alunoSelecionado.nome_completo} (pré-visualização).`
      );
      return;
    }

    setSalvandoLgpd(true);
    const { data: termoImagem, error: termoError } = await supabase
      .from('termos_versoes')
      .select('id')
      .eq('tipo', 'uso_imagem')
      .eq('ativo', true)
      .limit(1)
      .maybeSingle();

    if (termoError || !termoImagem) {
      setSalvandoLgpd(false);
      setAutorizacaoImagem(alunoSelecionado.autorizacao_imagem_ativa);
      Alert.alert('Erro', 'Termo de uso de imagem vigente não encontrado.');
      return;
    }

    const { error } = await supabase.from('termos_aceite').insert({
      termo_versao_id: termoImagem.id,
      usuario_id: usuario.id,
      aluno_id: alunoSelecionado.id,
      aceito: novoValor,
      user_agent_dispositivo: `${Platform.OS} ${Platform.Version}`,
    });
    setSalvandoLgpd(false);

    if (error) {
      setAutorizacaoImagem(alunoSelecionado.autorizacao_imagem_ativa);
      Alert.alert('Erro ao atualizar LGPD', error.message);
    } else {
      await recarregarContexto();
      setFeedback(
        novoValor
          ? `Autorização de uso de imagem registrada para ${alunoSelecionado.nome_completo}.`
          : `Autorização de uso de imagem revogada para ${alunoSelecionado.nome_completo}.`
      );
    }
  }

  return (
    <View style={styles.screen}>
      <SeletorAlunoHeader />
      <ScrollView contentContainerStyle={styles.content}>
        {alunoSelecionado && (
          <>
            <View style={styles.card}>
              <Text style={styles.titulo}>Medidas e Uniformes — {alunoSelecionado.nome_completo}</Text>
              <Text style={styles.sub}>
                Última atualização:{' '}
                {alunoSelecionado.medidas_atualizadas_em
                  ? formatarDataBR(alunoSelecionado.medidas_atualizadas_em)
                  : 'Ainda não informado'}
              </Text>

              <View style={styles.grid}>
                <Campo label="Altura (cm)" value={altura} onChangeText={setAltura} numeric />
                <Campo label="Busto (cm)" value={busto} onChangeText={setBusto} numeric />
                <Campo label="Cintura (cm)" value={cintura} onChangeText={setCintura} numeric />
                <Campo label="Quadril (cm)" value={quadril} onChangeText={setQuadril} numeric />
                <Campo label="Tamanho Collant" value={collant} onChangeText={setCollant} />
                <Campo label="Nº Sapatilha" value={sapatilha} onChangeText={setSapatilha} />
              </View>

              <TouchableOpacity style={styles.btnSalvar} onPress={salvarMedidas} disabled={salvando}>
                <Text style={styles.btnTexto}>
                  {salvando ? 'Salvando...' : 'Atualizar Medidas'}
                </Text>
              </TouchableOpacity>
              {feedback && <Text style={styles.feedback}>{feedback}</Text>}
            </View>

            <View style={styles.card}>
              <Text style={styles.titulo}>Documentos e Termos (LGPD)</Text>
              <Text style={styles.sub}>
                Gerencie a autorização de uso de imagem de {alunoSelecionado.nome_completo} a qualquer momento.
              </Text>
              <View style={styles.switchLinha}>
                <Text style={styles.switchLabel}>
                  Autorizo uso de imagem em álbuns e divulgação da escola
                </Text>
                <Switch
                  value={autorizacaoImagem}
                  onValueChange={alterarAutorizacaoImagem}
                  disabled={salvandoLgpd}
                />
              </View>
            </View>
          </>
        )}

        <TouchableOpacity style={styles.btnSair} onPress={sair}>
          <Text style={styles.btnSairTexto}>Sair da Conta</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

function Campo({
  label,
  value,
  onChangeText,
  numeric,
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  numeric?: boolean;
}) {
  return (
    <View style={styles.campo}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 18, paddingBottom: 28, gap: 16 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...CARD_SHADOW,
  },
  titulo: { fontSize: 16, fontWeight: '700', color: COLORS.primaryDark },
  sub: { fontSize: 12.5, color: COLORS.textMuted, marginTop: 3, marginBottom: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  campo: { width: '48%' },
  label: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary, marginBottom: 5 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  btnSalvar: {
    marginTop: 18,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnTexto: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  switchLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: COLORS.textPrimary },
  btnSair: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnSairTexto: { color: COLORS.textSecondary, fontWeight: '600', fontSize: 14 },
  feedback: { marginTop: 10, fontSize: 12.5, color: COLORS.successText, fontWeight: '600' },
});
