try {
  const { createSupabaseClient, testSupabaseConnection } = await import('../src/lib/supabase-client.js')
  const requiredEnvironmentVariable = (name) => {
    const value = process.env[name]
    if (typeof value === 'string' && value.trim()) return value

    throw new Error(`${name} is required`)
  }

  await testSupabaseConnection(
    createSupabaseClient(
      requiredEnvironmentVariable('SUPABASE_URL'),
      requiredEnvironmentVariable('SUPABASE_API_KEY'),
    ),
  )
  console.log('Supabase connection succeeded: public.categories')
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Supabase connection test failed')
  process.exitCode = 1
}
