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
      <body className="min-h-screen antialiased bg-[#f7f6f2] text-[#17334c]">
        {children}
      </body>
    </html>
  );
}
