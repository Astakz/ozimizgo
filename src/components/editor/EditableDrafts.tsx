import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, Pencil, Trash2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { decodeDraft, type EditorDraft } from '@/utils/editorModel';
import { editorLabels } from './labels';
export function EditableDrafts({ onOpen }: { onOpen: (draft: EditorDraft) => void }) {
  const { user } = useAuth();
  const { i18n } = useTranslation();
  const l = editorLabels(i18n.language);
  const [drafts, setDrafts] = useState<EditorDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!user) return;
    (async () => {
      const { data, error } = await supabase.storage.from('documents').list(`${user.id}/editor`, { limit: 100, sortBy: { column: 'updated_at', order: 'desc' } });
      if (error) { if (alive) { setLoading(false); toast.error(l.failed); } return; }
      const records = await Promise.all((data || []).filter(f => f.name.endsWith('.json')).map(async f => {
        const { data: blob } = await supabase.storage.from('documents').download(`${user.id}/editor/${f.name}`);
        if (!blob) return null;
        try { return decodeDraft(await blob.text()); } catch { return null; }
      }));
      if (alive) { setDrafts(records.filter((d): d is EditorDraft => !!d)); setLoading(false); }
    })();
    return () => { alive = false; };
  }, [user?.id]);
  const remove = async (id: string) => {
    if (!user || !window.confirm(l.confirmDelete)) return;
    setDeleting(id);
    const { error } = await supabase.storage.from('documents').remove([`${user.id}/editor/${id}.json`]);
    if (error) toast.error(l.failed); else setDrafts(ds => ds.filter(d => d.id !== id));
    setDeleting(null);
  };
  if (!loading && !drafts.length) return null;
  return <section className="max-w-3xl mx-auto px-4 pb-8 w-full">
    <h2 className="font-semibold text-lg mb-3">{l.drafts}</h2>
    {loading ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /> : <div className="divide-y border-y">
      {drafts.map(d => <div key={d.id} className="flex items-center gap-3 py-3">
        <FileText className="w-5 h-5 text-primary shrink-0" /><div className="flex-1 min-w-0"><p className="truncate text-sm font-medium">{d.name}</p><time className="text-xs text-muted-foreground">{new Date(d.updatedAt).toLocaleString(i18n.language)}</time></div>
        <Button size="sm" variant="outline" onClick={() => onOpen(d)} title={l.open}><Pencil /><span className="hidden sm:inline">{l.open}</span></Button>
        <Button size="icon" variant="ghost" aria-label={l.delete} disabled={deleting === d.id} onClick={() => void remove(d.id)}>{deleting === d.id ? <Loader2 className="animate-spin" /> : <Trash2 />}</Button>
      </div>)}
    </div>}
  </section>;
}
