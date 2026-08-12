import { RichText } from '@payloadcms/richtext-lexical/react'
import { logPayloadDiagnostic } from '@/lib/payload-diagnostics'

type RichTextData = React.ComponentProps<typeof RichText>['data']

export function CMSRichText({ data, lang, className }: { data: unknown; lang?: string; className?: string }) {
  if (!data) return null
  if (!isRichTextData(data)) {
    logPayloadDiagnostic({ event: 'payload-content-invalid', operation: 'CMSRichText', field: 'richText' }, new Error('Expected Lexical rich-text data'))
    return null
  }
  return <div className={['cms-rich-text-content', className].filter(Boolean).join(' ')} lang={lang}><RichText data={data as RichTextData} disableContainer /></div>
}

function isRichTextData(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const root = (value as { root?: unknown }).root
  return Boolean(root && typeof root === 'object' && !Array.isArray(root) && Array.isArray((root as { children?: unknown }).children))
}
