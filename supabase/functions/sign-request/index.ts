import { canOperate } from '../_shared/access.ts';
// Public, token-scoped signing. The owner still needs a session to create requests.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'GET' && req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const ip = req.headers.get('x-forwarded-for') ?? '';
  const ua = req.headers.get('user-agent') ?? '';

  try {
    const body = req.method === 'POST' ? await req.json().catch(() => null) : null;
    const token = req.method === 'GET' ? new URL(req.url).searchParams.get('token') : body?.token;
    if (typeof token !== 'string' || !token || token.length > 256) return json({ error: 'bad_request' }, 400);

    const { data: row, error } = await supabase
      .from('signature_requests').select('*').eq('token', token).maybeSingle();
    if (error) return json({ error: 'lookup_failed' }, 500);
    if (!row || !['signed', 'sent', 'expired'].includes(row.status)) return json({ error: 'not_found' }, 404);

    // A service-role client bypasses RLS. Recheck the owner and global rules before serving a public link.
    const check = await supabase.rpc('oz_signing_access', { p_owner: row.owner_id });
    const allowed = check.error?.code === 'PGRST202'
      ? await canOperate(null) && await canOperate(row.owner_id)
      : !check.error && check.data === true;
    if (!allowed) return json({ error: 'access' }, 403);
    const remaining = row.expires_at ? Date.parse(row.expires_at) - Date.now() : Infinity;
    if (row.status === 'expired' || remaining <= 0) return json({ error: 'expired' }, 410);

    const completed = row.status === 'signed';
    const storage = supabase.storage.from('documents');
    if (req.method === 'GET') {
      const path = completed ? row.signed_file_path : row.original_file_path;
      // Never issue a service-role URL outside the owner's signing folder.
      if (typeof path !== 'string' || !path.startsWith(`${row.owner_id}/sign/`) ||
          !/^[\w-]+\.pdf$/.test(path.slice(`${row.owner_id}/sign/`.length))) {
        return json({ error: 'document_unavailable' }, 404);
      }
      const ttl = Math.min(3600, Math.ceil(remaining / 1000));
      const { data: file, error: fileError } = await storage.createSignedUrl(path, ttl);
      if (fileError || !file?.signedUrl) return json({ error: 'document_unavailable' }, 502);

      if (!completed && !row.opened_at) {
        const { data: opened } = await supabase.from('signature_requests')
          .update({ opened_at: new Date().toISOString(), signer_ip: ip, signer_ua: ua })
          .eq('id', row.id).eq('status', 'sent').is('opened_at', null).select('id').maybeSingle();
        if (opened) await supabase.from('signature_audit').insert({ request_id: row.id, event: 'opened', ip, user_agent: ua });
      }

      return json({
        id: row.id, title: row.title, pageCount: row.page_count, fileSize: row.file_size,
        fields: completed ? [] : row.fields, status: row.status, expiresAt: row.expires_at,
        createdAt: row.created_at, signedAt: row.signed_at, pdfUrl: file.signedUrl,
      });
    }

    if (completed) return json({ error: 'already_signed' }, 409);
    const { signedPdfBase64, signerName } = body;
    if (typeof signedPdfBase64 !== 'string' || !signedPdfBase64.startsWith('JVBERi0') ||
        typeof signerName !== 'string' || !signerName.trim()) return json({ error: 'bad_request' }, 400);

    let bin: Uint8Array;
    try {
      const raw = atob(signedPdfBase64);
      bin = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
    } catch {
      return json({ error: 'bad_request' }, 400);
    }

    // Concurrent submissions must never overwrite each other's files. Only
    // the first conditional update can attach its upload to this request.
    const path = `${row.owner_id}/sign/signed_${row.id}_${crypto.randomUUID()}.pdf`;
    const { error: upErr } = await storage.upload(path, bin, { contentType: 'application/pdf', upsert: false });
    if (upErr) return json({ error: 'upload_failed' }, 500);

    const signedAt = new Date().toISOString();
    const { data: saved, error: saveError } = await supabase.from('signature_requests').update({
      signed_file_path: path, status: 'signed', signed_at: signedAt,
      signer_name: signerName.trim(), signer_ip: ip, signer_ua: ua,
    }).eq('id', row.id).eq('token', token).eq('status', 'sent')
      .or(`expires_at.is.null,expires_at.gt.${signedAt}`).select('id').maybeSingle();

    if (saveError || !saved) {
      // A transport failure can hide a committed update. Check before cleanup.
      const { data: current, error: lookupError } = await supabase.from('signature_requests')
        .select('status, signed_file_path, expires_at').eq('id', row.id).maybeSingle();
      if (lookupError) return json({ error: 'save_failed' }, 500);
      if (current?.signed_file_path !== path || current.status !== 'signed') {
        await storage.remove([path]);
        if (current?.status === 'signed') return json({ error: 'already_signed' }, 409);
        if (current?.expires_at && Date.parse(current.expires_at) <= Date.now()) return json({ error: 'expired' }, 410);
        return json({ error: 'save_failed' }, 500);
      }
    }

    await supabase.from('signature_audit').insert({
      request_id: row.id, event: 'signed', ip, user_agent: ua, metadata: { signer_name: signerName.trim() },
    });
    return json({ ok: true, signatureId: row.id, signedAt });
  } catch {
    return json({ error: 'server_error' }, 500);
  }
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
