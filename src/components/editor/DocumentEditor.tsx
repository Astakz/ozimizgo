import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { Selection } from '@tiptap/pm/state';
import { Node, Extension } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TextStyleKit } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import { TableKit } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { ArrowLeft, Bold, Italic, Underline, Undo2, Redo2, AlignLeft, AlignCenter, AlignRight, AlignJustify, Table2, ImagePlus, FilePlus, Trash2, ArrowUp, ArrowDown, Download, Send, PenLine, Save, Loader2, List, ListOrdered, Copy, Check, ZoomIn, ZoomOut, Strikethrough, RemoveFormatting, Delete } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { workspaceLabels, documentFonts, typeSizes } from './workspaceLabels';
import { editorLabels } from './labels';
import { editorDocx, editorPdf, sanitizeEditable } from '@/utils/editorFiles';
import { encodeDraft, type EditorDraft } from '@/utils/editorModel';
import { deliverFile } from '@/utils/editorDownload';

const Page = Node.create({ name: 'editorPage', group: 'block', content: 'block+', isolating: true,
  parseHTML: () => [{ tag: 'section[data-editor-page]' }], renderHTML: () => ['section', { 'data-editor-page': 'true' }, 0],
});
const EditorDocument = Node.create({ name: 'doc', topNode: true, content: 'editorPage+' });
const ParagraphFormat = Extension.create({ name: 'paragraphFormat', addGlobalAttributes() { return [{ types: ['paragraph', 'heading'], attributes: {
  lineHeight: { default: '1.8', parseHTML: el => el.style.lineHeight || '1.8', renderHTML: a => ({ style: `line-height:${a.lineHeight}` }) },
  spaceAfter: { default: '8px', parseHTML: el => el.style.marginBottom || '8px', renderHTML: a => ({ style: `margin-bottom:${a.spaceAfter}` }) },
  firstIndent: { default: '0px', parseHTML: el => el.style.textIndent || '0px', renderHTML: a => ({ style: `text-indent:${a.firstIndent}` }) },
} }]; } });
function currentPage(editor: Editor) {
  const $pos = editor.state.selection.$from;
  for (let depth = $pos.depth; depth > 0; depth--) if ($pos.node(depth).type.name === 'editorPage') return { node: $pos.node(depth), pos: $pos.before(depth) };
  return { node: editor.state.doc.firstChild, pos: 0 };
}
function moveBlock(editor: Editor, direction: -1 | 1) {
  const { $from } = editor.state.selection;
  let depth = $from.depth;
  while (depth > 1 && $from.node(depth - 1).type.name !== 'editorPage') depth--;
  if (depth < 2) return;
  const parent = $from.node(depth - 1);
  const index = $from.index(depth - 1);
  const otherIndex = index + direction;
  if (otherIndex < 0 || otherIndex >= parent.childCount) return;
  const start = $from.start(depth - 1);
  const nodes = Array.from({ length: parent.childCount }, (_, i) => parent.child(i));
  [nodes[index], nodes[otherIndex]] = [nodes[otherIndex], nodes[index]];
  const tr = editor.state.tr.replaceWith(start, start + parent.content.size, nodes);
  // Keep the caret in the moved block so repeated moves operate on the same text.
  const target = start + nodes.slice(0, otherIndex).reduce((n, node) => n + node.nodeSize, 0);
  const offset = $from.pos - $from.before(depth);
  tr.setSelection(Selection.near(tr.doc.resolve(target + offset)));
  editor.view.dispatch(tr.scrollIntoView());
  editor.commands.focus();
}
export function DocumentEditor({ showSigning=true, draft, notice, onClose, onPdf }: { showSigning?: boolean; draft: EditorDraft; notice?: string; onClose: () => void; onPdf: (file: File, send: boolean) => void }) {
  const { user } = useAuth();
  const { i18n } = useTranslation();
  const l = editorLabels(i18n.language);
  const w = workspaceLabels(i18n.language);
  const [name, setName] = useState(draft.name);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState<'saved' | 'saving' | 'unsaved' | 'failed'>('unsaved');
  const [zoom, setZoom] = useState(() => Math.min(1, Math.max(0.4, (window.innerWidth - 24) / 794)));
  const [busy, setBusy] = useState(false);
  const [prepared, setPrepared] = useState<{ blob: Blob; filename: string } | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const latest = useRef(draft);
  const [, redraw] = useState(0);
  const editor = useEditor({ extensions: [StarterKit.configure({ document: false }), EditorDocument, Page, TextStyleKit, ParagraphFormat, TextAlign.configure({ types: ['paragraph', 'heading'] }), TableKit.configure({ table: { resizable: true } }), Image.configure({ allowBase64: true })],
    content: sanitizeEditable(draft.html),
    onUpdate: () => { setRevision(v => v + 1); setStatus('unsaved'); },
    onSelectionUpdate: () => redraw(v => v + 1),
    onTransaction: () => redraw(v => v + 1),
    editorProps: { attributes: { 'aria-label': l.edit } },
  });
  latest.current = { ...draft, name, html: editor?.getHTML() || draft.html, updatedAt: new Date().toISOString() };
  const persist = () => {
    if (!user) return Promise.resolve(false);
    const snapshot = { ...latest.current };
    setStatus('saving');
    const job = queue.current.catch(() => undefined).then(async () => {
      const { error } = await supabase.storage.from('documents').upload(`${user.id}/editor/${draft.id}.json`, encodeDraft(snapshot), { upsert: true, contentType: 'application/json' });
      if (error) throw error;
      if (latest.current.html === snapshot.html && latest.current.name === snapshot.name) setStatus('saved');
      return true;
    }).catch(() => { setStatus('failed'); return false; });
    queue.current = job;
    return job;
  };
  useEffect(() => {
    if (!editor || !user) return;
    setStatus('unsaved');
    const timer = window.setTimeout(() => { void persist(); }, 1000);
    return () => window.clearTimeout(timer);
  }, [revision, name, editor, user?.id]);
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => { if (status !== 'saved') { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', leave);
    return () => window.removeEventListener('beforeunload', leave);
  }, [status]);
  if (!editor) return <Loader2 className="m-8 animate-spin" />;
  const tool = (label: string, Icon: typeof Bold, action: () => void, active = false, disabled = false) => <Button key={label} size="icon" variant={active ? 'secondary' : 'ghost'} title={label} aria-label={label} disabled={disabled || busy} onMouseDown={e => e.preventDefault()} onClick={action} className="shrink-0 h-9 w-9"><Icon /></Button>;
  const formatParagraph = (attr: string, value: string) => editor.chain().focus().updateAttributes('paragraph', { [attr]: value }).updateAttributes('heading', { [attr]: value }).run();
  const prepare = async (type: 'pdf' | 'docx', action?: 'send' | 'sign') => {
    const content = root.current?.querySelector<HTMLElement>('.tiptap');
    if (!content) return;
    setBusy(true);
    try {
      await persist();
      const blob = type === 'pdf' ? await editorPdf(content) : await editorDocx(content);
      const filename = `${name.replace(/\.[^.]+$/, '') || 'document'}.${type}`;
      if (action) onPdf(new File([blob], filename, { type: 'application/pdf' }), action === 'send');
      else setPrepared({ blob, filename });
    } catch (error) { console.error(error); toast.error(l.exportError); }
    finally { setBusy(false); }
  };
  const addImage = async (file: File) => {
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) { toast.error(l.imageError); return; }
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === 'string') editor.chain().focus().setImage({ src: reader.result, alt: file.name }).run(); };
    reader.onerror = () => toast.error(l.imageError);
    reader.readAsDataURL(file);
  };
  const select = (label: string, value: string, choices: string[], change: (value: string) => void) => <select aria-label={label} title={label} className="h-9 max-w-40 rounded-md border border-input bg-background text-foreground px-2 text-xs" value={value} onChange={e => change(e.target.value)}>{choices.map(v => <option key={v} value={v} style={label === l.font ? { fontFamily: v } : undefined}>{v}</option>)}</select>;
  const selectedFamily = (editor.getAttributes('textStyle').fontFamily || 'Times New Roman').replace(/['"]/g, '');
  return <div className="oz-document-workspace oz-draft">
    <link rel="stylesheet" referrerPolicy="no-referrer" href="https://fonts.googleapis.com/css2?family=Arimo:wght@400;700&family=Cousine:wght@400;700&family=Inter:wght@400;700&family=Montserrat:wght@400;700&family=Noto+Sans:wght@400;700&family=Noto+Serif:wght@400;700&family=Open+Sans:wght@400;700&family=PT+Sans:wght@400;700&family=PT+Serif:wght@400;700&family=Roboto:wght@400;700&family=Tinos:wght@400;700&display=swap" />
    <div className="oz-document-bar">
      <div className="oz-edit-row oz-file-actions">
        {tool(l.back, ArrowLeft, async () => { const saved = await persist(); if (!saved) { toast.error(l.failed); return; } onClose(); })}
        <Input aria-label={l.name} value={name} onChange={e => setName(e.target.value)} className="w-40 sm:w-64" />
        <span role="status" className={`text-xs flex items-center gap-1 ${status === 'failed' ? 'text-destructive' : 'text-muted-foreground'}`}>{status === 'saving' ? <Loader2 className="w-3 h-3 animate-spin" /> : status === 'saved' ? <Check className="w-3 h-3" /> : null}{l[status]}</span>
        <div className="flex-1" />
        {tool(l.save, Save, () => { void persist(); })}
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="secondary" size="sm" disabled={busy}><Download />{l.save}</Button></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem onClick={() => void prepare('pdf')}>{l.pdf}</DropdownMenuItem><DropdownMenuItem onClick={() => void prepare('docx')}>{l.docx}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void prepare('pdf', 'sign')} title={l.sign}><PenLine /><span className="hidden sm:inline">{l.sign}</span></Button>
        {showSigning && <Button size="sm" disabled={busy} onClick={() => void prepare('pdf', 'send')} title={l.send}>{busy ? <Loader2 className="animate-spin" /> : <Send />}<span className="hidden sm:inline">{l.send}</span></Button>}
      </div>
      <div className="oz-edit-row oz-draft-tools" role="group" aria-label={w.styling}>
        {tool(l.undo, Undo2, () => editor.chain().focus().undo().run(), false, !editor.can().undo())}{tool(l.redo, Redo2, () => editor.chain().focus().redo().run(), false, !editor.can().redo())}
        {select(l.font, selectedFamily, documentFonts.includes(selectedFamily) ? documentFonts : [selectedFamily, ...documentFonts], v => editor.chain().focus().setFontFamily(v).run())}
        {select(l.size, (editor.getAttributes('textStyle').fontSize || '14pt').replace('pt', ''), typeSizes, v => editor.chain().focus().setFontSize(`${v}pt`).run())}
        {tool(l.bold, Bold, () => editor.chain().focus().toggleBold().run(), editor.isActive('bold'))}{tool(l.italic, Italic, () => editor.chain().focus().toggleItalic().run(), editor.isActive('italic'))}{tool(l.underline, Underline, () => editor.chain().focus().toggleUnderline().run(), editor.isActive('underline'))}
        {tool(w.strike, Strikethrough, () => editor.chain().focus().toggleStrike().run(), editor.isActive('strike'))}
        {tool(w.clearFormat, RemoveFormatting, () => editor.chain().focus().unsetAllMarks().run())}
        {tool(w.deleteText, Delete, () => editor.chain().focus().deleteSelection().run(), false, editor.state.selection.empty)}
        <input type="color" aria-label={l.color} title={l.color} className="w-8 h-8 cursor-pointer bg-transparent" onChange={e => editor.chain().focus().setColor(e.target.value).run()} />
        {tool(l.left, AlignLeft, () => editor.chain().focus().setTextAlign('left').run())}{tool(l.center, AlignCenter, () => editor.chain().focus().setTextAlign('center').run())}{tool(l.right, AlignRight, () => editor.chain().focus().setTextAlign('right').run())}{tool(l.justify, AlignJustify, () => editor.chain().focus().setTextAlign('justify').run())}
        {select(l.spacing, String(editor.getAttributes('paragraph').lineHeight || '1.8'), ['1','1.15','1.5','1.8','2','2.5','3'], v => formatParagraph('lineHeight', v))}
        {select(l.paragraph, editor.getAttributes('paragraph').spaceAfter || '8px', ['0px','4px','8px','12px','24px'], v => formatParagraph('spaceAfter', v))}
        {select(l.indent, editor.getAttributes('paragraph').firstIndent || '0px', ['0px','20px','40px','60px'], v => formatParagraph('firstIndent', v))}
        {tool(l.bullet, List, () => editor.chain().focus().toggleBulletList().run(), editor.isActive('bulletList'))}{tool(l.numbered, ListOrdered, () => editor.chain().focus().toggleOrderedList().run(), editor.isActive('orderedList'))}
        <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label={l.table} title={l.table}><Table2 /></Button></DropdownMenuTrigger><DropdownMenuContent>
          {[[l.addTable, () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), false], [l.addRow, () => editor.chain().focus().addRowAfter().run(), true], [l.deleteRow, () => editor.chain().focus().deleteRow().run(), true], [l.addColumn, () => editor.chain().focus().addColumnAfter().run(), true], [l.deleteColumn, () => editor.chain().focus().deleteColumn().run(), true], [l.deleteTable, () => editor.chain().focus().deleteTable().run(), true]].map(([label, action, needs]) => <DropdownMenuItem key={label as string} disabled={Boolean(needs) && !editor.isActive('table')} onClick={action as () => void}>{label as string}</DropdownMenuItem>)}
        </DropdownMenuContent></DropdownMenu>
        {tool(l.image, ImagePlus, () => imageInput.current?.click())}{editor.isActive('image') && tool(l.deleteImage, Trash2, () => editor.chain().focus().deleteSelection().run())}
        {tool(l.previous, ArrowUp, () => moveBlock(editor, -1))}{tool(l.next, ArrowDown, () => moveBlock(editor, 1))}
        {tool(l.addPage, FilePlus, () => { const page = currentPage(editor); if (page.node) editor.chain().focus().insertContentAt(page.pos + page.node.nodeSize, { type: 'editorPage', content: [{ type: 'paragraph' }] }).run(); })}
        {tool(l.deletePage, Trash2, () => { const page = currentPage(editor); if (page.node && window.confirm(l.pageConfirm)) { if (editor.state.doc.childCount === 1) editor.commands.setContent('<section data-editor-page="true"><p></p></section>'); else editor.chain().focus().deleteRange({ from: page.pos, to: page.pos + page.node.nodeSize }).run(); } })}
        {tool(l.selectAll, Copy, () => editor.chain().focus().selectAll().run())}
        <Button size="sm" variant="ghost" title={l.copy} disabled={editor.state.selection.empty} onMouseDown={e => e.preventDefault()} onClick={() => {
          const { from, to } = editor.state.selection;
          void navigator.clipboard.writeText(editor.state.doc.textBetween(from, to, '\n')).catch(() => toast.error(l.failed));
        }}>{l.copy}</Button>
        {tool(l.zoom + ' −', ZoomOut, () => setZoom(v => Math.max(0.4, v - 0.1)))}<span className="text-xs w-10 text-center">{Math.round(zoom * 100)}%</span>{tool(l.zoom + ' +', ZoomIn, () => setZoom(v => Math.min(2, v + 0.1)))}
      </div>
    </div>
    {notice && <div className="px-4 py-2 text-xs text-muted-foreground border-b bg-muted">{notice}</div>}
    <div className="overflow-auto flex-1 bg-muted p-3 sm:p-6 document-editor" ref={root}>
      <div className="editor-scale" style={{ zoom }}><EditorContent editor={editor} /></div>
    </div>
    <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void addImage(f); e.target.value = ''; }} />
    <Dialog open={!!prepared} onOpenChange={open => { if (!open) setPrepared(null); }}><DialogContent><DialogTitle>{prepared?.filename}</DialogTitle><Button onClick={() => { if (prepared) void deliverFile(prepared.blob, prepared.filename); }}><Download />{l.save}</Button></DialogContent></Dialog>
  </div>;
}
