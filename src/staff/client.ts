/** Request facts kept for audit and session lists: a masked IP and a coarse browser/OS label, never raw values. */

export function maskIp(ip: string): string {
  if (ip.includes(':')) return ip.split(':').slice(0, 3).join(':') + ':…';
  const parts = ip.split('.');
  return parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.x` : 'unknown';
}

export function shortAgent(agent: string | null | undefined): string {
  if (!agent) return 'Unknown client';
  const browser = /Edg\//.test(agent) ? 'Edge' : /Chrome\//.test(agent) ? 'Chrome' : /Firefox\//.test(agent) ? 'Firefox' : /Safari\//.test(agent) ? 'Safari' : 'Browser';
  const os = /Windows/.test(agent) ? 'Windows' : /Mac OS X/.test(agent) ? 'macOS' : /Android/.test(agent) ? 'Android' : /iPhone|iPad/.test(agent) ? 'iOS' : /Linux/.test(agent) ? 'Linux' : 'Unknown OS';
  return `${browser} on ${os}`;
}

export interface ClientInfo {
  ip: string;
  ipMasked: string;
  agent: string;
}

/** On Vercel the platform sets x-forwarded-for / x-real-ip; elsewhere they are only as trustworthy as the proxy in front. */
export function clientInfo(headers: Headers): ClientInfo {
  const ip = headers.get('x-real-ip') || headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
  return { ip, ipMasked: maskIp(ip), agent: shortAgent(headers.get('user-agent')) };
}
