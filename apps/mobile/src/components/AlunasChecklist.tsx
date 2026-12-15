import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useApp } from '@/contexts/AppContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { COLORS } from '@/theme/colors';

export interface AlunaOpcao {
  id: string;
  nome: string;
}

/** Alunas ativas para selecao: banco quando configurado; dados de pre-visualizacao caso contrario. */
export function useAlunasParaSelecao(): AlunaOpcao[] {
  const { turmasAdmin, alunasSemTurma } = useApp();
  const [doBanco, setDoBanco] = useState<AlunaOpcao[]>([]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase
      .from('alunos')
      .select('id, nome_completo')
      .eq('status', 'ativo')
      .order('nome_completo')
      .then(({ data }) =>
        setDoBanco((data ?? []).map((a) => ({ id: a.id, nome: a.nome_completo })))
      );
  }, []);

  if (isSupabaseConfigured) return doBanco;

  const mapa = new Map<string, AlunaOpcao>();
  for (const t of turmasAdmin) for (const a of t.alunas) mapa.set(a.id, { id: a.id, nome: a.nome });
  for (const a of alunasSemTurma) mapa.set(a.id, { id: a.id, nome: a.nome });
  return Array.from(mapa.values()).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
}

/** Multi-selecao de alunas em chips (um responsavel pode ter varias alunas num unico convite). */
export function AlunasChecklist({
  alunas,
  selecionadas,
  onChange,
}: {
  alunas: AlunaOpcao[];
  selecionadas: string[];
  onChange: (ids: string[]) => void;
}) {
  if (alunas.length === 0) {
    return <Text style={styles.vazio}>Nenhuma aluna ativa cadastrada.</Text>;
  }
  return (
    <View style={styles.row}>
      {alunas.map((a) => {
        const ativo = selecionadas.includes(a.id);
        return (
          <TouchableOpacity
            key={a.id}
            onPress={() =>
              onChange(ativo ? selecionadas.filter((id) => id !== a.id) : [...selecionadas, a.id])
            }
            style={[styles.chip, ativo && styles.chipAtivo]}
          >
            <Text style={[styles.chipText, ativo && styles.chipTextAtivo]}>
              {ativo ? '✓ ' : ''}
              {a.nome}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  vazio: { fontSize: 12.5, color: COLORS.textMuted },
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
});
