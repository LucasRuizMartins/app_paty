import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatarDataBR, type EventoCalendario, type GradeHoraria } from '@ballet/shared';
import { SeletorAlunoHeader } from '@/components/SeletorAlunoHeader';
import { useApp } from '@/contexts/AppContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { PREVIEW_EVENTOS, PREVIEW_GRADE } from '@/lib/previewData';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

interface GradeComTurma extends GradeHoraria {
  turmaNome: string;
}

export default function AgendaScreen() {
  const { alunoSelecionado } = useApp();
  const [grade, setGrade] = useState<GradeComTurma[]>([]);
  const [eventos, setEventos] = useState<EventoCalendario[]>([]);

  useEffect(() => {
    async function carregar() {
      if (!isSupabaseConfigured) {
        setEventos(PREVIEW_EVENTOS);
        setGrade(alunoSelecionado ? PREVIEW_GRADE[alunoSelecionado.id] ?? [] : []);
        return;
      }

      const eventosRes = await supabase
        .from('eventos_calendario')
        .select('*')
        .gte('data_fim', new Date().toISOString())
        .order('data_inicio', { ascending: true });
      setEventos((eventosRes.data as EventoCalendario[] | null) ?? []);

      if (!alunoSelecionado) {
        setGrade([]);
        return;
      }

      const { data: mats } = await supabase
        .from('matriculas_turma')
        .select('turma_id, turmas(nome)')
        .eq('aluno_id', alunoSelecionado.id)
        .eq('ativa', true);

      const turmaIds = (mats ?? []).map((m) => m.turma_id);
      if (turmaIds.length === 0) {
        setGrade([]);
        return;
      }

      const nomesTurma = new Map(
        (mats ?? []).map((m) => [
          m.turma_id,
          (m.turmas as unknown as { nome?: string } | null)?.nome ?? 'Turma',
        ])
      );

      const { data: gradeData } = await supabase
        .from('grade_horaria')
        .select('*')
        .in('turma_id', turmaIds)
        .order('dia_semana')
        .order('hora_inicio');

      setGrade(
        ((gradeData as GradeHoraria[] | null) ?? []).map((g) => ({
          ...g,
          turmaNome: nomesTurma.get(g.turma_id) ?? 'Turma',
        }))
      );
    }

    carregar();
  }, [alunoSelecionado]);

  return (
    <View style={styles.screen}>
      <SeletorAlunoHeader />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.secao}>Horários Regulares</Text>
        {grade.length === 0 ? (
          <Text style={styles.vazio}>Nenhum horário regular vinculado.</Text>
        ) : (
          grade.map((item) => (
            <View key={item.id} style={styles.card}>
              <Text style={styles.dia}>{DIAS[item.dia_semana]}</Text>
              <Text style={styles.titulo}>{item.turmaNome}</Text>
              <Text style={styles.detalhe}>
                {item.hora_inicio.slice(0, 5)} às {item.hora_fim.slice(0, 5)}
                {item.sala ? ` • ${item.sala}` : ''}
              </Text>
            </View>
          ))
        )}

        <Text style={[styles.secao, { marginTop: 12 }]}>Ensaios Extras e Eventos</Text>
        {eventos.length === 0 ? (
          <Text style={styles.vazio}>Nenhum ensaio extra ou recesso agendado.</Text>
        ) : (
          eventos.map((ev) => (
            <View
              key={ev.id}
              style={[styles.card, ev.altera_grade_normal && styles.cardDestaque]}
            >
              {ev.altera_grade_normal && (
                <Text style={styles.badgeAlteracao}>ALTERA GRADE NORMAL</Text>
              )}
              <Text style={styles.titulo}>{ev.titulo}</Text>
              <Text style={styles.detalhe}>Data: {formatarDataBR(ev.data_inicio)}</Text>
              {ev.descricao && <Text style={styles.detalhe}>{ev.descricao}</Text>}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 18, paddingBottom: 28, gap: 12 },
  secao: { fontSize: 16, fontWeight: '700', color: COLORS.primaryDark },
  vazio: { fontSize: 13, color: COLORS.textMuted },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...CARD_SHADOW,
  },
  cardDestaque: {
    backgroundColor: COLORS.accentWarmBg,
    borderColor: COLORS.accentWarmBorder,
  },
  badgeAlteracao: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.accentWarmText,
    marginBottom: 4,
  },
  dia: { fontSize: 12.5, fontWeight: '700', color: COLORS.primary },
  titulo: { fontSize: 15.5, fontWeight: '700', color: COLORS.textPrimary, marginTop: 3 },
  detalhe: { fontSize: 13.5, color: COLORS.textSecondary, marginTop: 3 },
});
