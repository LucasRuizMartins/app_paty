'use client';

import { useState } from 'react';
import type { TipoEventoCalendario } from '@ballet/shared';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

export default function AgendaAvisosPage() {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Novo Aviso
  const [avisoTitulo, setAvisoTitulo] = useState('');
  const [avisoConteudo, setAvisoConteudo] = useState('');

  // Novo Evento / Ensaio Extra
  const [evTipo, setEvTipo] = useState<TipoEventoCalendario>('ensaio_extra');
  const [evTitulo, setEvTitulo] = useState('');
  const [evInicio, setEvInicio] = useState('');
  const [evFim, setEvFim] = useState('');
  const [evAlteraGrade, setEvAlteraGrade] = useState(true);

  async function publicarAviso(e: React.FormEvent) {
    e.preventDefault();
    if (!isSupabaseConfigured) {
      setStatusMsg('Configure o Supabase em .env.local para publicar avisos.');
      return;
    }
    const supabase = getSupabaseClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;

    const { error } = await supabase.from('avisos').insert({
      titulo: avisoTitulo.trim(),
      conteudo: avisoConteudo.trim(),
      turma_id: null,
      criado_por: userData.user.id,
    });

    if (error) {
      setStatusMsg(`Erro ao publicar aviso: ${error.message}`);
    } else {
      setAvisoTitulo('');
      setAvisoConteudo('');
      setStatusMsg('Aviso publicado no Mural com sucesso.');
    }
  }

  async function criarEvento(e: React.FormEvent) {
    e.preventDefault();
    const inicio = new Date(evInicio);
    const fim = new Date(evFim);
    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime())) {
      setStatusMsg('Informe datas e horários válidos para o evento.');
      return;
    }
    if (fim < inicio) {
      setStatusMsg('A data/hora de término deve ser igual ou posterior ao início.');
      return;
    }
    if (!isSupabaseConfigured) {
      setStatusMsg('Configure o Supabase em .env.local para cadastrar eventos.');
      return;
    }
    const supabase = getSupabaseClient();

    const { error } = await supabase.from('eventos_calendario').insert({
      tipo: evTipo,
      titulo: evTitulo.trim(),
      data_inicio: inicio.toISOString(),
      data_fim: fim.toISOString(),
      altera_grade_normal: evAlteraGrade,
      turma_id: null,
    });

    if (error) {
      setStatusMsg(`Erro ao cadastrar evento: ${error.message}`);
    } else {
      setEvTitulo('');
      setEvInicio('');
      setEvFim('');
      setStatusMsg('Evento/ensaio extra cadastrado no calendário.');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Agenda, Ensaios Extras e Mural de Avisos</h2>
        <p className="text-sm text-slate-500">
          Comunicação oficial da escola com destaque para alterações de grade.
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-900">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={publicarAviso}
          className="rounded-2xl bg-white p-6 border border-slate-200 space-y-4"
        >
          <h3 className="text-lg font-semibold text-slate-900">Publicar Comunicado no Mural</h3>
          <div>
            <label className="block text-xs font-medium text-slate-600">Título</label>
            <input
              required
              value={avisoTitulo}
              onChange={(e) => setAvisoTitulo(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Ex.: Ensaio Geral de Sábado"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Mensagem</label>
            <textarea
              required
              rows={4}
              value={avisoConteudo}
              onChange={(e) => setAvisoConteudo(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-rose-700 py-2.5 text-sm font-medium text-white hover:bg-rose-800"
          >
            Publicar Aviso (Todos os Ativos)
          </button>
        </form>

        <form
          onSubmit={criarEvento}
          className="rounded-2xl bg-white p-6 border border-slate-200 space-y-4"
        >
          <h3 className="text-lg font-semibold text-slate-900">Cadastrar Ensaio Extra / Recesso</h3>
          <div>
            <label className="block text-xs font-medium text-slate-600">Tipo</label>
            <select
              value={evTipo}
              onChange={(e) => setEvTipo(e.target.value as TipoEventoCalendario)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="ensaio_extra">Ensaio Extra</option>
              <option value="passagem_palco">Passagem de Palco</option>
              <option value="recesso_feriado">Recesso / Feriado</option>
              <option value="apresentacao">Apresentação / Festival</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Título</label>
            <input
              required
              value={evTitulo}
              onChange={(e) => setEvTitulo(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Ex.: Passagem de Palco — Teatro Municipal"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600">Início</label>
              <input
                type="datetime-local"
                required
                value={evInicio}
                onChange={(e) => setEvInicio(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Fim</label>
              <input
                type="datetime-local"
                required
                value={evFim}
                onChange={(e) => setEvFim(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={evAlteraGrade}
              onChange={(e) => setEvAlteraGrade(e.target.checked)}
            />
            Destacar como alteração da grade normal
          </label>
          <button
            type="submit"
            className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            Salvar no Calendário
          </button>
        </form>
      </div>
    </div>
  );
}
