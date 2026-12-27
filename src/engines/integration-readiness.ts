export const INTEGRATION_REQUIREMENTS = [
  { target:'trainlive', flag:'FEATURE_TRAINLIVE_INTEGRATION', required:['TRAINLIVE_API_URL','TRAINLIVE_API_TOKEN'] },
  { target:'rticore_finance', flag:'FEATURE_RTICORE_FINANCE_SYNC', required:['RTICORE_FINANCE_API_URL','RTICORE_FINANCE_API_TOKEN'] },
  { target:'payment_gateway', flag:'FEATURE_PAYMENT_GATEWAY', required:['PAYMENT_GATEWAY_WEBHOOK_SECRET','PAYMENT_GATEWAY_API_URL','PAYMENT_GATEWAY_API_TOKEN'] },
  { target:'cyber_range', flag:'FEATURE_CYBER_LAB_REMOTE_PROVISIONER', required:['CYBER_LAB_CONTROL_PLANE_URL','CYBER_LAB_CONTROL_PLANE_TOKEN'] },
  { target:'whatsapp', flag:'FEATURE_WHATSAPP_BUSINESS_API', required:['WHATSAPP_ACCESS_TOKEN','WHATSAPP_PHONE_NUMBER_ID'] },
  { target:'email', flag:'FEATURE_EMAIL_SMTP', required:['SMTP_HOST','SMTP_USER','SMTP_PASSWORD'] },
] as const;

export function evaluateIntegrationReadiness(flags: Readonly<Record<string, boolean>>, env: Readonly<Record<string, string | undefined>>) {
  return INTEGRATION_REQUIREMENTS.map(spec => {
    const missing = spec.required.filter(key => !env[key]?.trim());
    const invalidUrls = spec.required.filter(key => key.endsWith('_URL') && env[key]?.trim() && !isSecureUrl(env[key]!));
    const databaseEnabled = flags[spec.flag] === true;
    const environmentEnabled = env[spec.flag] === 'true';
    const configurationReady = databaseEnabled && environmentEnabled && missing.length === 0 && invalidUrls.length === 0;
    return { target: spec.target, flag: spec.flag, databaseEnabled, environmentEnabled, missing, invalidUrls,
      status: !databaseEnabled || !environmentEnabled ? 'disabled' : configurationReady ? 'configured_unverified' : 'configuration_incomplete' };
  });
}
function isSecureUrl(value: string) {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; } catch { return false; }
}
