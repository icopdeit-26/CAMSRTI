export const externalIntegrationFlags = [
  'FEATURE_TRAINLIVE_INTEGRATION', 'FEATURE_RTICORE_FINANCE_SYNC',
  'FEATURE_PAYMENT_GATEWAY', 'FEATURE_WHATSAPP_BUSINESS_API', 'FEATURE_CYBER_LAB_REMOTE_PROVISIONER',
] as const;
export function isExternalIntegrationFlag(key: string): boolean {
  const normalized = key.toUpperCase().replace(/^FEATURE_/, '');
  return externalIntegrationFlags.some(flag => flag.replace(/^FEATURE_/, '') === normalized);
}
export function canToggleFeature(key: string, enabled: boolean): boolean {
  return !enabled || !isExternalIntegrationFlag(key);
}
