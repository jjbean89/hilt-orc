import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'HILT - AI Agent Orchestration',
  description: 'AI Agent Orchestration Dashboard',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  )
}
