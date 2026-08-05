GRANT SELECT, INSERT, UPDATE, DELETE ON public.signature_requests TO authenticated;
GRANT ALL ON public.signature_requests TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.signature_audit TO authenticated;
GRANT INSERT ON public.signature_audit TO anon;
GRANT ALL ON public.signature_audit TO service_role;