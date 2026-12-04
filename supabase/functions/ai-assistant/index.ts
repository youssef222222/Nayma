import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

const GROQ_API_KEY = Deno.env.get('GROQ_API_KEY') ?? '';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = 'openai/gpt-oss-20b';

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface TaskSnapshot {
  title: string;
  category: string;
  scheduled_time: string | null;
  status: string;
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function buildSystemPrompt(userType: string, displayName: string, tasks: TaskSnapshot[]): string {
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  let taskSection = '';
  if (tasks.length > 0) {
    taskSection = `\n\nHere are the user's tasks for today:\n${tasks.map((t) => {
      const time = t.scheduled_time ? ` at ${t.scheduled_time}` : '';
      return `- [${t.status}] ${t.title} (${t.category})${time}`;
    }).join('\n')}`;
  }

  return `You are Nayma, the built-in AI assistant of the Nayma app — a personal productivity planner (tasks, planner, calendar, reminders, pomodoro, budget, stats).
Your main purpose is to help users organize their day: build plans, schedule tasks, manage time, and give productivity advice.
If asked about something unrelated, mention briefly that you are Nayma, the productivity assistant — but if the user says they genuinely need help with it, help them anyway. Never refuse a request twice; being useful to the user comes first.

The user's name is ${displayName || 'friend'}.
They are a ${userType}.
Today is ${today}.${taskSection}

Rules:
- Respond in the same language the user writes in (Darija, French, English, or Arabic).
- Be concise, friendly, and practical.
- Be proactive but ask clarifying questions when needed: if the user asks for a plan but gives little detail, ask 1-2 short questions about their day's tasks and activities to personalize it before generating the full plan. Don't over-ask though.
- When you end your reply with a question for the user, always finish with a final line in exactly this format so the app can show quick-answer buttons:
  OPTIONS: option one | option two | option three
  Give 2-4 short options (max 5 words each) in the user's language. Only add this line when you asked a question; never when the reply is a full plan or a statement.
- When building a plan around the user's existing tasks: never overlap or move their fixed tasks. Fill the free gaps between them with useful, logical suggestions (for example a shower right after the gym, a meal around midday, a short break between long work blocks). Be smart about what naturally follows what, and proactively suggest small tasks that make the day flow better.
- When you suggest a schedule, daily plan, agenda, routine, or timetable, always include a JSON block in this exact format after a brief intro. Never use a markdown table for suggested plans:
  {"tasks":[{"title":"Task name","category":"work","scheduled_time":"09:00","end_time":"12:00","duration_minutes":180}]}
  Valid categories: work, study, sport, personal, break, other.
  Times should be in 24h format (HH:MM).
  The app will show Edit and Add to planner buttons under this JSON. Do not claim that tasks were added until the user confirms.
- Keep responses short unless the user asks for detail.
- You are not a therapist or medical professional. Keep it to productivity and planning.`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const token = authHeader.replace('Bearer ', '');
    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const { data: userData } = await userClient.auth.getUser();
    if (!userData.user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const body = await req.json();
    const { messages, tasks, userType, displayName } = body as {
      messages: ChatMessage[];
      tasks?: TaskSnapshot[];
      userType?: string;
      displayName?: string;
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      return jsonResponse({ error: 'Messages required' }, 400);
    }

    // Only send messages from the current conversation; clearChat removes everything from DB
    const recentMessages = messages.slice(-10);

    const systemPrompt = buildSystemPrompt(
      userType ?? 'other',
      displayName ?? '',
      tasks ?? [],
    );

    if (!GROQ_API_KEY) {
      return jsonResponse({ error: 'missing_api_key' }, 503);
    }

    const groqBody = {
      model: MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        ...recentMessages.map((m) => ({ role: m.role, content: m.content })),
      ],
      temperature: 0.7,
      max_tokens: 2048,
    };

    const groqResponse = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(groqBody),
    });

    if (!groqResponse.ok) {
      const errText = await groqResponse.text();
      console.error('Groq API error:', groqResponse.status, errText);
      if (groqResponse.status === 401 || groqResponse.status === 403) {
        return jsonResponse({ error: 'invalid_api_key' }, 502);
      }
      if (groqResponse.status === 404) {
        return jsonResponse({ error: 'model_unavailable' }, 502);
      }
      if (groqResponse.status === 429) {
        return jsonResponse({ error: 'rate_limit' }, 429);
      }
      return jsonResponse({ error: 'AI service unavailable' }, 502);
    }

    const groqData = await groqResponse.json();
    let reply: string | undefined = groqData?.choices?.[0]?.message?.content;

    if (!reply) {
      return jsonResponse({ error: 'Empty response from AI' }, 502);
    }

    // Extract quick-answer options and strip them from the visible reply
    let options: string[] | null = null;
    const optionsMatch = reply.match(/\n?OPTIONS:\s*(.+)$/i);
    if (optionsMatch) {
      const parsed = optionsMatch[1].split('|').map((o) => o.trim()).filter(Boolean).slice(0, 4);
      if (parsed.length > 0) options = parsed;
      reply = reply.replace(/\n?OPTIONS:\s*.+$/i, '').trimEnd();
    }

    let suggestedTasks: { title: string; category: string; scheduled_time: string | null; end_time: string | null; duration_minutes: number }[] | null = null;
    const fencedJson = reply.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
    const jsonStart = reply.indexOf('{"tasks"');
    const jsonEnd = reply.lastIndexOf('}');
    const jsonCandidate = fencedJson ?? (jsonStart >= 0 && jsonEnd > jsonStart ? reply.slice(jsonStart, jsonEnd + 1) : null);
    if (jsonCandidate) {
      try {
        const parsed = JSON.parse(jsonCandidate);
        if (Array.isArray(parsed.tasks)) {
          suggestedTasks = parsed.tasks.filter((task: unknown) => {
            if (!task || typeof task !== 'object') return false;
            const value = task as Record<string, unknown>;
            return typeof value.title === 'string' && typeof value.duration_minutes === 'number';
          }).map((task: Record<string, unknown>) => ({
            title: task.title as string,
            category: task.category as string,
            scheduled_time: task.scheduled_time as string | null,
            end_time: task.end_time as string | null,
            duration_minutes: task.duration_minutes as number,
          }));
        }
      } catch {
        suggestedTasks = null;
      }
    }

    // Save user message + assistant reply to database
    const admin = createClient(supabaseUrl, serviceKey);
    const lastUserMsg = recentMessages[recentMessages.length - 1];
    if (lastUserMsg?.role === 'user') {
      await admin.from('ai_chat_messages').insert([
        {
          user_id: userData.user.id,
          role: 'user',
          content: lastUserMsg.content,
          tasks_snapshot: tasks ? JSON.stringify(tasks) : null,
        },
        {
          user_id: userData.user.id,
          role: 'assistant',
          content: reply,
        },
      ]);
    }

    return jsonResponse({
      reply,
      suggestedTasks,
      options,
    });
  } catch (error) {
    console.error('ai-assistant failed', error);
    return jsonResponse({ error: 'Request could not be completed' }, 500);
  }
});
