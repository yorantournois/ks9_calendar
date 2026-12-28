import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/overpass'
import './globals.css'

export const metadata: Metadata = {
  title: 'KS9 Home', description: 'Our shared calendar and to-do list',
  appleWebApp: { capable: true, title: 'KS9 Home', statusBarStyle: 'default' },
  icons: { icon: '/icon-192.png', apple: '/apple-icon.png' },
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#e9eef5' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>
}
