import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { gerarPixBrCode } from '@ballet/shared';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { useApp } from '@/contexts/AppContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

export default function AdminMaisScreen() {
  const { configEscola, recarregarContexto, sair } = useApp();
  const [chavePix, setChavePix] = useState(configEscola?.pix_chave ?? '');
  const [recebedor, setRecebedor] = useState(
    configEscola?.pix_nome_recebedor ?? 'ESCOLA DE BALLET'
  );
  const [cidade, setCidade] = useState(configEscola?.pix_cidade_recebedor ?? 'SAO PAULO');
  const [templateWhats, setTemplateWhats] = useState(
    configEscola?.whatsapp_template_cobranca ?? ''
  );
  const [pixTeste, setPixTeste] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!configEscola) return;
    setChavePix(configEscola.pix_chave ?? '');
    setRecebedor(configEscola.pix_nome_recebedor ?? 'ESCOLA DE BALLET');
    setCidade(configEscola.pix_cidade_recebedor ?? 'SAO PAULO');
    setTemplateWhats(configEscola.whatsapp_template_cobranca ?? '');
  }, [configEscola]);

  function testarPix() {
    try {
      const codigo = gerarPixBrCode({
        chavePix,
        nomeRecebedor: recebedor,
        cidadeRecebedor: cidade,
        valor: 180,
        txid: 'TESTE2026',
      });
      setPixTeste(codigo);
    } catch (err) {
      setPixTeste(err instanceof Error ? err.message : 'Erro ao testar Pix.');
    }
  }

  async function salvarConfiguracoes() {
    if (!isSupabaseConfigured) {
      setFeedback('Configurações atualizadas na pré-visualização local.');
      return;
    }

    setSalvando(true);
    setFeedback(null);

    const payload = {
      nome_escola: configEscola?.nome_escola ?? 'Escola de Ballet',
      pix_chave: chavePix.trim(),
      pix_nome_recebedor: recebedor.trim().slice(0, 25),
      pix_cidade_recebedor: cidade.trim().slice(0, 15),
      whatsapp_template_cobranca: templateWhats,
      atualizado_em: new Date().toISOString(),
    };

    const { error } = configEscola?.id
      ? await supabase.from('configuracoes_escola').update(payload).eq('id', configEscola.id)
      : await supabase.from('configuracoes_escola').insert(payload);

    setSalvando(false);

    if (error) {
      setFeedback(`Erro ao salvar configurações: ${error.message}`);
    } else {
      await recarregarContexto();
      setFeedback('Configurações salvas com sucesso!');
    }
  }

  return (
    <View style={styles.screen}>
      <PreviewRoleSwitch />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Configurações da Escola</Text>

        {feedback && (
          <View style={styles.feedbackBox}>
            <Ionicons name="checkmark-circle" size={16} color={COLORS.successText} />
            <Text style={styles.feedbackText}>{feedback}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Pix Copia e Cola (Valor Fixo • Custo Zero)</Text>
          <Text style={styles.label}>Chave Pix oficial</Text>
          <TextInput style={styles.input} value={chavePix} onChangeText={setChavePix} />

          <Text style={styles.label}>Nome do Recebedor (máx. 25 caracteres)</Text>
          <TextInput
            style={styles.input}
            maxLength={25}
            value={recebedor}
            onChangeText={setRecebedor}
          />

          <Text style={styles.label}>Cidade (máx. 15 caracteres)</Text>
          <TextInput style={styles.input} maxLength={15} value={cidade} onChangeText={setCidade} />

          <TouchableOpacity style={styles.btnSecundario} onPress={testarPix}>
            <Ionicons name="qr-code-outline" size={16} color={COLORS.primary} />
            <Text style={styles.btnSecundarioText}>Testar geração Pix (R$ 180,00)</Text>
          </TouchableOpacity>

          {pixTeste && (
            <View style={styles.codeBox}>
              <Text style={styles.codeText} selectable>
                {pixTeste}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Template Cobrança WhatsApp</Text>
          <TextInput
            style={[styles.input, { minHeight: 88, textAlignVertical: 'top' }]}
            multiline
            value={templateWhats}
            onChangeText={setTemplateWhats}
          />
          <Text style={styles.hint}>
            Variáveis: {'{nome_responsavel}'}, {'{nome_aluno}'}, {'{descricao}'}, {'{valor}'},{' '}
            {'{vencimento}'}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.btnPrimario}
          onPress={salvarConfiguracoes}
          disabled={salvando}
        >
          <Ionicons name="save-outline" size={17} color="#FFFFFF" />
          <Text style={styles.btnPrimarioText}>
            {salvando ? 'Salvando...' : 'Salvar Configurações'}
          </Text>
        </TouchableOpacity>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Perfil Professor (Preparado para o Futuro)</Text>
          <RoadmapItem
            icon="school-outline"
            label="Banco e permissões RLS prontos — interface será liberada quando houver professores cadastrados"
          />
        </View>

        <TouchableOpacity style={styles.btnSair} onPress={sair}>
          <Text style={styles.btnSairText}>Sair da Conta</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

function RoadmapItem({
  icon,
  label,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
}) {
  return (
    <View style={styles.roadRow}>
      <Ionicons name={icon} size={17} color={COLORS.textMuted} />
      <Text style={styles.roadText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 18, paddingBottom: 28, gap: 14 },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  feedbackText: { flex: 1, fontSize: 12.5, color: COLORS.successText, fontWeight: '600' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
    ...CARD_SHADOW,
  },
  cardTitle: { fontSize: 15.5, fontWeight: '700', color: COLORS.primaryDark },
  label: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  btnPrimario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
  },
  btnPrimarioText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  btnSecundario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 12,
    paddingVertical: 12,
  },
  btnSecundarioText: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
  codeBox: {
    backgroundColor: COLORS.background,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  codeText: { fontSize: 11.5, color: COLORS.textPrimary },
  hint: { fontSize: 11.5, color: COLORS.textMuted },
  roadRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  roadText: { fontSize: 13.5, color: COLORS.textSecondary },
  btnSair: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnSairText: { color: COLORS.textSecondary, fontWeight: '600', fontSize: 14 },
});
