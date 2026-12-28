import type { MetadataRoute } from 'next'
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'KS9 Home', short_name: 'KS9 Home', description: 'Our shared calendar and to-do list', start_url: '/', display: 'standalone',
    background_color: '#e9eef5', theme_color: '#e9eef5',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
