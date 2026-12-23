import { UsersPanel, SitePanel } from '@/components/admin/Panels';
import { useCopy } from '@/components/admin/control';
import { InvitationPanel, type InviteCode } from '@/components/admin/InvitationPanel';
import { AppearancePanel } from '@/appearance/AppearancePanel';
import { Settings2, Palette } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/hooks/use-toast';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Shield, Trash2, Users, Key, LogOut, Loader2, FileStack, Eye, AlertTriangle } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';

interface Profile { user_id: string; email: string }
interface Document { id: string; user_id: string; original_filename: string; file_type: string; extracted_text: string; generated_objection: string; created_at: string; }

const Admin = () => {
  const { t } = useTranslation();
  const word = useCopy();
  const queryClient = useQueryClient();
  const { signOut } = useAuth();
  const [inviteCodes, setInviteCodes] = useState<InviteCode[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loadingCodes, setLoadingCodes] = useState(true);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [selectedDoc, setSelectedDoc] = useState<Document | null>(null);
  const [viewType, setViewType] = useState<'text' | 'objection'>('objection');
  const [deleteTarget, setDeleteTarget] = useState<{user_id:string;email:string} | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const withRetry = async <T,>(fn: () => Promise<{ data: T | null; error: unknown }>, attempts = 4): Promise<{ data: T | null; error: unknown }> => {
    let lastErr: unknown = null;
    for (let i = 0; i < attempts; i++) {
      try {
        const res = await fn();
        if (!res.error) return res;
        lastErr = res.error;
      } catch (e) {
        lastErr = e;
      }
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
    return { data: null, error: lastErr };
  };

  const fetchCodes = useCallback(async () => {
    setLoadingCodes(true);
    const { data, error } = await withRetry<InviteCode[]>(() => supabase.from('invite_codes').select('id, code, is_used, created_at, used_at, expires_at, disabled').order('created_at', { ascending: false }) as unknown as Promise<{ data: InviteCode[] | null; error: unknown }>);
    if (error) toast({ title: t('common.error'), description: (error as Error)?.message || String(error), variant: 'destructive' });
    else setInviteCodes(data || []);
    setLoadingCodes(false);
  }, [t]);

  const fetchUsers = useCallback(async () => {
    const { data, error } = await withRetry<Profile[]>(() => supabase.from('profiles').select('user_id,email').order('created_at', { ascending: false }) as unknown as Promise<{ data: Profile[] | null; error: unknown }>);
    if (error) toast({ title: t('common.error'), description: (error as Error)?.message || String(error), variant: 'destructive' });
    else setUsers(data || []);
  }, [t]);

  const fetchDocuments = useCallback(async () => {
    setLoadingDocs(true);
    const { data, error } = await withRetry<Document[]>(() => supabase.from('documents').select('id, user_id, original_filename, file_type, extracted_text, generated_objection, created_at').order('created_at', { ascending: false }) as unknown as Promise<{ data: Document[] | null; error: unknown }>);
    if (error) toast({ title: t('common.error'), description: (error as Error)?.message || String(error), variant: 'destructive' });
    else setDocuments(data || []);
    setLoadingDocs(false);
  }, [t]);

  useEffect(() => { fetchCodes(); fetchUsers(); fetchDocuments(); }, [fetchCodes, fetchUsers, fetchDocuments]);

  // Realtime subscription for invite_codes
  useEffect(() => {
    const channel = supabase
      .channel('admin-invite-codes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'invite_codes' }, () => {
        fetchCodes();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchCodes]);

  // Realtime subscription for profiles (block status)
  useEffect(() => {
    const channel = supabase
      .channel('admin-profiles')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        fetchUsers();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchUsers]);

  const callAdminAction = async (payload: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke('admin-user-action', { body: payload });
    if (error) throw error;
    if (data && typeof data === 'object' && 'error' in data && data.error) {
      throw new Error(String((data as { error: string }).error));
    }
    return data;
  };

  const hardDeleteUser = async () => {
    if (!deleteTarget) return;
    setDeleteSubmitting(true);
    try {
      await callAdminAction({ action: 'delete', target_user_id: deleteTarget.user_id });
      toast({ title: 'Аккаунт удалён' });
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['oz-admin'] });
      fetchUsers();
    } catch (e) {
      toast({ title: 'Ошибка', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    } finally { setDeleteSubmitting(false); }
  };


  const deleteDocument = async (id: string) => {
    const { error } = await supabase.from('documents').delete().eq('id', id);
    if (error) toast({ title: t('common.error'), description: error.message, variant: 'destructive' });
    else { toast({ title: t('admin.docDeleted') }); fetchDocuments(); }
  };

  const getUserEmail = (userId: string) => {
    const u = users.find((p) => p.user_id === userId);
    return u?.email || userId.slice(0, 8) + '...';
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="navy-gradient text-primary-foreground py-4 shadow-elevated">
        <div className="container mx-auto px-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <Shield className="w-6 h-6 text-gold" />
            <h1 className="text-xl font-bold">{t('admin.title')}</h1>
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher variant="header" />
            <Button asChild variant="ghost" size="sm" className="text-primary-foreground hover:bg-primary-foreground/10">
              <Link to="/">{t('admin.home')}</Link>
            </Button>
            <Button variant="ghost" size="sm" className="text-primary-foreground hover:bg-primary-foreground/10" onClick={signOut}>
              <LogOut className="w-4 h-4 mr-1" /> {t('nav.logout')}
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-7xl">
        <Tabs defaultValue={window.location.hash === '#appearance' ? 'appearance' : window.location.hash === '#services' ? 'site' : 'users'} className="space-y-6">
          <TabsList className="oz-admin-tabs grid h-auto w-full grid-cols-2 gap-1 md:grid-cols-5">
            <TabsTrigger value="codes" className="gap-2"><Key className="w-4 h-4" /> {word('Шақырулар','Приглашения','Invitations')}</TabsTrigger>
            <TabsTrigger value="users" className="gap-2"><Users className="w-4 h-4" /> {t('admin.users')}</TabsTrigger>
            <TabsTrigger value="documents" className="gap-2"><FileStack className="w-4 h-4" /> {t('admin.documents')}</TabsTrigger>
            <TabsTrigger value="site" className="gap-2"><Settings2 className="w-4 h-4"/>{word('Сайтты басқару','Управление сайтом','Site controls')}</TabsTrigger>
            <TabsTrigger value="appearance" className="gap-2 col-span-2 md:col-span-1"><Palette className="w-4 h-4"/>{word('Безендіру','Оформление','Appearance')}</TabsTrigger>
          </TabsList>
          <TabsContent value="appearance"><AppearancePanel/></TabsContent>
          <TabsContent value="users"><UsersPanel onDelete={setDeleteTarget}/></TabsContent>
          <TabsContent value="site"><SitePanel/></TabsContent>

          <TabsContent value="codes">
            <InvitationPanel invitations={inviteCodes} loading={loadingCodes} refresh={fetchCodes} />
          </TabsContent>

          <TabsContent value="documents">
            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="text-lg">{t('admin.allDocs')}</CardTitle>
                <CardDescription>{documents.length} {t('admin.docsCreated')}</CardDescription>
              </CardHeader>
              <CardContent>
                {loadingDocs ? <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
                : documents.length === 0 ? <p className="text-center text-muted-foreground py-8">{t('admin.noDocs')}</p>
                : (
                  <Table>
                    <TableHeader><TableRow>
                      <TableHead>{t('admin.file')}</TableHead><TableHead>{t('admin.user')}</TableHead><TableHead>{t('admin.type')}</TableHead><TableHead>{t('admin.date')}</TableHead><TableHead className="text-right">{t('admin.actions')}</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {documents.map((doc) => (
                        <TableRow key={doc.id}>
                          <TableCell className="font-medium max-w-[200px] truncate">{doc.original_filename}</TableCell>
                          <TableCell className="text-sm">{getUserEmail(doc.user_id)}</TableCell>
                          <TableCell><Badge variant="secondary">{doc.file_type}</Badge></TableCell>
                          <TableCell className="text-muted-foreground text-sm">{new Date(doc.created_at).toLocaleDateString('ru-RU')}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button variant="ghost" size="icon" onClick={() => { setSelectedDoc(doc); setViewType('objection'); }}><Eye className="w-4 h-4" /></Button>
                              <Button variant="ghost" size="icon" onClick={() => deleteDocument(doc.id)} className="text-destructive hover:text-destructive"><Trash2 className="w-4 h-4" /></Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <Dialog open={!!selectedDoc} onOpenChange={() => setSelectedDoc(null)}>
          <DialogContent className="max-w-2xl max-h-[80vh]">
            <DialogHeader>
              <DialogTitle className="text-lg">{selectedDoc?.original_filename}</DialogTitle>
              <div className="flex gap-2 pt-2">
                <Button size="sm" variant={viewType === 'objection' ? 'default' : 'outline'} onClick={() => setViewType('objection')}>{t('admin.objectionView')}</Button>
                <Button size="sm" variant={viewType === 'text' ? 'default' : 'outline'} onClick={() => setViewType('text')}>{t('admin.extractedView')}</Button>
              </div>
            </DialogHeader>
            <ScrollArea className="max-h-[60vh]">
              <pre className="whitespace-pre-wrap text-sm p-4 bg-muted rounded-md">
                {viewType === 'objection' ? selectedDoc?.generated_objection : selectedDoc?.extracted_text}
              </pre>
            </ScrollArea>
          </DialogContent>
        </Dialog>

        {/* Hard delete confirmation */}
        <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-destructive" /> Удалить аккаунт навсегда?</AlertDialogTitle>
              <AlertDialogDescription>
                Аккаунт <span className="font-medium">{deleteTarget?.email}</span> и все связанные данные будут удалены из базы безвозвратно. Это действие нельзя отменить.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleteSubmitting}>Отмена</AlertDialogCancel>
              <AlertDialogAction onClick={hardDeleteUser} disabled={deleteSubmitting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                {deleteSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />} Удалить
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

      </main>
    </div>
  );
};

export default Admin;
