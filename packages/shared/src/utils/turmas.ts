export interface HorarioTurma {
  dia_semana: number;
  hora_inicio: string;
  hora_fim: string;
}

export const DIAS_SEMANA_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function formatarHora(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Interpreta o horario digitado pela administradora (ex.: "Seg e Qua • 16:00 às 16:45") e
 * devolve uma linha de grade_horaria por dia citado. Sem horario final, assume 1 hora.
 * Retorna null se nao houver ao menos um dia da semana e um horario HH:MM validos.
 */
export function parseHorarioTurma(texto: string): HorarioTurma[] | null {
  const normalizado = semAcento(texto);

  const dias: number[] = [];
  for (const m of normalizado.matchAll(/\b(dom|seg|ter|qua|qui|sex|sab)[a-z]*/g)) {
    const idx = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'].indexOf(m[1]);
    if (!dias.includes(idx)) dias.push(idx);
  }

  const horas = [...normalizado.matchAll(/\b([01]?\d|2[0-3])[:h]([0-5]\d)\b/g)].map(
    (m) => Number(m[1]) * 60 + Number(m[2])
  );

  if (dias.length === 0 || horas.length === 0) return null;

  const inicio = horas[0];
  let fim = horas[1] ?? inicio + 60;
  if (fim <= inicio) fim = inicio + 60;
  if (fim >= 24 * 60) return null;

  return dias
    .sort((a, b) => a - b)
    .map((dia) => ({
      dia_semana: dia,
      hora_inicio: formatarHora(inicio),
      hora_fim: formatarHora(fim),
    }));
}

/** Texto de exibicao a partir da grade (ex.: "Seg 16:00 • Qua 16:00"). */
export function descreverGradeHoraria(
  grades: Array<{ dia_semana: number; hora_inicio: string }>
): string {
  if (grades.length === 0) return 'Horário a definir';
  return grades
    .map((g) => `${DIAS_SEMANA_CURTOS[g.dia_semana] ?? '?'} ${g.hora_inicio.slice(0, 5)}`)
    .join(' • ');
}
