-- auth.users already has an AFTER INSERT trigger for handle_new_user.
-- Both a manually entered code and a link use this same single-use grant.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  invitation text := upper(btrim(NEW.raw_user_meta_data->>'invite_code'));
  generated_nickname text;
BEGIN
  IF nullif(invitation, '') IS NULL OR public.oz_allowed() IS NOT TRUE THEN
    RAISE EXCEPTION 'Invalid or expired invitation';
  END IF;

  -- The row lock serializes competing signups. Profile or role errors roll
  -- back the claim with the account, so a failed signup leaves the link valid.
  UPDATE public.invite_codes
     SET is_used = true, used_by = NEW.id, used_at = clock_timestamp()
   WHERE code = invitation AND NOT is_used AND NOT disabled
     AND (expires_at IS NULL OR expires_at > clock_timestamp());
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or expired invitation';
  END IF;

  generated_nickname := coalesce(nullif(NEW.raw_user_meta_data->>'nickname', ''), public.generate_unique_username());
  INSERT INTO public.profiles (user_id, name, email, invite_code, nickname, full_name, specialization, profession)
  VALUES (
    NEW.id, coalesce(NEW.raw_user_meta_data->>'name', ''), NEW.email, invitation,
    generated_nickname, coalesce(NEW.raw_user_meta_data->>'name', ''),
    string_to_array(NEW.raw_user_meta_data->>'specialization', ','),
    coalesce(NEW.raw_user_meta_data->>'profession', '')
  );
  -- An invitation grants a user account, never a role supplied by the client.
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user'::public.app_role);
  RETURN NEW;
END;
$fn$;
--> statement-breakpoint
-- Older registration pages still call this RPC after signup. They may only
-- acknowledge their own completed invitation, not consume another one.
CREATE OR REPLACE FUNCTION public.use_invite_code(invite_code_value text, used_by_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM used_by_user_id
      OR NOT EXISTS (SELECT 1 FROM public.invite_codes
        WHERE code = upper(btrim(invite_code_value)) AND is_used AND used_by = auth.uid()) THEN
    RAISE EXCEPTION 'Invalid invitation' USING errcode = '42501';
  END IF;
END;
$fn$;
