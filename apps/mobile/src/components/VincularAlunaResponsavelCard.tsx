import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AlunasChecklist, type AlunaOpcao } from '@/components/AlunasChecklist';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

interface ResponsavelOpcao {
  id: string;
  nome: string;
  username: string | null;
}

const PREVIEW_RESPONSAVEIS: ResponsavelOpcao[] = [
  { id: 'preview-user', nome: 'Responsável (pré-visualização)', username: 'responsavel.demo' },
];

/**
 * Concede a um responsavel JA CADASTRADO acesso a mais alunas, sem gerar novo convite
 * (insere em alunos_acessos; o titular e os demais acessos nao sao alterados).
 */
export function VincularAlunaResponsavelCard({
  alunas,
  onFeedback,
}: {
  alunas: AlunaOpcao[];
  onFeedback: (mensagem: string) => void;
}) {
  const [responsaveis, setResponsaveis] = useState<ResponsavelOpcao[]>(
    isSupabaseConfigured ? [] : PREVIEW_RESPONSAVEIS
  );
  const [busca, setBusca] = useState('');
  const [responsavelId, setResponsavelId] = useState<string | null>(null);
  const [alunasSelecionadas, setAlunasSelecionadas] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase
      .from('usuarios')
      .select('id, nome_completo, username')
      .in('perfil', ['aluno_responsavel', 'aluna'])
      .eq('ativo', true)
      .order('nome_completo')
      .then(({ data }) =>
        setResponsaveis(
          (data ?? []).map((u) => ({ id: u.id, nome: u.nome_completo, username: u.username }))
        )
      );
  }, []);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const lista = termo
      ? responsaveis.filter(
          (r) => r.nome.toLowerCase().includes(termo) || (r.username ?? '').includes(termo)
        )
      : responsaveis;
    return lista.slice(0, 8);
  }, [busca, responsaveis]);

  async function vincular() {
    if (!responsavelId || alunasSelecionadas.length === 0) {
      onFeedback('Escolha o responsável e ao menos uma aluna.');
      return;
    }
    const responsavel = responsaveis.find((r) => r.id === responsavelId);

    if (!isSupabaseConfigured) {
      onFeedback(
        `Pré-visualização: ${alunasSelecionadas.length} aluna(s) seriam vinculadas a ${responsavel?.nome}.`
      );
      setAlunasSelecionadas([]);
      return;
    }

    setSalvando(true);
    const { error } = await supabase.from('alunos_acessos').upsert(
      alunasSelecionadas.map((alunoId) => ({ aluno_id: alunoId, usuario_id: responsavelId })),
      { onConflict: 'aluno_id,usuario_id', ignoreDuplicates: true }
    );
    setSalvando(false);

    if (error) {
      onFeedback(`Não foi possível vincular: ${error.message}`);
      return;
    }
    onFeedback(
      `${alunasSelecionadas.length} aluna(s) vinculada(s) a ${responsavel?.nome}. O acesso aparece no próximo login/atualização do app.`
    );
    setAlunasSelecionadas([]);
  }

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Vincular aluna a responsável já cadastrado</Text>
      <Text style={styles.hint}>
        Use quando o responsável já tem conta e passou a ter mais uma aluna (sem novo link).
      </Text>

      <Text style={styles.label}>Responsável</Text>
      <TextInput
        style={styles.input}
        placeholder="Buscar por nome ou usuário"
        value={busca}
        onChangeText={setBusca}
        autoCapitalize="none"
      />
      <View style={styles.row}>
        {filtrados.map((r) => {
          const ativo = responsavelId === r.id;
          return (
            <TouchableOpacity
              key={r.id}
              onPress={() => setResponsavelId(r.id)}
              style={[styles.chip, ativo && styles.chipAtivo]}
            >
              <Text style={[styles.chipText, ativo && styles.chipTextAtivo]}>
                {r.nome}
                {r.username ? ` (@${r.username})` : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.label}>Alunas ({alunasSelecionadas.length})</Text>
      <AlunasChecklist
        alunas={alunas}
        selecionadas={alunasSelecionadas}
        onChange={setAlunasSelecionadas}
      />

      <TouchableOpacity style={styles.btn} onPress={vincular} disabled={salvando}>
        <Ionicons name="people-outline" size={18} color="#FFFFFF" />
        <Text style={styles.btnText}>{salvando ? 'Vinculando...' : 'Vincular alunas'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
    ...CARD_SHADOW,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: COLORS.primaryDark },
  hint: { fontSize: 12.5, color: COLORS.textSecondary },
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
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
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
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 4,
  },
  btnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
});
