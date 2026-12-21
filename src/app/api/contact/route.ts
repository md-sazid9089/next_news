import type { NextRequest } from 'next/server';
import { sameOrigin } from '@/admin/server/request';
import { isEmail } from '@/config/contact';
import { types } from '@/lib/websitePages';
import { bucket, hit } from '@/staff/rateLimit';
import { q, tx, txOne } from '@/staff/db';
import { staffConfig } from '@/staff/config';
import { sendSecurityEmail } from '@/staff/email';

const reply = (status: number, result: string) => Response.json({ result }, { status });
const invalid = () => reply(400, 'invalid');

export async function POST(req: NextRequest) {
  if (!sameOrigin(req) || !req.headers.get('content-type')?.startsWith('application/json')) return reply(403, 'invalid');
  if (Number(req.headers.get('content-length')) > 24000) return invalid();
  const raw = await req.text().catch(() => '');
  if (raw.length > 24000) return invalid();
  const input = await new Response(raw).json().catch(() => null);
  if (!input || input.website || !types.includes(input.category)) return invalid();
  const { category } = input;
  const [name, email, subject, message] = ['name','email','subject','message'].map(k =>
    typeof input[k] === 'string' ? input[k].trim() as string : '') as [string,string,string,string];
  if (!name || name.length > 100 || !isEmail(email) || !subject || subject.length > 180 ||
      !message || message.length > 5000 || /[\r\n]/.test(name + subject + email) ||
      raw.includes('\\u0000') || (message.match(/https?:\/\//gi)?.length ?? 0) > 6) return invalid();
  try {
    const ip = process.env.VERCEL ? (req.headers.get('x-vercel-forwarded-for') ?? req.headers.get('x-real-ip')) : null;
    for (const [scope, value, max] of [['ip', ip ?? 'local', 10], ['sender', email.toLowerCase(), 4]] as const) {
      const limit = await hit(bucket('contact-' + scope, value), { max, windowSeconds: 900 });
      if (!limit.allowed) return reply(429, 'limited');
    }
    const values = [name, email.toLowerCase(), category, subject, message];
    const row = await tx(async client => {
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [JSON.stringify(values)]);
      return txOne<{id: string}>(client, `INSERT INTO staff_auth.enquiries(name,email,category,subject,message)
        SELECT $1,$2,$3,$4,$5 WHERE NOT EXISTS (SELECT 1 FROM staff_auth.enquiries
        WHERE created_at > now() - interval '15 minutes' AND (name,email,category,subject,message) = ($1,$2,$3,$4,$5))
        RETURNING id`, values);
    });
    if (!row) return reply(409, 'duplicate');
    const text = [name, email, category, subject, '', message].join('\n');
    const html = '<pre>' + text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;') + '</pre>';
    const config = staffConfig();
    const sent = (config.production || config.email.transport === 'test') && await sendSecurityEmail({
      kind: 'contact', to: 'contact.nextnews@gmail.com', subject: '[The Next News] ' + category + ' — ' + subject, html, text,
    }).catch(() => false);
    await q('UPDATE staff_auth.enquiries SET delivery=$2 WHERE id=$1', [row.id, sent ? 'sent' : 'failed']);
    return reply(sent ? 201 : 202, sent ? 'sent' : 'saved');
  } catch { return reply(503, 'error'); }
}
