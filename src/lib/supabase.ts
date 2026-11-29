import { createClient } from '@supabase/supabase-js'

// Estes valores são públicos (a segurança está nas regras RLS da base de dados).
export const supabase = createClient(
  'https://ogwsfvgzwqdkenwuajng.supabase.co',
  'sb_publishable_InZ7vcFRnNkz-MBsNpEdYw_aIQhkVYz',
  { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'hub.supabase' } },
)
