import type { APIRoute } from 'astro';
import { RESEND_API_KEY, ENQUIRY_TO_EMAIL, ENQUIRY_FROM_EMAIL, SATIN_API_URL, ENQUIRY_API_KEY } from 'astro:env/server';
import { PUBLIC_API_URL } from 'astro:env/client';
import { Resend } from 'resend';
import { enquirySchema } from '@/lib/validation';
import { enquiryEmail } from '@/lib/email';

// The only server-rendered route; every page stays static.
export const prerender = false;

const MAX_BYTES = 20_000;

// Rate limiting: nginx `limit_req` on this path (see deploy/nginx), and the API throttles too.

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const makeReference = () => {
  const d = new Date();
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  return `GC-${ymd}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
};

export const POST: APIRoute = async ({ request }) => {
  const type = request.headers.get('content-type') ?? '';
  if (!type.includes('multipart/form-data') && !type.includes('application/x-www-form-urlencoded')) {
    return json({ ok: false, error: 'Unsupported content type' }, 415);
  }
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES) {
    return json({ ok: false, error: 'Submission too large' }, 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ ok: false, error: 'Malformed submission' }, 400);
  }

  // Honeypot filled → pretend success, send nothing.
  if (form.get('website')) return json({ ok: true, reference: makeReference() });

  const parsed = enquirySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'form');
      fieldErrors[key] ??= issue.message;
    }
    return json({ ok: false, error: 'Please check the highlighted fields', fieldErrors }, 422);
  }

  const reference = makeReference();
  const e = parsed.data;
  const { subject, html, text } = enquiryEmail(e, reference, new Date());
  const apiBase = SATIN_API_URL || PUBLIC_API_URL;
  const canSaveToAdmin = Boolean(apiBase && ENQUIRY_API_KEY);
  const canEmail = Boolean(RESEND_API_KEY && ENQUIRY_TO_EMAIL && ENQUIRY_FROM_EMAIL);
  if (!canSaveToAdmin && !canEmail) {
    console.error('[enquiry] neither the Satin API nor email is configured');
    return json({ ok: false, error: 'Enquiries are temporarily unavailable. Please contact us on WhatsApp.' }, 503);
  }

  // 1. Into the admin: creates the customer + an ENQUIRY order and notifies the team.
  let saved = false;
  if (canSaveToAdmin) {
    try {
      const res = await fetch(`${apiBase.replace(/\/$/, '')}/public/enquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-enquiry-key': ENQUIRY_API_KEY! },
        body: JSON.stringify({
          name: e.name, email: e.email, phone: e.phone, location: e.location, category: e.category, occasion: e.occasion,
          description: e.description, design: e.design, eventDate: e.eventDate, budget: e.budget, reference, details: text.slice(0, 6000),
        }),
        signal: AbortSignal.timeout(8000),
      });
      saved = res.ok;
      if (!res.ok) console.error('[enquiry] api error', reference, res.status);
    } catch (err) {
      console.error('[enquiry] api unreachable', reference, (err as Error).name);
    }
  }

  // 2. Email copy to the studio inbox (also the fallback if the API is down).
  let emailed = false;
  if (canEmail) {
    const { error } = await new Resend(RESEND_API_KEY).emails.send({
      from: ENQUIRY_FROM_EMAIL!,
      to: ENQUIRY_TO_EMAIL!,
      replyTo: e.email,
      subject,
      html,
      text,
    });
    emailed = !error;
    // Log only the provider error — never the customer's submission.
    if (error) console.error('[enquiry] resend error', reference, error.name);
  }

  if (!saved && !emailed) {
    return json({ ok: false, error: 'We could not send your enquiry. Please try again or contact us on WhatsApp.' }, 502);
  }

  return json({ ok: true, reference });
};
