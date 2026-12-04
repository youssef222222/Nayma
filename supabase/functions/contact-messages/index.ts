import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const resendKey = Deno.env.get('RESEND_API_KEY');
const fromEmail = Deno.env.get('CONTACT_FROM_EMAIL') ?? 'Nayma Support <onboarding@resend.dev>';
const admin = createClient(supabaseUrl, serviceKey);

function response(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

function validText(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>\"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#039;' })[character] ?? character);
}

async function sendEmail(to: string, subject: string, html: string) {
  if (!resendKey) return false;
  const result = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: fromEmail, to: [to], subject, html }),
  });
  return result.ok;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const body = await req.json();
    if (body.action === 'submit') {
      const { name, email, subject, message } = body;
      if (!validText(name, 2, 120) || !validText(email, 5, 320) || !validText(subject, 2, 160) || !validText(message, 10, 5000)) return response({ error: 'Invalid message' }, 400);
      const { data, error } = await admin.from('contact_messages').insert({ name: name.trim(), email: email.trim().toLowerCase(), subject: subject.trim(), message: message.trim() }).select('id').single();
      if (error) return response({ error: 'Could not save message' }, 500);
      const emailSent = await sendEmail(email.trim(), 'Nous avons bien reçu votre message — Nayma', `<p>Bonjour ${escapeHtml(name.trim())},</p><p>Merci d’avoir écrit à Nayma. Votre message a bien été reçu par notre équipe.</p><p>Nous reviendrons vers vous dès que possible.</p><p>À bientôt,<br>L’équipe Nayma</p>`);
      return response({ id: data.id, emailSent });
    }

    if (body.action === 'reply') {
      const token = req.headers.get('Authorization')?.replace('Bearer ', '');
      if (!token) return response({ error: 'Unauthorized' }, 401);
      const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY') ?? '', { global: { headers: { Authorization: `Bearer ${token}` } } });
      const { data: userData } = await userClient.auth.getUser();
      if (!userData.user) return response({ error: 'Unauthorized' }, 401);
      const { data: staff } = await admin.from('profiles').select('is_staff').eq('id', userData.user.id).maybeSingle();
      if (!staff?.is_staff) return response({ error: 'Unauthorized' }, 403);
      const { messageId, reply } = body;
      if (!validText(messageId, 1, 80) || !validText(reply, 1, 5000)) return response({ error: 'Invalid reply' }, 400);
      const { data: message, error: messageError } = await admin.from('contact_messages').select('email, name').eq('id', messageId).maybeSingle();
      if (messageError || !message) return response({ error: 'Message not found' }, 404);
      const { error: updateError } = await admin.from('contact_messages').update({ reply: reply.trim(), status: 'resolved', replied_at: new Date().toISOString(), replied_by: userData.user.id }).eq('id', messageId);
      if (updateError) return response({ error: 'Could not save reply' }, 500);
      const emailSent = await sendEmail(message.email, 'Réponse de l’équipe Nayma', `<p>Bonjour ${escapeHtml(message.name)},</p><p>${escapeHtml(reply.trim()).replace(/\n/g, '<br />')}</p><p>À bientôt,<br>L’équipe Nayma</p>`);
      return response({ emailSent });
    }

    return response({ error: 'Invalid action' }, 400);
  } catch (error) {
    console.error('contact-messages failed', error);
    return response({ error: 'Request could not be completed' }, 500);
  }
});

