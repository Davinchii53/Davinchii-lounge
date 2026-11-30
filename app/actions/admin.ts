'use server'

import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '@/lib/supabase/admin-auth'

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceRoleKey) {
    throw new Error('Missing Supabase admin environment configuration')
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

export async function createAdminAccount(formData: FormData) {
  const { error: authCheckError } = await requireAdmin()
  if (authCheckError) {
    return { error: authCheckError }
  }

  const email = formData.get('email') as string
  const password = formData.get('password') as string

  if (!email || !password) {
    return { error: 'Email and password are required' }
  }

  const supabaseAdmin = getAdminClient()

  // 1. Create the user in auth.users with tamper-proof app_metadata
  const { data: userData, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { is_admin: true },
  })

  if (authError) {
    return { error: authError.message }
  }

  if (!userData.user) {
    return { error: 'Failed to create user' }
  }

  // 2. Insert into admin_users table
  const { error: dbError } = await supabaseAdmin
    .from('admin_users')
    .insert({
      id: userData.user.id,
      email: userData.user.email,
    })

  if (dbError) {
    await supabaseAdmin.auth.admin.deleteUser(userData.user.id)
    return { error: dbError.message }
  }

  return { success: true }
}

export async function removeCustomer(customerId: string) {
  const { error: authCheckError } = await requireAdmin()
  if (authCheckError) {
    return { error: authCheckError }
  }

  if (!customerId) return { error: 'Customer ID is required' }

  const supabaseAdmin = getAdminClient()
  const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(customerId)

  if (deleteError) {
    return { error: deleteError.message }
  }

  return { success: true }
}

export async function deleteAdminAccount(adminId: string) {
  const { error: authCheckError, user: caller } = await requireAdmin()
  if (authCheckError || !caller) {
    return { error: authCheckError ?? 'Unauthorized' }
  }

  if (!adminId) return { error: 'Admin ID is required' }

  if (adminId === caller.id) {
    return { error: 'Cannot delete your own admin account' }
  }

  const supabaseAdmin = getAdminClient()
  const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(adminId)

  if (deleteError) {
    return { error: deleteError.message }
  }

  return { success: true }
}
