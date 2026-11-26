import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'RTI CyberAcademy — National Enterprise Cybersecurity Academy Ecosystem',
  description:
    'RTI CyberAcademy (RTI CAMS) by RTI Institute: Offensive Security, Defensive Security, IT Governance, Cyber Range Labs, Faculty Management, and Enterprise Academy Operations.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased bg-[#F8FAFC] text-[#111827]">
        {children}
      </body>
    </html>
  );
}
