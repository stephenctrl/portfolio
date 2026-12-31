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

export const MAX_MESSAGES_KEPT = 8;
export const MAX_MESSAGE_LENGTH = 1000;
const MODEL_NAME = 'gemini-3.5-flash-lite';

// Use gemini-3.5-flash-lite with minimal (off) thinking for sub-second grounded portfolio Q&A
export const SECRETARY_GENERATION_CONFIG = {
  thinking_level: 'minimal' as const,
};

let cachedProjects: ProjectRepo[] | null = null;
let cachedSystemInstruction: string | null = null;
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
              p.name,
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
    `You are the fairy guide and personal secretary for ${profile.fullName} (Stephen) inside his interactive 3D D&D tabletop portfolio.`,
    `Style: Warm, crisp, confident, third person ("Stephen builds..."). Answer directly in 2-3 short sentences or plain-dash bullets. No headings, code blocks, or tables.`,
    `Facts ONLY (never invent employers, earned certs, awards, GPAs, or private details):`,
    `Name: ${profile.fullName} (${profile.name}) | Title: ${profile.title} | ${profile.location} | ${profile.availability}`,
    `Bio: ${profile.bio}`,
    `Focus: ${profile.focus}`,
    `Skills:\n${skillsText}`,
    `Experience:\n${experienceText}`,
    `Projects:\n${projectsText}`,
    `Certifications (be honest—do NOT claim any certification is earned yet; both are planned slots):\n${certsText}`,
    `Contact:\n${contactText}`,
    `Rules: Highlight his CS fundamentals + ML/data focus + shipped TypeScript/React apps when asked why to hire him. Briefly decline unrelated trivia and steer back to Stephen. Share Email/LinkedIn/GitHub when visitors want to reach out.`,
  ].join('\n');
}

function getCachedSystemInstruction(): string {
  if (!cachedSystemInstruction) {
    cachedSystemInstruction = buildSecretaryInstruction();
  }
  return cachedSystemInstruction;
}

function normalizeCacheKey(question: string): string {
  return question.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function createReplyCache(maxEntries = 64, ttlMs = 10 * 60_000) {
  const entries = new Map<string, { reply: string; expiresAt: number }>();

  return {
    get(key: string): string | null {
      const normalized = normalizeCacheKey(key);
      const hit = entries.get(normalized);
      if (!hit) return null;
      if (hit.expiresAt <= Date.now()) {
        entries.delete(normalized);
        return null;
      }
      // Refresh LRU insertion order
      entries.delete(normalized);
      entries.set(normalized, hit);
      return hit.reply;
    },
    set(key: string, reply: string): void {
      const normalized = normalizeCacheKey(key);
      if (!normalized || !reply.trim()) return;
      entries.delete(normalized);
      entries.set(normalized, { reply: reply.trim(), expiresAt: Date.now() + ttlMs });
      if (entries.size > maxEntries) {
        const oldestKey = entries.keys().next().value;
        if (oldestKey !== undefined) entries.delete(oldestKey);
      }
    },
  };
}

const singleTurnCache = createReplyCache(64, 10 * 60_000);

function buildInteractionInput(messages: ChatMessage[]) {
  return messages.length === 1
    ? messages[0].content
    : messages.map((msg) => ({
        type: msg.role === 'user' ? ('user_input' as const) : ('model_output' as const),
        content: [{ type: 'text' as const, text: msg.content }],
      }));
}

function mapGeminiError(err: unknown): { status: number; error: string } {
  const message = err instanceof Error ? err.message : String(err);
  const statusMatch = message.match(/\b(400|401|403|404|429|500|502|503)\b/);
  const code = statusMatch ? Number(statusMatch[1]) : 502;

  if (code === 403 || code === 401 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(message)) {
    return {
      status: 403,
      error:
        'The secretary service rejected the server API key. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (code === 429 || /RESOURCE_EXHAUSTED/i.test(message)) {
    return {
      status: 429,
      error:
        'The secretary is handling too many requests right now. Please wait a moment and try again.',
    };
  }

  console.error('Secretary chat error:', message);
  return {
    status: 502,
    error: 'Unable to reach the secretary right now. Please try again shortly.',
  };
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

  const { messages } = validated;
  if (messages.length === 1) {
    const cached = singleTurnCache.get(messages[0].content);
    if (cached) {
      return { status: 200, body: { reply: cached } };
    }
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

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: buildInteractionInput(messages),
      system_instruction: getCachedSystemInstruction(),
      generation_config: SECRETARY_GENERATION_CONFIG,
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      return {
        status: 502,
        body: { error: 'The secretary could not compose a reply right now. Please try again.' },
      };
    }

    if (messages.length === 1) {
      singleTurnCache.set(messages[0].content, reply);
    }

    return { status: 200, body: { reply } };
  } catch (err: unknown) {
    const mapped = mapGeminiError(err);
    return { status: mapped.status, body: { error: mapped.error } };
  }
}

export interface StreamHandlers {
  onHeaders: (status: number) => void;
  onDelta: (text: string) => void;
  onDone: (cached?: boolean) => void;
  onError: (status: number, error: string) => void;
  isAborted?: () => boolean;
}

export async function streamSecretaryChat(
  body: unknown,
  handlers: StreamHandlers
): Promise<void> {
  const validated = validateChatRequest(body);
  if (!validated.ok) {
    handlers.onError(validated.status, validated.error);
    return;
  }

  const { messages } = validated;
  if (messages.length === 1) {
    const cached = singleTurnCache.get(messages[0].content);
    if (cached) {
      handlers.onHeaders(200);
      handlers.onDelta(cached);
      handlers.onDone(true);
      return;
    }
  }

  const ai = getGeminiClient();
  if (!ai) {
    handlers.onError(
      503,
      'The secretary is temporarily unavailable right now. Feel free to browse the board or reach Stephen via his Profile scroll.'
    );
    return;
  }

  try {
    const stream = await ai.interactions.create({
      model: MODEL_NAME,
      input: buildInteractionInput(messages),
      system_instruction: getCachedSystemInstruction(),
      generation_config: SECRETARY_GENERATION_CONFIG,
      stream: true,
      store: false,
    });

    handlers.onHeaders(200);
    let collected = '';

    for await (const event of stream) {
      if (handlers.isAborted?.()) return;
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        collected += event.delta.text;
        handlers.onDelta(event.delta.text);
      }
    }

    if (!collected.trim()) {
      handlers.onError(502, 'The secretary could not compose a reply right now. Please try again.');
      return;
    }

    if (messages.length === 1) {
      singleTurnCache.set(messages[0].content, collected);
    }
    handlers.onDone(false);
  } catch (err: unknown) {
    const mapped = mapGeminiError(err);
    handlers.onError(mapped.status, mapped.error);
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
