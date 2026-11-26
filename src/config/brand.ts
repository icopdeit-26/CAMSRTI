export interface BrandConfig {
  name: string;
  shortName: string;
  owner: string;
  domain: string;
  tagline: string;
  colors: {
    deepPurple: string;
    midnightNavy: string;
    cyberViolet: string;
    orangeGold: string;
    silverGrey: string;
    softBackground: string;
    white: string;
  };
}

export const brandConfig: BrandConfig = {
  name: 'RTI CyberAcademy',
  shortName: 'RTI CAMS',
  owner: 'RTI Institute',
  domain: process.env.APP_DOMAIN ?? 'academy.rtiinstitute.id',
  tagline: 'National Enterprise Cybersecurity Academy Ecosystem',
  colors: {
    deepPurple: '#2B124C',
    midnightNavy: '#111827',
    cyberViolet: '#7047EB',
    orangeGold: '#F2A640',
    silverGrey: '#C0C0C0',
    softBackground: '#F8FAFC',
    white: '#FFFFFF',
  },
};
