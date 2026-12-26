import { z } from 'zod';

export const NEXT_ACADEMY_CODE = 'NEXT-BASIC-1-2027';
export const NEXT_ACADEMY_SOURCE = 'next_academy_jogja_2027';
export const NEXT_ACADEMY_CONSENT_VERSION = 'next-academy-2027-v1';
export const NEXT_ACADEMY_CONSENT = 'Saya menyetujui RTI Institute memproses data yang saya berikan di CAMSRTI untuk menindaklanjuti minat saya pada NeXT Academy, termasuk menghubungi saya mengenai program dan proses pendaftaran resmi.';
export const NEXT_ACADEMY_PROFILES = ['Mahasiswa', 'Fresh graduate', 'Profesional', 'Umum'] as const;

export const nextAcademySchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180).transform(value => value.toLowerCase()),
  whatsapp: z.string().trim().max(40).refine(value => !value || /^\+?[0-9][0-9 ()-]{5,38}[0-9]$/.test(value)).optional(),
  organization: z.string().trim().max(160).optional(),
  profile: z.enum(NEXT_ACADEMY_PROFILES),
  city: z.string().trim().min(2).max(100),
  message: z.string().trim().max(500).optional(),
  adult: z.literal(true),
  pdpConsent: z.literal(true),
  website: z.string().max(200).optional(),
}).strict().refine(value => !value.website);

export type NextAcademyInput = z.infer<typeof nextAcademySchema>;
