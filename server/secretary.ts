import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { CERTIFICATIONS } from '../src/data/certifications.ts';
import { PROFILE } from '../src/data/profile.ts';
import type { CertificationBadge, ProfileData, ProjectRepo } from '../src/types/portfolio.ts';

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ValidatedChatRequest {
  ok: true;
  messages: ChatMessage[];
}

export interface InvalidChatRequest {
  ok: false;
  error: string;
  status: number;
}

export const MAX_MESSAGES_KEPT = 12;
export const MAX_MESSAGE_LENGTH = 1000;
const MODEL_NAME = 'gemini-helium';

let cachedProjects: ProjectRepo[] | null = null;
let sharedClient: GoogleGenAI | null = null;

export function isSecretaryConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!sharedClient) {
    sharedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedClient;
}

export function loadBundledProjects(): ProjectRepo[] {
  if (cachedProjects) return cachedProjects;
  try {
    const filePath = path.resolve(process.cwd(), 'src/data/projects.json');
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      cachedProjects = parsed.filter(
        (item): item is ProjectRepo =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as ProjectRepo).name === 'string' &&
          typeof (item as ProjectRepo).description === 'string' &&
          (item as ProjectRepo).description!.trim().length > 0
      );
      return cachedProjects;
    }
  } catch {
    // Graceful empty list if snapshot file cannot be read
  }
  return [];
}

export function validateChatRequest(
  body: unknown
): ValidatedChatRequest | InvalidChatRequest {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Please send a valid JSON request body.', status: 400 };
  }

  const rawMessages = (body as { messages?: unknown }).messages;
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return { ok: false, error: 'Please include at least one message.', status: 400 };
  }

  const cleaned: ChatMessage[] = [];
  for (const entry of rawMessages.slice(-MAX_MESSAGES_KEPT)) {
    if (!entry || typeof entry !== 'object') {
      return { ok: false, error: 'Each message must be an object with role and content.', status: 400 };
    }
    const role = (entry as { role?: unknown }).role;
    const content = (entry as { content?: unknown }).content;
    if (role !== 'user' && role !== 'assistant') {
      return { ok: false, error: 'Message role must be "user" or "assistant".', status: 400 };
    }
    if (typeof content !== 'string') {
      return { ok: false, error: 'Message content must be text.', status: 400 };
    }
    const trimmed = content.trim();
    if (!trimmed) continue;
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      return {
        ok: false,
        error: `Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
        status: 400,
      };
    }
    cleaned.push({ role, content: trimmed });
  }

  if (cleaned.length === 0 || cleaned[cleaned.length - 1].role !== 'user') {
    return { ok: false, error: 'The latest message must be a non-empty user question.', status: 400 };
  }

  return { ok: true, messages: cleaned };
}

export function buildSecretaryInstruction(
  profile: ProfileData = PROFILE,
  projects: ProjectRepo[] = loadBundledProjects(),
  certifications: CertificationBadge[] = CERTIFICATIONS
): string {
  const skillsText = profile.skillGroups
    .map((group) => `- ${group.category}: ${group.items.join(', ')}`)
    .join('\n');

  const experienceText = profile.experience
    .map((item) => `- ${item.role} at ${item.org} (${item.period}): ${item.summary}`)
    .join('\n');

  const projectsText =
    projects.length > 0
      ? projects
          .map((p) => {
            const parts = [
              `${p.name}`,
              p.language ? `[${p.language}]` : null,
              p.description ? `— ${p.description}` : null,
              p.homepage ? `(Live: ${p.homepage})` : null,
              `(Repo: ${p.url})`,
            ].filter(Boolean);
            return `- ${parts.join(' ')}`;
          })
          .join('\n')
      : '- No project snapshot entries loaded.';

  const certsText =
    certifications.length > 0
      ? certifications
          .map((c) => `- ${c.title} (Status: ${c.status})`)
          .join('\n')
      : '- No certifications currently listed.';

  const contactText = profile.contact
    .map((c) => `- ${c.label}: ${c.value} (${c.href})`)
    .join('\n');

  return [
    `You are the personal secretary for ${profile.fullName} (known as Stephen), featured inside his interactive 3D tabletop Dungeons & Dragons portfolio.`,
    `Your job is to warmly welcome visitors, clearly answer questions about Stephen, explain his background and projects, advocate for his strengths as a builder and engineer, and help interested recruiters or collaborators reach out to him.`,
    ``,
    `Tone & Style:`,
    `- Sound polished, friendly, confident, and helpful—like a sharp personal secretary with just a subtle nod to the guild/tavern tabletop theme when greeting or closing (never corny or hard to read).`,
    `- Keep answers concise and natural (usually 2–4 short sentences or a brief bulleted list with plain dashes).`,
    `- Do NOT use heavy markdown headings (###), code blocks, or tables.`,
    `- Write in third person about Stephen ("Stephen builds...", "He focuses on...").`,
    ``,
    `Ground Truth Facts (ONLY state facts below; never invent employers, awards, earned certifications, GPAs, or private details):`,
    `- Full Name: ${profile.fullName} (${profile.name})`,
    `- Title: ${profile.title}`,
    `- University / Location: ${profile.location}`,
    `- Availability: ${profile.availability}`,
    `- Bio: ${profile.bio}`,
    `- Current Focus: ${profile.focus}`,
    ``,
    `Technical Skills:`,
    skillsText,
    ``,
    `Education & Experience:`,
    experienceText,
    ``,
    `Shipped Public Projects (Real Repositories):`,
    projectsText,
    ``,
    `Certifications Status (be completely honest—do NOT claim any certification is earned yet):`,
    certsText,
    ``,
    `Contact Links:`,
    contactText,
    ``,
    `Guidelines:`,
    `- When someone asks why they should work with or hire Stephen, promote his combination of CS fundamentals, practical ML & data engineering focus (Python, SQL/PLpgSQL, ETL, data warehousing), and ability to ship polished end-to-end web apps (TypeScript, React, CI/CD) like Biyahero, Roadmap, HireMe, Picasso, Solo Leveling, and this portfolio.`,
    `- If asked about certifications, clearly explain that he has planned goals for an AI / ML Certification and a Cloud Certification, with no earned certifications listed yet.`,
    `- If asked something unrelated to Stephen (e.g., general coding homework, news, trivia), briefly decline in a friendly way and offer to answer questions about Stephen, his projects, skills, or how to get in touch.`,
    `- If someone expresses interest in hiring or collaborating, enthusiastically share his Email (${profile.contact[0]?.value ?? 'his contact scroll'}) and LinkedIn/GitHub links.`,
  ].join('\n');
}

export interface ChatResult {
  status: number;
  body: { reply?: string; error?: string };
}

export async function runSecretaryChat(body: unknown): Promise<ChatResult> {
  const validated = validateChatRequest(body);
  if (!validated.ok) {
    return { status: validated.status, body: { error: validated.error } };
  }

  const ai = getGeminiClient();
  if (!ai) {
    return {
      status: 503,
      body: {
        error:
          'The secretary is temporarily unavailable right now. Feel free to browse the board or reach Stephen via his Profile scroll.',
      },
    };
  }

  const systemInstruction = buildSecretaryInstruction();
  const { messages } = validated;

  try {
    const input =
      messages.length === 1
        ? messages[0].content
        : messages.map((msg) => ({
            type: msg.role === 'user' ? ('user_input' as const) : ('model_output' as const),
            content: [{ type: 'text' as const, text: msg.content }],
          }));

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input,
      system_instruction: systemInstruction,
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      return {
        status: 502,
        body: { error: 'The secretary could not compose a reply right now. Please try again.' },
      };
    }

    return { status: 200, body: { reply } };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const statusMatch = message.match(/\b(400|401|403|404|429|500|502|503)\b/);
    const code = statusMatch ? Number(statusMatch[1]) : 502;

    if (code === 403 || code === 401 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(message)) {
      return {
        status: 403,
        body: {
          error:
            'The secretary service rejected the server API key. Please check GEMINI_API_KEY in Settings > Secrets.',
        },
      };
    }
    if (code === 429 || /RESOURCE_EXHAUSTED/i.test(message)) {
      return {
        status: 429,
        body: {
          error:
            'The secretary is handling too many requests right now. Please wait a moment and try again.',
        },
      };
    }

    console.error('Secretary chat error:', message);
    return {
      status: 502,
      body: {
        error: 'Unable to reach the secretary right now. Please try again shortly.',
      },
    };
  }
}

// Simple per-instance sliding-window rate limiter to protect /api/chat from bursts
export function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();

  return (key: string): boolean => {
    const now = Date.now();
    const cutoff = now - windowMs;
    const prev = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    if (prev.length >= maxRequests) {
      buckets.set(key, prev);
      return false;
    }
    prev.push(now);
    buckets.set(key, prev);

    // Opportunistic cleanup so memory stays bounded
    if (buckets.size > 500) {
      for (const [k, list] of buckets.entries()) {
        if (list.every((ts) => ts <= cutoff)) buckets.delete(k);
      }
    }
    return true;
  };
}
