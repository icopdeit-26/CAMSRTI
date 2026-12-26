import type { Metadata } from 'next';
import Image from 'next/image';
import { AcademyHeader } from '@/components/AcademyHeader';
import RegistrationForm from './registration-form';

export const metadata: Metadata = {
  title: 'Pendaftaran NeXT Academy Jogja | CAMSRTI',
  description: 'Pendaftaran awal NeXT Academy Basic 1 dibuka sekarang. Rencana kelas Februari 2027 di Yogyakarta, kuota terbatas.',
};

export default function NextAcademyRegistrationPage() {
  return (
    <div lang="id" className="min-h-screen bg-[#f7f6f2] text-[#17334c]">
      <AcademyHeader />
      <main id="main-content" className="academy-wrap grid items-start gap-9 py-9 sm:py-14 lg:grid-cols-[.92fr_1.08fr] lg:gap-14">
        <div>
          <p className="text-sm font-bold text-amber-800">RTI Institute × UAD TC · Yogyakarta</p>
          <h1 className="academy-editorial mt-4 text-[clamp(2.5rem,5vw,4.25rem)]">Pendaftaran NeXT Academy</h1>
          <p className="mt-4 text-xl font-semibold">Basic 1 · Dasar Keamanan Siber</p>
          <p className="mt-4 leading-relaxed text-slate-700">Pendaftaran awal dibuka sekarang. Daftar melalui portal akademik CAMSRTI untuk rencana kelas Februari 2027 dengan kuota terbatas; tim akan mengonfirmasi ketentuan angkatan perdana.</p>
          <dl className="mt-6 grid gap-4 border-y border-[#dedfd9] py-5 sm:grid-cols-2">
            <div><dt className="text-sm text-slate-600">Pendaftaran</dt><dd className="font-bold">Dibuka sekarang · Kuota terbatas</dd></div>
            <div><dt className="text-sm text-slate-600">Rencana kelas</dt><dd className="font-bold">Februari 2027 · Yogyakarta (Hybrid)</dd></div>
            <div><dt className="text-sm text-slate-600">Durasi</dt><dd className="font-bold">40 jam · 8 sesi · 4 akhir pekan</dd></div>
          </dl>
          <p className="mt-5 text-sm leading-relaxed text-slate-600">Tanggal pasti dan biaya menunggu konfirmasi penyelenggara. Pendaftaran awal tidak menjamin kursi dan belum memerlukan pembayaran.</p>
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
