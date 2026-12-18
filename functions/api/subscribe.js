// Cloudflare Pages Function: POST /api/subscribe
// Environment variables (Cloudflare Pages > Settings > Environment variables):
//   EO_API_KEY      EmailOctopus API key (create at https://api.emailoctopus.com/developer/api-keys/create)
//   EO_LIST_ID      ID of your EmailOctopus list
//   ALLOWED_ORIGIN  (optional but recommended) e.g. https://yourdomain.com

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
  });

export async function onRequestPost({ request, env }) {
  if (env.ALLOWED_ORIGIN && request.headers.get('origin') !== env.ALLOWED_ORIGIN) {
    return json({ error: 'forbidden' }, 403);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }

  // Honeypot: real users never fill this field. Bots get a fake success and nothing is stored.
  if (body.company) return json({ ok: true, status: 'pending' });

  const email = String(body.email || '').trim().toLowerCase();
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
  if (!valid || body.consent !== true) return json({ error: 'invalid' }, 400);

  if (!env.EO_API_KEY || !env.EO_LIST_ID) return json({ error: 'not_configured' }, 500);

  // EmailOctopus v2 API: create or update a contact.
  // "status" is omitted on purpose, so the list's own double opt-in setting decides
  // whether the contact starts as pending (confirmation email) or subscribed.
  const res = await fetch(
    `https://api.emailoctopus.com/lists/${encodeURIComponent(env.EO_LIST_ID)}/contacts`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${env.EO_API_KEY}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify({ email_address: email })
    }
  );

  if (!res.ok) return json({ error: 'upstream' }, 502);

  const data = await res.json().catch(() => ({}));
  return json({ ok: true, status: data.status || 'pending' });
}
