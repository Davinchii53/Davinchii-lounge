import { createClient } from '@/lib/supabase/server'

export async function requireAdmin(options: { requireMfa?: boolean } = { requireMfa: true }) {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: 'Unauthorized: authentication required' as const, user: null }
  }

  if (user.app_metadata?.is_admin !== true) {
    return { error: 'Forbidden: admin privileges required' as const, user: null }
  }

  const { data: adminRecord, error: adminError } = await supabase
    .from('admin_users')
    .select('id')
    .eq('id', user.id)
    .maybeSingle()

  if (adminError || !adminRecord) {
    return { error: 'Forbidden: admin record not found' as const, user: null }
  }

  if (options.requireMfa !== false) {
    const { data: mfaData, error: mfaError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (mfaError || !mfaData || mfaData.currentLevel !== 'aal2') {
      return { error: 'Forbidden: 2FA verification required' as const, user: null }
    }
  }

  return { error: null, user }
}
