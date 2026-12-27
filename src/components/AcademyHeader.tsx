import Link from 'next/link';
import Image from 'next/image';
import { Menu, ArrowUpRight } from 'lucide-react';

export const academyNavigation = [
  { href: '/programs', label: 'Programs & Pathways' },
  { href: '/next-academy/register', label: 'NeXT Academy' },
  { href: '/register', label: 'Register & Consult' },
  { href: '/verify', label: 'Verify Certificate' },
];

export function AcademyBrand() {
  return (
    <Link href="/" aria-label="RTI Institute CyberAcademy home" className="flex shrink-0 items-center gap-2.5 rounded-md">
      <Image src="/rti-institute-logo.webp" alt="" width={64} height={78} className="h-10 w-auto sm:h-12" unoptimized />
      <span className="block leading-tight">
        <span className="block whitespace-nowrap text-[11px] font-extrabold tracking-tight text-[#17334c] sm:text-[13px]">RTI INSTITUTE</span>
        <span className="block whitespace-nowrap text-sm font-semibold tracking-tight text-[#17334c] sm:text-base">CyberAcademy</span>
      </span>
    </Link>
  );
}

export function AcademyHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-[#dedfd9] bg-[#f7f6f2]">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2">Skip to content</a>
      <div className="academy-wrap flex min-h-[72px] items-center justify-between gap-3">
        <AcademyBrand />
        <nav aria-label="Main navigation" className="hidden items-center gap-6 text-sm font-medium text-[#344e60] xl:flex">
          {academyNavigation.map(item => <Link key={item.href} href={item.href} className="rounded hover:text-[#8a5919]">{item.label}</Link>)}
        </nav>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link href="/login" className="academy-button academy-button-primary !min-h-10 !px-3 sm:!px-5"><span>Sign In</span><ArrowUpRight aria-hidden="true" className="hidden h-4 w-4 sm:block" /></Link>
          <details className="relative xl:hidden">
            <summary aria-label="Open navigation menu" className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full border border-[#bdc8cb] text-[#17334c] hover:bg-white [&::-webkit-details-marker]:hidden"><Menu aria-hidden="true" className="h-5 w-5" /></summary>
            <nav aria-label="Mobile navigation" className="academy-mobile-menu absolute right-0 top-full mt-3 rounded-2xl border border-[#dedfd9] bg-white p-2">
              {academyNavigation.map(item => <Link key={item.href} href={item.href} className="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-[#17334c] hover:bg-[#f0f2ef]">{item.label}</Link>)}
              <Link href="/login" className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-[#17334c] hover:bg-[#f0f2ef]">Enterprise Portals</Link>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
