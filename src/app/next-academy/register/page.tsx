import type { Metadata } from 'next';
import Image from 'next/image';
import { AcademyHeader } from '@/components/AcademyHeader';
import RegistrationForm from './registration-form';

export const metadata: Metadata = {
  title: 'Pra-pendaftaran NeXT Academy Jogja | CAMSRTI',
  description: 'Formulir resmi minat NeXT Academy Basic 1, RTI Institute bersama UAD TC.',
};

export default function NextAcademyRegistrationPage() {
  return (
    <div lang="id" className="min-h-screen bg-[#f7f6f2] text-[#17334c]">
      <AcademyHeader />
      <main id="main-content" className="academy-wrap grid items-start gap-9 py-9 sm:py-14 lg:grid-cols-[.92fr_1.08fr] lg:gap-14">
        <div>
          <p className="text-sm font-bold text-amber-800">RTI Institute × UAD TC · Yogyakarta</p>
          <h1 className="academy-editorial mt-4 text-[clamp(2.5rem,5vw,4.25rem)]">Pra-pendaftaran NeXT Academy</h1>
          <p className="mt-4 text-xl font-semibold">Basic 1 · Dasar Keamanan Siber</p>
          <p className="mt-4 leading-relaxed text-slate-700">Daftarkan minat Anda melalui portal akademik CAMSRTI. Tim akan menyampaikan informasi pembukaan resmi dan ketentuan angkatan perdana.</p>
          <dl className="mt-6 grid gap-4 border-y border-[#dedfd9] py-5 sm:grid-cols-2">
            <div><dt className="text-sm text-slate-600">Rencana pendaftaran resmi</dt><dd className="font-bold">Februari 2027</dd></div>
            <div><dt className="text-sm text-slate-600">Rencana kelas</dt><dd className="font-bold">3–25 April 2027 · Yogyakarta (Hybrid)</dd></div>
            <div><dt className="text-sm text-slate-600">Durasi</dt><dd className="font-bold">40 jam · 8 sesi · 4 akhir pekan</dd></div>
          </dl>
          <p className="mt-5 text-sm leading-relaxed text-slate-600">Jadwal dan biaya menunggu konfirmasi penyelenggara. Pra-pendaftaran tidak menjamin kursi dan tidak meminta pembayaran.</p>
          <a href="https://rtiinstitute.id/next-academy" className="academy-link mt-4 inline-block text-sm underline">Informasi program RTI Institute</a>
          <figure className="mt-7 hidden sm:block"><div className="academy-photo aspect-[16/9]"><Image src="/images/academy-detail.webp" alt="Ilustrasi pembelajaran praktis dengan laptop dan catatan" fill unoptimized sizes="(min-width: 1024px) 42vw, 100vw" className="object-cover" /></div><figcaption className="mt-2 text-xs text-[#52616c]">Ilustrasi suasana belajar.</figcaption></figure>
        </div>
        <div className="academy-panel p-5 sm:p-8 lg:p-10">
          <h2 className="text-2xl font-bold">Data calon peserta</h2>
          <p className="mb-6 mt-2 text-sm text-slate-600">Khusus calon peserta berusia 18 tahun ke atas. Tanda * berarti wajib.</p>
          <RegistrationForm />
        </div>
      </main>
    </div>
  );
}
