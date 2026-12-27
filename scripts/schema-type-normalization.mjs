// Normalize only PostgreSQL aliases with equivalent meanings.
export const normalizePgType = value => String(value).toLowerCase()
  .replace(/\s+/g, '')
  .replace(/^varchar(?=\(|$)/, 'charactervarying')
  .replace(/^timestamptz(?=\(|$)/, 'timestampwithtimezone')
  .replace(/^bool$/, 'boolean');
