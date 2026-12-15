import type { Metadata } from 'next';
import './globals.css';
import { AdminShell } from '@/components/AdminShell';

export const metadata: Metadata = {
  title: 'Painel Administrativo — Escola de Ballet',
  description: 'Gestão financeira, alunos, medidas, agenda e comunicação da Escola de Ballet.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="bg-slate-50 text-slate-900 antialiased">
        <AdminShell>{children}</AdminShell>
      </body>
    </html>
  );
}
