import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@payloadcms/richtext-lexical/react', () => ({
  RichText: () => <div data-testid="rich-text" />,
}))

import { CMSRichText } from './cms-rich-text'

describe('CMSRichText', () => {
  it('keeps rich text in the shared scoped typography wrapper', () => {
    render(<CMSRichText data={{ root: { children: [] } }} lang="bn" />)
    expect(screen.getByTestId('rich-text').parentElement).toHaveClass('cms-rich-text-content')
    expect(screen.getByTestId('rich-text').parentElement).toHaveAttribute('lang', 'bn')
  })
})
