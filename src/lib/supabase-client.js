import { createClient } from '@supabase/supabase-js'

export function createSupabaseClient(url, apiKey) {
  if (typeof window !== 'undefined') {
    throw new Error('The Supabase server client cannot run in a browser')
  }

  return createClient(url, apiKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  })
}

export async function testSupabaseConnection(client) {
  const { error } = await client.from('categories').select('id').limit(1)

  if (error) {
    throw new Error(`Supabase connection test failed for public.categories: ${error.message}`)
  }
}
