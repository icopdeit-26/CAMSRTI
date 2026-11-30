import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { SignJWT, jwtVerify } from 'jose';
import * as OTPAuth from 'otpauth';
import {isHostingerBusiness, assertHostingerEnvironment} from '@/config/hosting';

export const SESSION_COOKIE_NAME = 'rti_cams_session';

export interface SessionPayload {
  sub: string; // userId
  email: string;
  fullName: string;
  tenantId: string;
  tenantSlug: string;
  isHeadquarters: boolean;
  roleCode: string;
  portalKey: string;
  isPrivileged: boolean;
  canApproveFinance: boolean;
  approvalAuthorityLimit: string;
  mfaVerified: boolean;
  permissions: string[];
  sessionId: string;
}

function getSecretKey(): Uint8Array {
  if(isHostingerBusiness()) assertHostingerEnvironment();
  if (process.env.NODE_ENV === 'production' && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
    throw new Error('Production SESSION_SECRET must be configured.');
  }
  const secret =
    process.env.SESSION_SECRET ??
    'rti-cams-dev-only-secret-change-in-production-min-32-chars!!';
  return new TextEncoder().encode(secret);
}

export function validBcryptPasswordLength(password: string): boolean {
  return password.length > 0 && Buffer.byteLength(password, 'utf8') <= 72;
}

export async function hashPassword(password: string): Promise<string> {
  if (!validBcryptPasswordLength(password)) throw new Error('Password exceeds supported bcrypt input length or is empty');
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!validBcryptPasswordLength(password)) return false;
  try { return await bcrypt.compare(password, hash); } catch { return false; }
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function sessionTtlSeconds(raw = process.env.SESSION_TTL_HOURS ?? '8'): number {
  if (!/^(?:[1-9]|1[0-2])$/.test(raw)) throw new Error('Invalid session lifetime');
  return Number(raw) * 3600;
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  const ttlSeconds = sessionTtlSeconds();
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), { algorithms: ['HS256'], requiredClaims: ['sub', 'iat', 'exp'] });
    if (!payload.sub || !payload.tenantId || !payload.roleCode) {
      return null;
    }
    return {
      sub: String(payload.sub),
      email: String(payload.email),
      fullName: String(payload.fullName),
      tenantId: String(payload.tenantId),
      tenantSlug: String(payload.tenantSlug),
      isHeadquarters: Boolean(payload.isHeadquarters),
      roleCode: String(payload.roleCode),
      portalKey: String(payload.portalKey),
      isPrivileged: Boolean(payload.isPrivileged),
      canApproveFinance: Boolean(payload.canApproveFinance),
      approvalAuthorityLimit: String(payload.approvalAuthorityLimit ?? '0.00'),
      mfaVerified: Boolean(payload.mfaVerified),
      permissions: Array.isArray(payload.permissions)
        ? payload.permissions.map(String)
        : [],
      sessionId: String(payload.sessionId ?? ''),
    };
  } catch {
    return null;
  }
}

export function generateTotpSecret(email: string): { secret: string; uri: string } {
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: process.env.MFA_ISSUER ?? 'RTI CyberAcademy',
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });
  return { secret: secret.base32, uri: totp.toString() };
}

export function verifyTotpCode(secretBase32: string, code: string): boolean {
  if (!/^[0-9]{6}$/.test(code) || !/^[A-Z2-7]{16,128}$/i.test(secretBase32)) return false;
  try {
    const totp = new OTPAuth.TOTP({
      issuer: process.env.MFA_ISSUER ?? 'RTI CyberAcademy',
      algorithm: 'SHA1', digits: 6, period: 30,
      secret: OTPAuth.Secret.fromBase32(secretBase32),
    });
    return totp.validate({ token: code, window: 1 }) !== null;
  } catch { return false; }
}

export function generateCurrentTotpCode(secretBase32: string): string {
  const totp = new OTPAuth.TOTP({
    issuer: process.env.MFA_ISSUER ?? 'RTI CyberAcademy',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
  return totp.generate();
}

// Simple sliding-window in-memory rate limiter for API protection
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  key: string,
  maxRequests = Number(process.env.RATE_LIMIT_MAX_REQUESTS ?? '120'),
  windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS ?? '60000')
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const entry = rateLimitStore.get(key);
  if (!entry || now > entry.resetAt) {
    const resetAt = now + windowMs;
    rateLimitStore.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: maxRequests - 1, resetAt };
  }
  if (entry.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }
  entry.count += 1;
  return { allowed: true, remaining: maxRequests - entry.count, resetAt: entry.resetAt };
}
