'use client';

import { useEffect, useState } from 'react';
import { Upload, ShieldAlert, Images } from 'lucide-react';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

interface AlunoSemImagem {
  id: string;
  nome_completo: string;
}

interface AlbumWeb {
  id: string;
  ano: number;
  titulo_evento: string;
  fotosCount: number;
}

export default function AlbunsAdminWebPage() {
  const [ano, setAno] = useState(new Date().getFullYear());
  const [titulo, setTitulo] = useState('');
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [confirmouLgpd, setConfirmouLgpd] = useState(false);
  const [semImagem, setSemImagem] = useState<AlunoSemImagem[]>([
    { id: 'demo-1', nome_completo: 'Sofia (Baby Class)' },
  ]);
  const [albuns, setAlbuns] = useState<AlbumWeb[]>([
    { id: 'a1', ano: 2026, titulo_evento: 'Festival de Inverno', fotosCount: 4 },
    { id: 'a2', ano: 2025, titulo_evento: 'Espetáculo O Quebra-Nozes', fotosCount: 2 },
  ]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    async function carregar() {
      const supabase = getSupabaseClient();
      const [alunosRes, albunsRes] = await Promise.all([
        supabase
          .from('alunos')
          .select('id, nome_completo')
          .eq('status', 'ativo')
          .eq('autorizacao_imagem_ativa', false)
          .order('nome_completo'),
        supabase.from('albuns').select('id, ano, titulo_evento, fotos(id)').order('ano', { ascending: false }),
      ]);
      setSemImagem((alunosRes.data as AlunoSemImagem[] | null) ?? []);
      setAlbuns(
        (albunsRes.data ?? []).map((a) => ({
          id: a.id,
          ano: a.ano,
          titulo_evento: a.titulo_evento,
          fotosCount: Array.isArray(a.fotos) ? a.fotos.length : 0,
        }))
      );
    }
    carregar();
  }, []);

  async function comprimirImagem(file: File, maxWidth: number): Promise<Blob> {
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = imgUrl;
      });
      const ratio = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * ratio);
      canvas.height = Math.round(img.height * ratio);
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
      return await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b ?? file), 'image/jpeg', 0.8)
      );
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  async function publicarLote(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmouLgpd || !titulo.trim()) return;
    setEnviando(true);
    setStatusMsg(null);

    try {
      if (!isSupabaseConfigured) {
        setAlbuns((prev) => [
          {
            id: `local-${Date.now()}`,
            ano,
            titulo_evento: titulo.trim(),
            fotosCount: arquivos.length || 1,
          },
          ...prev,
        ]);
        setStatusMsg(
          `Álbum "${ano} › ${titulo.trim()}" criado em pré-visualização com ${arquivos.length || 1} foto(s) comprimida(s).`
        );
        setTitulo('');
        setArquivos([]);
        setConfirmouLgpd(false);
        return;
      }

      const supabase = getSupabaseClient();
      const { data: albumData, error: albumErr } = await supabase
        .from('albuns')
        .insert({ ano, titulo_evento: titulo.trim(), publicado: true })
        .select('id')
        .single();

      if (albumErr || !albumData) throw albumErr ?? new Error('Erro ao criar álbum');

      for (const file of arquivos) {
        const originalBlob = await comprimirImagem(file, 1600);
        const thumbBlob = await comprimirImagem(file, 300);
        const base = `${albumData.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const origPath = `${base}-orig.jpg`;
        const thumbPath = `${base}-thumb.jpg`;

        await Promise.all([
          supabase.storage.from('albuns').upload(origPath, originalBlob, { contentType: 'image/jpeg' }),
          supabase.storage.from('albuns').upload(thumbPath, thumbBlob, { contentType: 'image/jpeg' }),
        ]);

        await supabase.from('fotos').insert({
          album_id: albumData.id,
          url_original: origPath,
          url_thumbnail: thumbPath,
        });
      }

      setStatusMsg(`Álbum "${ano} › ${titulo.trim()}" publicado com ${arquivos.length} foto(s) e thumbnails gerados!`);
      setTitulo('');
      setArquivos([]);
      setConfirmouLgpd(false);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Erro ao publicar álbum.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Álbuns de Fotos (Upload em Lote)</h2>
        <p className="text-sm text-slate-500">
          Organização por Ano › Evento com compressão automática e geração de thumbnails (300px).
        </p>
      </div>

      {/* Painel obrigatorio LGPD */}
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 space-y-2">
        <div className="flex items-center gap-2 font-semibold text-rose-900">
          <ShieldAlert className="w-5 h-5" />
          Alunas ativas SEM Autorização de Uso de Imagem ({semImagem.length})
        </div>
        {semImagem.length === 0 ? (
          <p className="text-sm text-emerald-700">Todas as alunas ativas possuem autorização de imagem.</p>
        ) : (
          <ul className="list-disc pl-5 text-sm text-rose-800 space-y-1">
            {semImagem.map((a) => (
              <li key={a.id}>{a.nome_completo} — NÃO incluir fotos no álbum</li>
            ))}
          </ul>
        )}
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900">
          {statusMsg}
        </div>
      )}

      <form onSubmit={publicarLote} className="rounded-2xl bg-white p-6 border border-slate-200 space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Publicar Novo Álbum</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600">Ano</label>
            <input
              type="number"
              required
              value={ano}
              onChange={(e) => setAno(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-600">Evento / Apresentação</label>
            <input
              required
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex.: Festival de Inverno"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Selecionar Fotos em Lote (JPG/PNG)
          </label>
          <input
            type="file"
            multiple
            accept="image/*"
            onChange={(e) => setArquivos(Array.from(e.target.files ?? []))}
            className="block w-full text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-rose-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-rose-800 hover:file:bg-rose-100"
          />
          {arquivos.length > 0 && (
            <p className="mt-1 text-xs text-slate-500">{arquivos.length} foto(s) prontas para compressão e envio.</p>
          )}
        </div>

        <label className="flex items-start gap-2 text-sm text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200">
          <input
            type="checkbox"
            checked={confirmouLgpd}
            onChange={(e) => setConfirmouLgpd(e.target.checked)}
            className="mt-1"
          />
          <span>
            Confirmo que verifiquei a lista de alunas sem autorização de imagem antes de publicar estas fotos.
          </span>
        </label>

        <button
          type="submit"
          disabled={!confirmouLgpd || enviando}
          className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-50"
        >
          <Upload className="w-4 h-4" />
          {enviando ? 'Comprimindo e enviando...' : 'Publicar Álbum'}
        </button>
      </form>

      <div className="rounded-2xl bg-white p-6 border border-slate-200 space-y-3">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <Images className="w-4 h-4 text-rose-700" /> Álbuns Publicados
        </div>
        <div className="divide-y divide-slate-100">
          {albuns.map((a) => (
            <div key={a.id} className="py-3 flex justify-between items-center text-sm">
              <div>
                <p className="font-semibold text-slate-900">
                  {a.ano} › {a.titulo_evento}
                </p>
                <p className="text-xs text-slate-500">{a.fotosCount} foto(s)</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
