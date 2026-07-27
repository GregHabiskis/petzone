import { utilityMetadata } from '@/lib/metadata'

export const metadata = utilityMetadata('Cart')

export default function CartLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children
}
