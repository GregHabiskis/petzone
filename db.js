import 'server-only'

import { createSupabaseClient, testSupabaseConnection as runSupabaseConnectionTest } from './src/lib/supabase-client.js'

function requiredEnvironmentVariable(name) {
  const value = process.env[name]
  if (typeof value === 'string' && value.trim()) return value

  throw new Error(`${name} is required`)
}

const supabase = createSupabaseClient(
  requiredEnvironmentVariable('SUPABASE_URL'),
  requiredEnvironmentVariable('SUPABASE_API_KEY'),
)

export default supabase

export async function testSupabaseConnection() {
  await runSupabaseConnectionTest(supabase)
}
