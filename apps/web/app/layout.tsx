import type { Metadata, Viewport } from 'next'

import { CartProvider } from '../components/cart-provider'
import { SiteFooter } from '../components/site-footer'
import { SiteHeader } from '../components/site-header'
import { TabBar } from '../components/tab-bar'
import { ToastProvider } from '../components/toast'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'OMI', template: '%s | OMI' },
  description: 'Quiet forms for everyday movement. OMI official store.',
}

export const viewport: Viewport = { viewportFit: 'cover' }

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" data-scroll-behavior="smooth">
      <body>
        <CartProvider>
          <ToastProvider>
            <SiteHeader />
            <main>{children}</main>
            <SiteFooter />
            <TabBar />
          </ToastProvider>
        </CartProvider>
      </body>
    </html>
  )
}
