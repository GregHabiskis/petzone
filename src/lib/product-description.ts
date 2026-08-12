import { JSDOM } from 'jsdom'
import {
  convertHTMLToLexical,
  convertLexicalToMarkdown,
  convertMarkdownToLexical,
  type LexicalRichTextAdapter,
  type SanitizedServerEditorConfig,
} from '@payloadcms/richtext-lexical'
import type { Payload } from 'payload'

export type ProductLexicalState = Parameters<typeof convertLexicalToMarkdown>[0]['data']

export type ProductDescriptionDOMConstructor = new (html: string) => {
  window: {
    document: Document
  }
}

export type ProductDescriptionConversionOptions = {
  editorConfig: SanitizedServerEditorConfig
  JSDOM?: ProductDescriptionDOMConstructor
}

const DEFAULT_DOM_CONSTRUCTOR = JSDOM as unknown as ProductDescriptionDOMConstructor

const SECTION_HEADINGS = new Set([
  'benefits',
  'directions',
  'feeding guide',
  'feeding instructions',
  'features',
  'how to use',
  'ingredients',
  'key features',
  'key benefits',
  'key ingredients',
  'nutrition',
  'nutritional breakdown',
  'nutritional information',
  'product description',
  'product details',
  'safety information',
  'size',
  'specifications',
  'storage instructions',
  'usage instructions',
])

const ALLOWED_HTML_TAGS = new Set([
  'a', 'b', 'blockquote', 'br', 'code', 'del', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'hr', 'i', 'li', 'ol', 'p', 's', 'strong', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'u', 'ul',
])

const REMOVED_HTML_TAGS = new Set([
  'audio', 'button', 'canvas', 'embed', 'form', 'iframe', 'input', 'object', 'script', 'select', 'style', 'svg',
  'textarea', 'video',
])

const BLOCK_HTML_TAGS = new Set([
  'blockquote', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'li', 'ol', 'p', 'table', 'ul',
])

function escapeHTML(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function normalizedHeading(value: string): string {
  return value.replace(/\s*:\s*$/, '').trim().toLocaleLowerCase('en-US')
}

function headingMarkdown(value: string): string | undefined {
  const trimmed = value.trim()
  const markdownHeading = trimmed.match(/^#{1,6}\s+(.+)$/)
  if (markdownHeading) {
    const text = markdownHeading[1].trim()
    return text ? `## ${text}` : undefined
  }
  const heading = normalizedHeading(trimmed)
  const isKnownHeading = SECTION_HEADINGS.has(heading)
    || /^(?:key|main|important)\s+(?:benefits|details|features|ingredients|information|points)$/.test(heading)
    || /^(?:feeding|storage|usage|safety)\s+(?:guide|information|instructions)$/.test(heading)
  return isKnownHeading ? `## ${trimmed.replace(/\s*:\s*$/, '')}` : undefined
}

function safeLinkURL(value: string): string | undefined {
  const href = value.trim()
  if (!href || /[\u0000-\u001F\u007F]/.test(href)) return undefined
  if (href.startsWith('/') || href.startsWith('#') || href.startsWith('?')) return href
  if (href.startsWith('www.')) return `https://${href}`

  try {
    const url = new URL(href)
    return ['http:', 'https:', 'mailto:', 'tel:', 'ftp:'].includes(url.protocol) ? href : undefined
  } catch {
    return undefined
  }
}

function decodeHTMLEntities(value: string): string {
  const named: Record<string, string> = {
    amp: '&', apos: "'", gt: '>', lt: '<', nbsp: ' ', quot: '"',
  }
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z][a-z\d]+);/gi, (match, entity: string) => {
    const lower = entity.toLocaleLowerCase('en-US')
    if (lower in named) return named[lower]
    if (lower.startsWith('#x')) {
      const code = Number.parseInt(lower.slice(2), 16)
      return Number.isInteger(code) && code >= 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : match
    }
    if (lower.startsWith('#')) {
      const code = Number.parseInt(lower.slice(1), 10)
      return Number.isInteger(code) && code >= 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : match
    }
    return match
  })
}

function decodeJSONEncodedString(value: string): string {
  const trimmed = value.trim()
  if (!trimmed.startsWith('"') || !trimmed.endsWith('"')) return value
  try {
    const decoded = JSON.parse(trimmed) as unknown
    return typeof decoded === 'string' ? decoded : value
  } catch {
    return value
  }
}

/** Decode transport escaping once without repeatedly applying replacements. */
export function decodeProductDescriptionText(value: string): string {
  const decodedJSON = decodeJSONEncodedString(value)
  const source = decodedJSON.replace(/\r\n?/g, '\n')
  let result = ''
  for (let index = 0; index < source.length;) {
    if (source[index] !== '\\') {
      result += source[index]
      index += 1
      continue
    }

    const slashStart = index
    while (source[index] === '\\') index += 1
    const slashCount = index - slashStart
    const escaped = source[index]
    if (escaped === 'n') {
      result += '\n'
      index += 1
      continue
    }
    if (escaped === 'r') {
      index += 1
      while (source[index] === '\\') index += 1
      if (source[index] === 'n') index += 1
      result += '\n'
      continue
    }
    result += String.fromCharCode(92).repeat(slashCount)
  }
  return result
}

function sanitizeMarkdownLinks(value: string): string {
  return value.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+["']([^"']+)["'])?\)/g, (match, text: string, href: string, title?: string) => {
    const safeHref = safeLinkURL(href)
    if (!safeHref) return text
    return `[${text}](${safeHref}${title ? ` "${title.replaceAll('"', '')}"` : ''})`
  })
}

function plainTextToMarkdown(value: string): string | null {
  const source = decodeHTMLEntities(decodeProductDescriptionText(value)).replace(/[ \t]+\n/g, '\n').trim()
  if (!source) return null

  const lines = source.split('\n').map((line) => line.trim())
  const output: string[] = []
  let paragraph: string[] = []

  const flushParagraph = () => {
    if (!paragraph.length) return
    output.push(sanitizeMarkdownLinks(paragraph.join(' ').replace(/[ \t]+/g, ' ').trim()))
    paragraph = []
  }

  for (const line of lines) {
    if (!line) {
      flushParagraph()
      if (output.at(-1) !== '') output.push('')
      continue
    }

    const inlineHeading = line.match(/^([^.!?\d]{2,60}):\s+(.+)$/)
    if (inlineHeading && SECTION_HEADINGS.has(normalizedHeading(inlineHeading[1]))) {
      flushParagraph()
      if (output.length && output.at(-1) !== '') output.push('')
      output.push(`## ${inlineHeading[1].trim()}`)
      paragraph.push(inlineHeading[2].trim())
      continue
    }

    const heading = headingMarkdown(line)
    if (heading) {
      flushParagraph()
      if (output.length && output.at(-1) !== '') output.push('')
      output.push(heading)
      continue
    }

    const unordered = line.match(/^(?:[-*•✓])\s+(.+)$/)
    if (unordered) {
      flushParagraph()
      while (output.at(-1) === '' && /^(?:[-*•✓])\s+/.test(output.at(-2) ?? '')) output.pop()
      if (output.length && output.at(-1) !== '' && !/^(?:[-*•✓])\s+/.test(output.at(-1) ?? '')) output.push('')
      output.push(`- ${sanitizeMarkdownLinks(unordered[1].trim())}`)
      continue
    }

    const ordered = line.match(/^(\d+)[.)]\s+(.+)$/)
    if (ordered) {
      flushParagraph()
      while (output.at(-1) === '' && /^\d+\.\s+/.test(output.at(-2) ?? '')) output.pop()
      if (output.length && output.at(-1) !== '' && !/^\d+\.\s+/.test(output.at(-1) ?? '')) output.push('')
      output.push(`${ordered[1]}. ${sanitizeMarkdownLinks(ordered[2].trim())}`)
      continue
    }

    if (!paragraph.length && output.at(-1)?.match(/^(?:[-*•✓])\s+|^\d+\.\s+/)) output.push('')
    paragraph.push(line)
  }
  flushParagraph()

  return output.join('\n').replace(/\n{3,}/g, '\n\n').trim() || null
}

function serializeSanitizedHTMLNode(node: Node): string {
  if (node.nodeType === 3) return escapeHTML((node.textContent ?? '').replace(/\s+/g, ' '))
  if (node.nodeType !== 1) return ''

  const element = node as Element
  const sourceTag = element.tagName.toLocaleLowerCase()
  if (REMOVED_HTML_TAGS.has(sourceTag)) return ''

  const children = [...element.childNodes].map(serializeSanitizedHTMLNode).join('')
  if (!ALLOWED_HTML_TAGS.has(sourceTag)) return children

  const tag = sourceTag === 'h1' ? 'h2' : sourceTag
  if (tag === 'br' || tag === 'hr') return `<${tag}>`

  const attributes: string[] = []
  if (tag === 'a') {
    const href = safeLinkURL(element.getAttribute('href') ?? '')
    if (!href) return children
    attributes.push(` href="${escapeHTML(href)}"`)
    if (element.getAttribute('target') === '_blank') attributes.push(' target="_blank" rel="noopener noreferrer"')
  }
  if (tag === 'td' || tag === 'th') {
    const colspan = element.getAttribute('colspan')
    const rowspan = element.getAttribute('rowspan')
    if (colspan && /^\d+$/.test(colspan)) attributes.push(` colspan="${colspan}"`)
    if (rowspan && /^\d+$/.test(rowspan)) attributes.push(` rowspan="${rowspan}"`)
  }

  const boundary = BLOCK_HTML_TAGS.has(tag) ? '\n' : ''
  return `${boundary}<${tag}${attributes.join('')}>${children}</${tag}>${boundary}`
}

function sanitizeProductHTML(value: string, DOMConstructor: ProductDescriptionDOMConstructor): string {
  const document = new DOMConstructor(decodeProductDescriptionText(value)).window.document
  const html = [...document.body.childNodes].map(serializeSanitizedHTMLNode).join('')
  return html.replace(/\n{3,}/g, '\n\n').trim()
}

function plainTextFromDOMNode(node: Node): string {
  if (node.nodeType === 3) return node.textContent ?? ''
  if (node.nodeType !== 1) return ''

  const element = node as Element
  const tag = element.tagName.toLocaleLowerCase()
  if (tag === 'br') return '\n'
  const children = [...element.childNodes].map(plainTextFromDOMNode).join('')
  if (tag === 'li') return `\n- ${children}\n`
  return BLOCK_HTML_TAGS.has(tag) ? `\n${children}\n` : children
}

/** Convert imported HTML/text to plain text for Payload textarea fields. */
export function normalizeProductPlainText(value: unknown): string {
  if (typeof value !== 'string') return ''
  const decoded = decodeProductDescriptionText(value)
  if (!decoded.trim()) return ''

  const raw = hasHTML(decoded)
    ? plainTextFromDOMNode(new (DEFAULT_DOM_CONSTRUCTOR)(decoded).window.document.body)
    : decodeHTMLEntities(decoded)
  return raw
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(hasHTML(decoded) ? /\n{2,}/g : /\n{3,}/g, hasHTML(decoded) ? '\n' : '\n\n')
    .trim()
}

export function productPlainTextNeedsNormalization(value: unknown): boolean {
  if (typeof value !== 'string' || !value.trim()) return false
  return value !== normalizeProductPlainText(value)
}

function hasHTML(value: string): boolean {
  return /<!--[\s\S]*?-->|<\/?[a-z][^>]*>/i.test(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

export function isLexicalRichText(value: unknown): value is ProductLexicalState {
  if (!isRecord(value) || !isRecord(value.root) || !Array.isArray(value.root.children)) return false
  return value.root.type === 'root'
}

export function hasLegacyNewlineText(node: unknown): boolean {
  if (!isRecord(node)) return false
  const text = typeof node.text === 'string' ? node.text : undefined
  if (node.type === 'text' && text) {
    return text.includes('\n') || text.includes('\r')
      || (text.includes(String.fromCharCode(92)) && [...text].some((character, index) => character.charCodeAt(0) === 92 && ['n', 'r'].includes(text[index + 1] ?? '')))
  }
  return Array.isArray(node.children) && node.children.some(hasLegacyNewlineText)
}

export function productDescriptionNeedsNormalization(value: unknown): boolean {
  if (typeof value === 'string') return Boolean(decodeProductDescriptionText(value).trim())
  return isLexicalRichText(value) ? hasLegacyNewlineText(value.root) : hasLegacyNewlineText(value)
}

function parseLexicalJSONString(value: string): ProductLexicalState | undefined {
  if (!value.trimStart().startsWith('{')) return undefined
  try {
    const parsed = JSON.parse(value) as unknown
    return isLexicalRichText(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

function convertLexicalSource(value: ProductLexicalState, options: ProductDescriptionConversionOptions): string | null {
  return plainTextToMarkdown(convertLexicalToMarkdown({ data: value, editorConfig: options.editorConfig }))
}

/**
 * Normalize raw WooCommerce/text content into stable Markdown blocks before
 * Payload's official converter creates the persisted Lexical state.
 */
export function normalizeProductDescriptionSource(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const decoded = decodeProductDescriptionText(value)
  if (!decoded.trim()) return null
  return hasHTML(decoded) ? decoded : plainTextToMarkdown(decoded)
}

/** Convert raw or legacy product content into the configured Payload Lexical state. */
export function normalizeProductDescription(value: unknown, options: ProductDescriptionConversionOptions): ProductLexicalState | null {
  if (value == null) return null

  const parsedJSON = typeof value === 'string' ? parseLexicalJSONString(value) : undefined
  const lexical = isLexicalRichText(value) ? value : parsedJSON
  if (lexical && !hasLegacyNewlineText(lexical.root)) return lexical

  if (lexical) {
    const markdown = convertLexicalSource(lexical, options)
    return markdown ? convertMarkdownToLexical({ editorConfig: options.editorConfig, markdown }) : null
  }

  const source = normalizeProductDescriptionSource(value)
  if (!source) return null
  if (hasHTML(source)) {
    const html = sanitizeProductHTML(source, options.JSDOM ?? DEFAULT_DOM_CONSTRUCTOR)
    return html ? convertHTMLToLexical({ editorConfig: options.editorConfig, html, JSDOM: options.JSDOM ?? DEFAULT_DOM_CONSTRUCTOR }) : null
  }
  return convertMarkdownToLexical({ editorConfig: options.editorConfig, markdown: source })
}

export function normalizeProductDescriptionWithPayload(value: unknown, payload: Payload): ProductLexicalState | null {
  return normalizeProductDescription(value, { editorConfig: getPayloadLexicalEditorConfig(payload) })
}

export function getPayloadLexicalEditorConfig(payload: Payload): SanitizedServerEditorConfig {
  const editor = payload.config.editor as LexicalRichTextAdapter | undefined
  if (!editor?.editorConfig) throw new Error('Payload Lexical editor configuration is unavailable')
  return editor.editorConfig
}

export function lexicalTextContent(value: unknown): string {
  if (!isLexicalRichText(value)) return ''
  const text = (node: unknown): string => {
    if (!isRecord(node)) return ''
    if (node.type === 'text') return typeof node.text === 'string' ? node.text : ''
    if (node.type === 'linebreak') return '\n'
    if (!Array.isArray(node.children)) return ''
    const children = node.children.map(text)
    if (node.type === 'list') return children.join('\n')
    if (node.type === 'listitem') return children.join('')
    return children.join('')
  }
  return value.root.children.map((node: unknown) => text(node)).join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

export function lexicalNodeTypes(value: unknown): string[] {
  if (!isLexicalRichText(value)) return []
  const types = new Set<string>()
  const visit = (node: unknown) => {
    if (!isRecord(node)) return
    if (typeof node.type === 'string') types.add(node.type)
    if (Array.isArray(node.children)) node.children.forEach(visit)
  }
  value.root.children.forEach(visit)
  return [...types]
}
