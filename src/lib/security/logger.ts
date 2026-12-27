const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'mfasecret',
  'bankaccountnumber',
  'taxidnpwp',
  'token',
  'tokenhash',
  'ephemeraltoken',
  'ephemeraltokenhash',
  'authorization',
  'cookie',
  'secret',
  'sessionsecret',
  'totpcode',
  'mfacode',
  'newcode',
  'newsecret',
  'recoverycode',
  'recoverycodes',
  'resetToken'.toLowerCase(),
  'setcookie',
  'databaseurl',
  'camsmigrationdatabaseurl',
  'camsauditreaderdatabaseurl',
]);

export function redactSensitiveData(input: unknown): unknown {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) return input.map(redactSensitiveData);
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase().replace(/[^a-z0-9]/g, ''))) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactSensitiveData(val);
      }
    }
    return out;
  }
  return input;
}

export function logEvent(
  level: 'info' | 'warn' | 'error',
  message: string,
  meta?: Record<string, unknown>
): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(meta ? { meta: redactSensitiveData(meta) } : {}),
  };
  if (level === 'error') {
    console.error(JSON.stringify(payload));
  } else if (level === 'warn') {
    console.warn(JSON.stringify(payload));
  } else if (process.env.NODE_ENV !== 'test') {
    console.log(JSON.stringify(payload));
  }
}
