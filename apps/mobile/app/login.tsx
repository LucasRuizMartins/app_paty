import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { normalizarUsername } from '@ballet/shared';
import { supabase } from '@/lib/supabase';

const WEB_APP_URL = (process.env.EXPO_PUBLIC_WEB_APP_URL ?? '').trim().replace(/\/+$/, '');

export default function LoginScreen() {
  const [identificador, setIdentificador] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function entrar() {
    const idLimpo = identificador.trim();
    if (!idLimpo || !password) {
      Alert.alert('Atenção', 'Preencha seu nome de usuário (ou e-mail) e senha.');
      return;
    }
    setLoading(true);
    try {
      if (idLimpo.includes('@')) {
        const { error } = await supabase.auth.signInWithPassword({
          email: idLimpo,
          password,
        });
        if (error) {
          Alert.alert('Erro ao entrar', error.message);
        }
        return;
      }

      if (!WEB_APP_URL) {
        Alert.alert(
          'Configuração pendente',
          'Defina EXPO_PUBLIC_WEB_APP_URL para habilitar login por nome de usuário.'
        );
        return;
      }

      const resp = await fetch(`${WEB_APP_URL}/api/auth/login-username`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identificador: normalizarUsername(idLimpo),
          senha: password,
        }),
      });
      const json = await resp.json();

      if (!resp.ok || !json.access_token || !json.refresh_token) {
        Alert.alert('Erro ao entrar', json.erro ?? 'Usuário ou senha inválidos.');
        return;
      }

      const { error: sessionErr } = await supabase.auth.setSession({
        access_token: json.access_token,
        refresh_token: json.refresh_token,
      });
      if (sessionErr) {
        Alert.alert('Erro de sessão', sessionErr.message);
      }
    } catch {
      Alert.alert('Erro de conexão', 'Não foi possível conectar ao servidor de autenticação.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <View style={styles.card}>
        <Text style={styles.titulo}>Escola de Ballet</Text>
        <Text style={styles.subtitulo}>Acesse com seu nome de usuário único ou e-mail</Text>

        <Text style={styles.label}>Usuário ou E-mail</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="none"
          autoCorrect={false}
          value={identificador}
          onChangeText={setIdentificador}
          placeholder="ex.: ana.paula ou seu@email.com"
        />

        <Text style={styles.label}>Senha</Text>
        <TextInput
          style={styles.input}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          placeholder="Sua senha"
        />

        <TouchableOpacity style={styles.botao} onPress={entrar} disabled={loading}>
          <Text style={styles.botaoTexto}>{loading ? 'Entrando...' : 'Entrar'}</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF1F2',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 24,
    borderWidth: 1,
    borderColor: '#FFE4E6',
  },
  titulo: {
    fontSize: 24,
    fontWeight: '700',
    color: '#881337',
  },
  subtitulo: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 20,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
    fontSize: 15,
  },
  botao: {
    backgroundColor: '#9F1239',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  botaoTexto: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
