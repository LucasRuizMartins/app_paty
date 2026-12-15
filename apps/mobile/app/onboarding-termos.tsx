import React, { useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { TermoVersao } from '@ballet/shared';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/lib/supabase';

export default function OnboardingTermosScreen() {
  const { usuario, alunos, recarregarContexto } = useApp();
  const [regulamento, setRegulamento] = useState<TermoVersao | null>(null);
  const [usoImagem, setUsoImagem] = useState<TermoVersao | null>(null);
  const [aceitouRegulamento, setAceitouRegulamento] = useState(false);
  // Decisao independente de uso de imagem por filho (LGPD)
  const [autorizacoesPorAluno, setAutorizacoesPorAluno] = useState<Record<string, boolean>>({});
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    async function carregarTermos() {
      const { data } = await supabase.from('termos_versoes').select('*').eq('ativo', true);
      const lista = (data as TermoVersao[] | null) ?? [];
      setRegulamento(lista.find((t) => t.tipo === 'regulamento_interno') ?? null);
      setUsoImagem(lista.find((t) => t.tipo === 'uso_imagem') ?? null);
    }
    carregarTermos();

    const inicial: Record<string, boolean> = {};
    for (const aluno of alunos) {
      inicial[aluno.id] = aluno.autorizacao_imagem_ativa;
    }
    setAutorizacoesPorAluno(inicial);
  }, [alunos]);

  async function confirmarAceite() {
    if (!aceitouRegulamento) {
      Alert.alert(
        'Aceite obrigatório',
        'É necessário ler e aceitar o Regulamento Interno da Escola para continuar.'
      );
      return;
    }
    if (!usuario || !regulamento || !usoImagem) return;

    setSalvando(true);
    const dispositivo = `${Platform.OS} ${Platform.Version}`;
    const registros = alunos.flatMap((aluno) => [
      {
        termo_versao_id: regulamento.id,
        usuario_id: usuario.id,
        aluno_id: aluno.id,
        aceito: true,
        user_agent_dispositivo: dispositivo,
      },
      {
        termo_versao_id: usoImagem.id,
        usuario_id: usuario.id,
        aluno_id: aluno.id,
        aceito: Boolean(autorizacoesPorAluno[aluno.id]),
        user_agent_dispositivo: dispositivo,
      },
    ]);

    const { error } = await supabase.from('termos_aceite').insert(registros);
    setSalvando(false);

    if (error) {
      Alert.alert('Erro ao salvar', error.message);
      return;
    }
    await recarregarContexto();
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.titulo}>Termos Legais e LGPD</Text>
      <Text style={styles.subtitulo}>
        Antes de acessar o aplicativo, confirme a leitura dos termos vigentes da escola.
      </Text>

      <View style={styles.card}>
        <Text style={styles.cardTitulo}>
          1. Regulamento Interno {regulamento ? `(v${regulamento.versao})` : ''}
        </Text>
        <Text style={styles.textoTermo}>{regulamento?.conteudo_texto ?? 'Carregando...'}</Text>
        <View style={styles.switchLinha}>
          <Text style={styles.switchLabel}>Li e aceito o Regulamento Interno (obrigatório)</Text>
          <Switch value={aceitouRegulamento} onValueChange={setAceitouRegulamento} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitulo}>
          2. Autorização de Uso de Imagem {usoImagem ? `(v${usoImagem.versao})` : ''}
        </Text>
        <Text style={styles.textoTermo}>{usoImagem?.conteudo_texto ?? 'Carregando...'}</Text>

        {alunos.map((aluno) => (
          <View key={aluno.id} style={styles.switchLinha}>
            <Text style={styles.switchLabel}>Autorizo uso de imagem de {aluno.nome_completo}</Text>
            <Switch
              value={Boolean(autorizacoesPorAluno[aluno.id])}
              onValueChange={(val) =>
                setAutorizacoesPorAluno((prev) => ({ ...prev, [aluno.id]: val }))
              }
            />
          </View>
        ))}
      </View>

      <TouchableOpacity style={styles.botao} onPress={confirmarAceite} disabled={salvando}>
        <Text style={styles.botaoTexto}>
          {salvando ? 'Registrando aceite...' : 'Confirmar e Acessar o App'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 20, paddingTop: 56, paddingBottom: 40 },
  titulo: { fontSize: 22, fontWeight: '700', color: '#881337' },
  subtitulo: { fontSize: 13, color: '#64748B', marginTop: 4, marginBottom: 16 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  cardTitulo: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 8 },
  textoTermo: { fontSize: 13, color: '#334155', lineHeight: 20, marginBottom: 12 },
  switchLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  switchLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: '#1E293B' },
  botao: {
    backgroundColor: '#9F1239',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  botaoTexto: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
