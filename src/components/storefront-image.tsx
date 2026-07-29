'use client'

import Image, { type ImageProps } from 'next/image'
import { useState } from 'react'
import { FALLBACK_PRODUCT_IMAGE, storefrontImageSrc } from '@/lib/media-url'

type StorefrontImageProps = Omit<ImageProps, 'src' | 'alt'> & {
  src?: string | null
  alt: string
  fallbackSrc?: string
}

export function StorefrontImage({
  src,
  alt,
  fallbackSrc = FALLBACK_PRODUCT_IMAGE,
  onError,
  ...props
}: StorefrontImageProps) {
  const preferred = storefrontImageSrc(src, fallbackSrc)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const resolved = failedSrc === preferred ? fallbackSrc : preferred

  return (
    <Image
      {...props}
      src={resolved}
      alt={alt}
      onError={(event) => {
        if (preferred !== fallbackSrc) setFailedSrc(preferred)
        onError?.(event)
      }}
    />
  )
}
