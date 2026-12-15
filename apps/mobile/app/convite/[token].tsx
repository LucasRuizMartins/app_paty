import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { validarSenhaForte, validarUsername } from '@ballet/shared';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

const WEB_APP_URL = (process.env.EXPO_PUBLIC_WEB_APP_URL ?? '').trim().replace(/\/+$/, '');

interface DadosConvite {
  telefoneMascara: string;
  nomeResponsavel: string;
  nomeEscola: string;
}

export default function AceitarConviteMobileScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const router = useRouter();

  const [carregando, setCarregando] = useState(true);
  const [convite, setConvite] = useState<DadosConvite | null>(null);
  const [erroConvite, setErroConvite] = useState<string | null>(null);

  const [nomeCompleto, setNomeCompleto] = useState('');
  const [username, setUsername] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [erroForm, setErroForm] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [concluidoUsername, setConcluidoUsername] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function validar() {
      if (!token) {
        setErroConvite('Link de convite inválido.');
        setCarregando(false);
        return;
      }
      if (!WEB_APP_URL) {
        setErroConvite(
          'Servidor de convites não configurado (EXPO_PUBLIC_WEB_APP_URL ausente).'
        );
        setCarregando(false);
        return;
      }

      try {
        const resp = await fetch(`${WEB_APP_URL}/api/convites/${encodeURIComponent(token)}`);
        const json = await resp.json();
        if (cancelled) return;
        if (!resp.ok) {
          setErroConvite(json.erro ?? 'Convite inválido ou expirado.');
        } else {
          setConvite(json as DadosConvite);
          if (json.nomeResponsavel) setNomeCompleto(json.nomeResponsavel);
        }
      } catch {
        if (!cancelled) setErroConvite('Erro de conexão ao validar o convite.');
      } finally {
        if (!cancelled) setCarregando(false);
      }
    }

    validar();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function concluir() {
    setErroForm(null);
    if (!token || !WEB_APP_URL) return;

    if (nomeCompleto.trim().length < 3) {
      setErroForm('Informe seu nome completo.');
      return;
    }
    const uCheck = validarUsername(username);
    if (!uCheck.valido) {
      setErroForm(uCheck.erro ?? 'Nome de usuário inválido.');
      return;
    }
    const sCheck = validarSenhaForte(senha);
    if (!sCheck.valida) {
      setErroForm(sCheck.erro ?? 'Senha inválida.');
      return;
    }
    if (senha !== confirmarSenha) {
      setErroForm('A confirmação de senha não confere.');
      return;
    }

    setEnviando(true);
    try {
      const resp = await fetch(`${WEB_APP_URL}/api/convites/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nomeCompleto: nomeCompleto.trim(),
          username: uCheck.normalizado,
          senha,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setErroForm(json.erro ?? 'Não foi possível concluir seu cadastro.');
        return;
      }
      setConcluidoUsername(json.username);
    } catch {
      setErroForm('Erro de conexão ao concluir cadastro.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.overline}>CONVITE OFICIAL</Text>
          <Text style={styles.titulo}>{convite?.nomeEscola ?? 'Escola de Ballet'}</Text>
          <Text style={styles.subtitulo}>
            Escolha seu nome de usuário único e senha para acessar o aplicativo.
          </Text>

          {carregando ? (
            <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 24 }} />
          ) : erroConvite ? (
            <View style={styles.erroBox}>
              <Text style={styles.erroTexto}>{erroConvite}</Text>
              <TouchableOpacity style={styles.btnSec} onPress={() => router.replace('/login')}>
                <Text style={styles.btnSecTexto}>Ir para o Login</Text>
              </TouchableOpacity>
            </View>
          ) : concluidoUsername ? (
            <View style={styles.okBox}>
              <Ionicons name="checkmark-circle" size={28} color={COLORS.successText} />
              <Text style={styles.okTitulo}>Cadastro concluído!</Text>
              <Text style={styles.okTexto}>
                Seu usuário único é @{concluidoUsername}. Faça login com esse usuário e a senha que
                você acabou de definir.
              </Text>
              <TouchableOpacity style={styles.btnPrimario} onPress={() => router.replace('/login')}>
                <Text style={styles.btnPrimarioTexto}>Entrar no Aplicativo</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={styles.whatsBox}>
                <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.successText} />
                <Text style={styles.whatsTexto}>
                  WhatsApp vinculado e criptografado: {convite?.telefoneMascara}
                </Text>
              </View>

              <Text style={styles.label}>Nome completo</Text>
              <TextInput
                style={styles.input}
                value={nomeCompleto}
                onChangeText={setNomeCompleto}
                placeholder="Seu nome completo"
              />

              <Text style={styles.label}>Nome de usuário único</Text>
              <TextInput
                style={styles.input}
                autoCapitalize="none"
                autoCorrect={false}
                value={username}
                onChangeText={(t) => setUsername(t.toLowerCase())}
                placeholder="ex.: ana.paula"
              />

              <Text style={styles.label}>Senha</Text>
              <TextInput
                style={styles.input}
                secureTextEntry
                value={senha}
                onChangeText={setSenha}
                placeholder="Mínimo 8 caracteres (letras e números)"
              />

              <Text style={styles.label}>Confirmar senha</Text>
              <TextInput
                style={styles.input}
                secureTextEntry
                value={confirmarSenha}
                onChangeText={setConfirmarSenha}
                placeholder="Repita sua senha"
              />

              {erroForm && <Text style={styles.erroForm}>{erroForm}</Text>}

              <TouchableOpacity
                style={styles.btnPrimario}
                onPress={concluir}
                disabled={enviando}
              >
                <Text style={styles.btnPrimarioTexto}>
                  {enviando ? 'Criando acesso...' : 'Concluir Cadastro'}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF1F2' },
  content: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    gap: 10,
    ...CARD_SHADOW,
  },
  overline: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, color: COLORS.primary },
  titulo: { fontSize: 22, fontWeight: '800', color: COLORS.textPrimary },
  subtitulo: { fontSize: 13, color: COLORS.textSecondary, marginBottom: 6 },
  whatsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: 10,
    padding: 10,
  },
  whatsTexto: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.successText },
  label: { fontSize: 12.5, fontWeight: '600', color: COLORS.textSecondary, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14.5,
    color: COLORS.textPrimary,
  },
  erroForm: { fontSize: 12.5, fontWeight: '600', color: COLORS.dangerText },
  erroBox: {
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },
  erroTexto: { fontSize: 13, color: COLORS.dangerText, fontWeight: '600' },
  okBox: {
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    gap: 10,
  },
  okTitulo: { fontSize: 16, fontWeight: '800', color: COLORS.successText },
  okTexto: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center' },
  btnPrimario: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
    width: '100%',
  },
  btnPrimarioTexto: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' },
  btnSec: {
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
  },
  btnSecTexto: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
});
