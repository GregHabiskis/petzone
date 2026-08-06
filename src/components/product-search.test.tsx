import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { products } from '@/lib/data'
import { ProductSearch } from './product-search'

describe('ProductSearch', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('debounces previews until two characters and limits matching results', () => {
    vi.useFakeTimers()
    render(<ProductSearch products={products} />)
    const input = screen.getByRole('combobox', { name: 'Search products' })
    fireEvent.focus(input)

    fireEvent.change(input, { target: { value: 'c' } })
    act(() => vi.advanceTimersByTime(250))
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    fireEvent.change(input, { target: { value: 'a' } })
    fireEvent.change(input, { target: { value: 'cat' } })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(200))

    expect(screen.getByRole('listbox', { name: 'Product suggestions' })).toBeInTheDocument()
    expect(screen.getAllByRole('option').length).toBeLessThanOrEqual(5)
    expect(screen.getByText('Royal Canin Regular Fit 32 Adult Cat Food')).toBeInTheDocument()
  })

  it('shows empty results for queries matching nothing', () => {
    vi.useFakeTimers()
    render(<ProductSearch products={products} />)
    const input = screen.getByRole('combobox', { name: 'Search products' })
    fireEvent.focus(input)

    fireEvent.change(input, { target: { value: 'zzzzz' } })
    act(() => vi.advanceTimersByTime(200))
    expect(screen.getByText('No products found')).toBeInTheDocument()
  })

  it('shows a loading state and then remote matches for a trimmed query', async () => {
    let resolveResponse!: (response: { ok: boolean; json: () => Promise<{ products: unknown[] }> }) => void
    const response = new Promise<{ ok: boolean; json: () => Promise<{ products: unknown[] }> }>((resolve) => { resolveResponse = resolve })
    const fetchMock = vi.fn().mockReturnValue(response)
    vi.stubGlobal('fetch', fetchMock)
    render(<ProductSearch />)
    const input = screen.getByRole('combobox', { name: 'Search products' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '  Cat Food  ' } })

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(screen.getByRole('status')).toHaveTextContent('Searching products...')
    resolveResponse({
      ok: true,
      json: async () => ({ products: [{ id: 'remote-1', slug: 'cat-food', name: 'Cat Food', brand: 'Brand', category: 'Cat', price: 500, image: '/cat.jpg' }] }),
    })
    await screen.findByRole('listbox')
    expect(fetchMock).toHaveBeenCalledWith('/api/store/search?q=Cat%20Food', expect.objectContaining({ credentials: 'omit' }))
    expect(screen.getByText('Cat Food')).toBeInTheDocument()
  })

  it('shows an error state instead of an empty state when remote search fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network failure')))
    render(<ProductSearch />)
    const input = screen.getByRole('combobox', { name: 'Search products' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'cat' } })

    await screen.findByRole('alert')
    expect(screen.getByRole('alert')).toHaveTextContent('Search is temporarily unavailable. Please try again.')
    expect(screen.queryByText('No products found')).not.toBeInTheDocument()
  })

  it('shows the empty state only after a successful remote zero-result response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ products: [] }) }))
    render(<ProductSearch />)
    const input = screen.getByRole('combobox', { name: 'Search products' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'zzzzz' } })

    await screen.findByText('No products found')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('supports arrow selection, Enter navigation, Escape, and normal search submission', () => {
    vi.useFakeTimers()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    render(<ProductSearch products={products} />)
    const form = screen.getByRole('search')
    const input = screen.getByRole('combobox', { name: 'Search products' })
    fireEvent.focus(input)

    fireEvent.change(input, { target: { value: 'cat' } })
    act(() => vi.advanceTimersByTime(200))
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(input).toHaveAttribute('aria-activedescendant', 'product-search-option-royal-canin-fit')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(click).toHaveBeenCalledOnce()

    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    fireEvent.change(input, { target: { value: 'dog treats' } })
    const submit = new Event('submit', { bubbles: true, cancelable: true })
    form.dispatchEvent(submit)
    expect(submit.defaultPrevented).toBe(false)
    expect(form).toHaveAttribute('action', '/shop')
    expect(input).toHaveAttribute('name', 'q')
    click.mockRestore()
  })
})
