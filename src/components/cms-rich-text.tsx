import { RichText } from '@payloadcms/richtext-lexical/react'

type RichTextData = React.ComponentProps<typeof RichText>['data']

export function CMSRichText({ data, lang }: { data: unknown; lang?: string }) {
  if (!data) return null
  return <div lang={lang}><RichText data={data as RichTextData} disableContainer /></div>
}
