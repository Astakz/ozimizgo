import {useAppearance} from '@/appearance/context';
import {Pictogram} from '@/appearance/atlas/Pictogram';
import {useCopy} from '@/components/admin/control';
import { useEffect, useState } from 'react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  FileText, Copy, Download, ExternalLink, Trash2, Loader2, PenLine, Link as LinkIcon,
  Plus, MessageCircle, Mail, Clock, CheckCircle2, FileClock,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { signingUrl, copySigningLink } from '@/utils/signingLink';
import { QRCodeSVG } from 'qrcode.react';

interface SigReq {
  id: string;
  title: string;
  status: string;
  token: string;
  file_size: number;
  page_count: number;
  original_file_path: string;
  signed_file_path: string | null;
  expires_at: string | null;
  created_at: string;
  signed_at: string | null;
  opened_at: string | null;
  signer_name: string | null;
}

function statusInfo(status: string, expiresAt: string | null) {
  const expired = expiresAt && new Date(expiresAt) < new Date() && status !== 'signed';
  if (expired) return { key:'expired' as const, label: 'Просрочен', color: 'bg-slate-200 text-slate-700', icon: Clock };
  if (status === 'signed') return { key:'signed' as const, label: 'Подписан', color: 'bg-green-100 text-green-700', icon: CheckCircle2 };
  if (status === 'sent') return { key:'sent' as const, label: 'Ожидает подписи', color: 'bg-amber-100 text-amber-700', icon: FileClock };
  return { key:'draft' as const, label: 'Черновик', color: 'bg-slate-100 text-slate-600', icon: FileText };
}

export default function SignRequests() {
  const atlas=useAppearance().design==='atlas';
  const word=useCopy();
  const local=(kk:string,ru:string,en:string)=>atlas?word(kk,ru,en):ru;
  const [filter,setFilter]=useState('all');
  const labels={
    all:word('Барлығы','Все','All'),
    sent:word('Қол қоюды күтуде','Ожидает подписи','Pending'),
    signed:word('Қол қойылды','Подписан','Signed'),
    expired:word('Мерзімі өтті','Просрочен','Expired'),
    draft:word('Жоба','Черновик','Draft'),
  };
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<SigReq[]>([]);
  const [loading, setLoading] = useState(true);
  const [share, setShare] = useState<{ url: string; title: string } | null>(null);

  const loadError=local('Жүктеу сәтсіз аяқталды','Не удалось загрузить','Unable to load');
  useEffect(() => {
    if (!user) return;
    let active=true;
    const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('signature_requests')
      .select('*')
      .order('created_at', { ascending: false });
    if (!active) return;
    if (error) { toast.error(loadError); console.error(error); }
    else setItems(data || []);
    setLoading(false);
    };
    void load();
    const refresh = () => { if (!document.hidden) void load(); };
    document.addEventListener('visibilitychange', refresh);
    return () => {active=false; document.removeEventListener('visibilitychange', refresh)};
  }, [user,loadError]);

  const withLink = (r: SigReq, action: (url: string) => void) => {
    try {
      action(signingUrl(r.token));
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const copyLink = async (r: Pick<SigReq, 'title'>, url: string) => {
    if (await copySigningLink(url)) {
      toast.success(local('Сілтеме көшірілді','Ссылка скопирована','Link copied'));
    } else {
      setShare({ url, title: r.title });
      toast.error(local('Сілтемені белгілеп, көшіріңіз','Выделите ссылку и скопируйте её вручную','Select the link and copy it manually'));
    }
  };

  const downloadSigned = async (r: SigReq) => {
    if (!r.signed_file_path) { toast.error(local('Құжатқа әлі қол қойылмаған','Документ ещё не подписан','Document is unsigned')); return; }
    const { data, error } = await supabase.storage.from('documents')
      .createSignedUrl(r.signed_file_path, 300, { download: `${r.title}.pdf` });
    if (error || !data?.signedUrl) { toast.error(local('Жүктеп алу мүмкін болмады','Не удалось скачать','Download failed')); return; }
    const a = document.createElement('a');
    a.href = data.signedUrl; a.download = `${r.title}.pdf`; a.target = '_blank';
    document.body.appendChild(a); a.click(); a.remove();
  };

  const remove = async (r: SigReq) => {
    if (!confirm(local('Құжат пен сілтемені жоясыз ба?','Удалить документ и ссылку?','Delete the document and link?'))) return;
    const { error } = await supabase.from('signature_requests').delete().eq('id', r.id);
    if (error) { toast.error(local('Жою мүмкін болмады','Не удалось удалить','Delete failed')); return; }
    setItems((s) => s.filter((x) => x.id !== r.id));
    toast.success(local('Жойылды','Удалено','Deleted'));
  };

  const groups=atlas?Object.entries(labels).map(([key,label])=>({
    key,label,count:key==='all'?items.length:items.filter(r=>statusInfo(r.status,r.expires_at).key===key).length
  })):[];
  const selected=atlas && groups.some(g=>g.key===filter&&g.count)?filter:'all';
  const visible=selected==='all'?items:items.filter(r=>statusInfo(r.status,r.expires_at).key===selected);
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-background">
      <Header />
      <main className="oz-signatures flex-1 container mx-auto px-3 sm:px-6 py-6 sm:py-8 max-w-5xl">
        <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
          <div>
            {!atlas && <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium mb-2">
              <PenLine className="w-3.5 h-3.5" /> E-Signature
            </div>}
            <h1 className="text-2xl sm:text-3xl font-bold">{local('Қол қоюға жіберілген құжаттар','Мои документы на подпись','Signature requests')}</h1>
            <p className="text-muted-foreground text-sm mt-1">{local('Жіберілген сілтемелер мен қол қойылған құжаттар','Все отправленные ссылки, статусы и подписанные документы','Sent links, status and signed documents')}</p>
          </div>
          <Button onClick={() => navigate('/sign-builder')} className="rounded-2xl h-11 shadow-md">
            <Plus className="w-4 h-4 mr-1" /> {local('Жаңа құжат','Новый документ','New document')}
          </Button>
        </div>

        {atlas && items.length>0 && <div className="atlas-tabs" role="group" aria-label={word('Құжат күйі','Статус документа','Document status')}>
          {groups.filter(g=>g.count>0).map(({key,label,count})=><button key={key} type="button" aria-pressed={selected===key} onClick={()=>setFilter(key)}>{label}<b>{count}</b></button>)}
        </div>}
        {loading ? (
          <div className="py-16 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
        ) : items.length === 0 ? (
          <Card className="p-10 rounded-3xl text-center">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
              <FileText className="w-8 h-8 text-primary" />
            </div>
            <h3 className="text-lg font-semibold mb-1">{local('Құжаттар жоқ','Пока пусто','No requests yet')}</h3>
            <p className="text-muted-foreground text-sm mb-4">{local('Құжатты жүктеп, қол қою сілтемесін жасаңыз','Загрузите документ и создайте ссылку для подписания','Upload a document and create a signing link')}</p>
            <Button onClick={() => navigate('/sign-builder')} className="rounded-2xl">
              <Plus className="w-4 h-4 mr-1" /> {local('Алғашқы құжатты жіберу','Отправить первый документ','Send your first document')}
            </Button>
          </Card>
        ) : (
          <div className="space-y-3">
            {visible.map((r) => {
              const s = statusInfo(r.status, r.expires_at);
              const Icon = s.icon;
              return (
                <Card key={r.id} className="p-4 sm:p-5 rounded-2xl border shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    {atlas?<Pictogram name={s.key==='sent'?'waiting':s.key==='signed'?'signed':'pdf'}/>:<div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                      <FileText className="w-6 h-6 text-primary" />
                    </div>}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="font-semibold truncate" title={r.title}>{r.title}</div>
                        <Badge className={`${s.color} border-0 gap-1 font-medium`}>
                          <Icon className="w-3 h-3" /> {atlas?labels[s.key]:s.label}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1 flex items-center gap-3 flex-wrap">
                        <span>{local('Жасалды','Создан','Created')}: {new Date(r.created_at).toLocaleString(local('kk-KZ','ru-RU','en-GB'))}</span>
                        {r.signed_at && <span>{local('Қол қойылды','Подписан','Signed')}: {new Date(r.signed_at).toLocaleString(local('kk-KZ','ru-RU','en-GB'))}</span>}
                        {r.signer_name && <span>{local('Қол қойған','Кем','Signed by')}: {r.signer_name}</span>}
                        <span>{r.page_count} {local('бет','стр','pp.')} · {(r.file_size / 1024).toFixed(0)} {local('КБ','КБ','KB')}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Button size="sm" variant="outline" aria-label={local('Сілтемені көшіру','Скопировать ссылку','Copy link')} onClick={() => withLink(r, url => copyLink(r, url))} className="rounded-xl">
                        <Copy className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">{local('Сілтеме','Ссылка','Copy link')}</span>
                      </Button>
                      <Button size="sm" variant="outline" aria-label={local('Бөлісу','Поделиться','Share')} onClick={() => withLink(r, url => setShare({ url, title: r.title }))} className="rounded-xl">
                        <LinkIcon className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">{local('Бөлісу','Поделиться','Share')}</span>
                      </Button>
                      <Button size="sm" variant="outline" aria-label={local('Ашу','Открыть','Open')} onClick={() => withLink(r, url => window.open(url, '_blank', 'noopener,noreferrer'))} className="rounded-xl">
                        <ExternalLink className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">{local('Ашу','Открыть','Open')}</span>
                      </Button>
                      {r.signed_file_path && (
                        <Button size="sm" aria-label={local('Жүктеу','Скачать','Download')} onClick={() => downloadSigned(r)} className="rounded-xl">
                          <Download className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">{local('Жүктеу','Скачать','Download')}</span>
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" aria-label={local('Жою','Удалить','Delete')} onClick={() => remove(r)} className="rounded-xl text-destructive hover:text-destructive">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      <Dialog open={!!share} onOpenChange={(v) => !v && setShare(null)}>
        <DialogContent className="max-w-md rounded-3xl p-0 overflow-hidden">
          <div className="bg-gradient-to-br from-primary to-primary/70 p-6 text-primary-foreground text-center">
            <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-white/20 flex items-center justify-center backdrop-blur">
              <LinkIcon className="w-7 h-7" />
            </div>
            <DialogTitle className="text-xl text-primary-foreground">{local('Сілтемені бөлісу','Поделиться ссылкой','Share link')}</DialogTitle>
            <p className="text-primary-foreground/80 text-sm mt-1 truncate">{share?.title}</p>
          </div>
          <div className="p-6 space-y-4">
            <div className="flex justify-center p-4 bg-white rounded-2xl border">
              {share && <QRCodeSVG value={share.url} size={180} level="M" />}
            </div>
            <div className="flex items-center gap-2 p-3 bg-slate-100 dark:bg-muted rounded-xl">
              <Input readOnly aria-label={local('Қол қою сілтемесі','Ссылка для подписи','Signing link')} onFocus={e => e.target.select()} value={share?.url || ''} className="border-0 bg-transparent text-xs font-mono h-8 p-0 focus-visible:ring-0" />
              <Button size="sm" variant="ghost" aria-label={local('Сілтемені көшіру','Скопировать ссылку','Copy link')} onClick={() => share && copyLink(share, share.url)}>
                <Copy className="w-4 h-4" />
              </Button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Button variant="outline" onClick={() => share && window.open(`https://wa.me/?text=${encodeURIComponent('Пожалуйста, подпишите: ' + share.url)}`)} className="rounded-xl h-11">
                <MessageCircle className="w-4 h-4 mr-1" />WhatsApp
              </Button>
              <Button variant="outline" onClick={() => share && window.open(`https://t.me/share/url?url=${encodeURIComponent(share.url)}&text=${encodeURIComponent('Пожалуйста, подпишите')}`)} className="rounded-xl h-11">
                Telegram
              </Button>
              <Button variant="outline" onClick={() => share && window.open(`mailto:?subject=${encodeURIComponent('Запрос подписи')}&body=${encodeURIComponent('Пожалуйста, подпишите: ' + share.url)}`)} className="rounded-xl h-11">
                <Mail className="w-4 h-4 mr-1" />Email
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
}
