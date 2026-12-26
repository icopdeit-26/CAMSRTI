import type { Metadata } from 'next';
import Link from 'next/link';
import RegistrationForm from './registration-form';

export const metadata: Metadata = {
  title: 'Pra-pendaftaran NeXT Academy Jogja | CAMSRTI',
  description: 'Formulir resmi minat NeXT Academy Basic 1, RTI Institute bersama UAD TC.',
};

export default function NextAcademyRegistrationPage() {
  return (
    <main lang="id" className="min-h-screen bg-[#f4f6f9] text-[#122744]">
      <header className="bg-[#122744] text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-8">
          <Link href="/" className="font-bold tracking-wide">CAMSRTI</Link>
          <a href="https://rtiinstitute.id/next-academy" className="text-sm font-semibold text-[#FFD078] hover:underline">Informasi program RTI Institute</a>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:px-8 sm:py-16 lg:grid-cols-[0.85fr_1.15fr]">
        <div>
          <p className="text-sm font-bold text-amber-800">RTI Institute × UAD TC · Yogyakarta</p>
          <h1 className="mt-3 text-3xl font-bold leading-tight tracking-tight sm:text-5xl">Pra-pendaftaran NeXT Academy</h1>
          <p className="mt-4 text-xl font-semibold">Basic 1 · Dasar Keamanan Siber</p>
          <p className="mt-4 leading-relaxed text-slate-700">Daftarkan minat Anda melalui portal akademik CAMSRTI. Tim akan menyampaikan informasi pembukaan resmi dan ketentuan angkatan perdana.</p>
          <dl className="mt-7 space-y-4 border-y border-slate-300 py-5">
            <div><dt className="text-sm text-slate-600">Rencana pendaftaran resmi</dt><dd className="font-bold">Februari 2027</dd></div>
            <div><dt className="text-sm text-slate-600">Rencana kelas</dt><dd className="font-bold">3–25 April 2027 · Yogyakarta (Hybrid)</dd></div>
            <div><dt className="text-sm text-slate-600">Durasi</dt><dd className="font-bold">40 jam · 8 sesi · 4 akhir pekan</dd></div>
          </dl>
          <p className="mt-5 text-sm leading-relaxed text-slate-600">Jadwal dan biaya menunggu konfirmasi penyelenggara. Pra-pendaftaran tidak menjamin kursi dan tidak meminta pembayaran.</p>
        </div>
        <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-8">
          <h2 className="text-2xl font-bold">Data calon peserta</h2>
          <p className="mb-6 mt-2 text-sm text-slate-600">Khusus calon peserta berusia 18 tahun ke atas. Tanda * berarti wajib.</p>
          <RegistrationForm />
        </div>
      </div>
    </main>
  );
}
