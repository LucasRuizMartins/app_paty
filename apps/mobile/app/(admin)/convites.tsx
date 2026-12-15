import React, { useState } from 'react';
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import {
  gerarLinkWhatsAppConvite,
  mascararTelefoneWhatsapp,
  montarUrlConvite,
  normalizarTelefoneBrasil,
  type PerfilUsuario,
} from '@ballet/shared';
import { AlunasChecklist, useAlunasParaSelecao } from '@/components/AlunasChecklist';
import { VincularAlunaResponsavelCard } from '@/components/VincularAlunaResponsavelCard';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { gerarId } from '@/lib/ids';
import { useApp } from '@/contexts/AppContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

interface ConviteGerado {
  id: string;
  linkConvite: string;
  linkWhatsApp: string;
  telefoneMascara: string;
}

export default function AdminConvitesScreen() {
  const { configEscola } = useApp();
  const [telefoneWhatsapp, setTelefoneWhatsapp] = useState('');
  const [nomeResponsavel, setNomeResponsavel] = useState('');
  const [perfilDestino, setPerfilDestino] = useState<PerfilUsuario>('aluno_responsavel');
  const alunasDisponiveis = useAlunasParaSelecao();
  const [alunasSelecionadas, setAlunasSelecionadas] = useState<string[]>([]);
  const [gerando, setGerando] = useState(false);
  const [conviteAtual, setConviteAtual] = useState<ConviteGerado | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function gerarConvite() {
    setFeedback(null);
    const telNorm = normalizarTelefoneBrasil(telefoneWhatsapp);
    if (!telNorm || telNorm.length < 12) {
      setFeedback('Informe um WhatsApp válido com DDD (ex.: (11) 98765-4321).');
      return;
    }

    const webBaseUrl = (process.env.EXPO_PUBLIC_WEB_APP_URL ?? '').trim().replace(/\/+$/, '');

    if (!isSupabaseConfigured || !webBaseUrl) {
      const tokenDemo = gerarId('preview');
      const linkConvite = montarUrlConvite(
        webBaseUrl || 'https://sua-escola.vercel.app',
        tokenDemo
      );
      const linkWhatsApp = gerarLinkWhatsAppConvite({
        telefoneWhatsapp: telNorm,
        nomeEscola: configEscola?.nome_escola ?? 'Escola de Ballet',
        nomeResponsavel: nomeResponsavel.trim() || undefined,
        linkConvite,
      });
      setConviteAtual({
        id: tokenDemo,
        linkConvite,
        linkWhatsApp,
        telefoneMascara: mascararTelefoneWhatsapp(telNorm),
      });
      setTelefoneWhatsapp('');
      setNomeResponsavel('');
      setAlunasSelecionadas([]);
      setFeedback(
        'Link de convite gerado em modo de pré-visualização. Configure EXPO_PUBLIC_WEB_APP_URL para gravar criptografado no banco.'
      );
      return;
    }

    setGerando(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        setFeedback('Sessão expirada. Faça login novamente.');
        return;
      }

      const resp = await fetch(`${webBaseUrl}/api/convites`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          telefoneWhatsapp,
          nomeResponsavel,
          perfilDestino,
          expiracaoHoras: 72,
          alunoIds: alunasSelecionadas,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setFeedback(json.erro ?? 'Não foi possível gerar o convite.');
        return;
      }

      setConviteAtual({
        id: json.id,
        linkConvite: json.linkConvite,
        linkWhatsApp: json.linkWhatsApp,
        telefoneMascara: json.telefoneMascara,
      });
      setTelefoneWhatsapp('');
      setNomeResponsavel('');
      setAlunasSelecionadas([]);
      setFeedback('Convite criptografado (AES-256-GCM) criado! Envie pelo WhatsApp.');
    } catch {
      setFeedback('Erro de conexão ao gerar convite no servidor.');
    } finally {
      setGerando(false);
    }
  }

  async function copiarLink() {
    if (!conviteAtual) return;
    await Clipboard.setStringAsync(conviteAtual.linkConvite);
    setFeedback('Link copiado para a área de transferência!');
  }

  async function abrirWhatsApp() {
    if (!conviteAtual) return;
    await Linking.openURL(conviteAtual.linkWhatsApp);
  }

  return (
    <View style={styles.screen}>
      <PreviewRoleSwitch />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Convidar via WhatsApp</Text>
        <Text style={styles.subtitle}>
          O número do WhatsApp fica vinculado e criptografado no banco. O responsável cria um nome
          de usuário único e senha ao abrir o link.
        </Text>

        {feedback && (
          <View style={styles.feedbackBox}>
            <Ionicons name="shield-checkmark" size={16} color={COLORS.successText} />
            <Text style={styles.feedbackText}>{feedback}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Novo Convite de Uso Único (72h)</Text>

          <Text style={styles.label}>WhatsApp do Responsável (com DDD) *</Text>
          <TextInput
            style={styles.input}
            placeholder="(11) 98765-4321"
            keyboardType="phone-pad"
            value={telefoneWhatsapp}
            onChangeText={setTelefoneWhatsapp}
          />

          <Text style={styles.label}>Nome do Responsável (opcional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Ex.: Ana Paula"
            value={nomeResponsavel}
            onChangeText={setNomeResponsavel}
          />

          <Text style={styles.label}>
            Alunas vinculadas ({alunasSelecionadas.length}) — responsável com várias alunas usa um
            único link: marque todas
          </Text>
          <AlunasChecklist
            alunas={alunasDisponiveis}
            selecionadas={alunasSelecionadas}
            onChange={setAlunasSelecionadas}
          />

          <Text style={styles.label}>Perfil de Acesso</Text>
          <View style={styles.perfilRow}>
            {(
              [
                { valor: 'aluno_responsavel', label: 'Responsável' },
                { valor: 'aluna', label: 'Aluna (sem financeiro; 18+ = completo)' },
              ] as const
            ).map((p) => {
              const ativo = perfilDestino === p.valor;
              return (
                <TouchableOpacity
                  key={p.valor}
                  onPress={() => setPerfilDestino(p.valor)}
                  style={[styles.chip, ativo && styles.chipAtivo]}
                >
                  <Text style={[styles.chipText, ativo && styles.chipTextAtivo]}>{p.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={styles.btnPrimario}
            onPress={gerarConvite}
            disabled={gerando}
          >
            <Ionicons name="link-outline" size={18} color="#FFFFFF" />
            <Text style={styles.btnPrimarioText}>
              {gerando ? 'Gerando link...' : 'Gerar Link de Cadastro'}
            </Text>
          </TouchableOpacity>
        </View>

        {conviteAtual && (
          <View style={[styles.card, styles.cardSucesso]}>
            <Text style={styles.sucessoTitle}>
              Convite Pronto ({conviteAtual.telefoneMascara})
            </Text>
            <Text style={styles.linkBox} selectable>
              {conviteAtual.linkConvite}
            </Text>

            <View style={styles.acoesRow}>
              <TouchableOpacity style={styles.btnWhats} onPress={abrirWhatsApp}>
                <Ionicons name="logo-whatsapp" size={17} color="#FFFFFF" />
                <Text style={styles.btnPrimarioText}>Enviar WhatsApp</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnSecundario} onPress={copiarLink}>
                <Ionicons name="copy-outline" size={16} color={COLORS.primary} />
                <Text style={styles.btnSecundarioText}>Copiar</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <VincularAlunaResponsavelCard alunas={alunasDisponiveis} onFeedback={setFeedback} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 18, paddingBottom: 28, gap: 14 },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: -8 },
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
  cardSucesso: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: COLORS.primaryDark },
  sucessoTitle: { fontSize: 15, fontWeight: '700', color: COLORS.successText },
  label: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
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
  perfilRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  chipAtivo: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12.5, fontWeight: '600', color: COLORS.textSecondary },
  chipTextAtivo: { color: '#FFFFFF', fontWeight: '700' },
  btnPrimario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 4,
  },
  btnPrimarioText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  linkBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  acoesRow: { flexDirection: 'row', gap: 10 },
  btnWhats: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#15803D',
    borderRadius: 12,
    paddingVertical: 12,
  },
  btnSecundario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  btnSecundarioText: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
});
