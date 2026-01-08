import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'JetTon Sports Screener',
  description: 'Sports betting data panel',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  )
}
