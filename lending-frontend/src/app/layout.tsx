import type { Metadata } from 'next';
import './globals.css';
import { AppHeader } from '@/components/app-header';

export const metadata: Metadata = {
  title: 'Lending Process - Camunda 8',
  description: 'Loan application workflow managed by Camunda 8',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-gray-50 min-h-screen">
        <AppHeader />
        {children}
      </body>
    </html>
  );
}
