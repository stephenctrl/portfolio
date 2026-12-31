import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Send, X } from 'lucide-react';
import { CERTIFICATIONS } from '../data/certifications';
import { PROFILE } from '../data/profile';
import { dndAudio } from '../lib/dndAudio';
import {
  buildContextualFairyGreeting,
  type ContextualHoverTarget,
} from '../lib/fairyDialogue';
import { buildLocalSecretaryReply } from '../lib/secretaryFaq';
import type { ProjectRepo } from '../types/portfolio';
import { TinkerFairySprite, TinkerPortraitBadge, type TinkerMood } from './TinkerFairySprite';

interface ChatBubble {
  id: number;
  role: 'user' | 'assistant';
  content: string;
}

interface SecretaryIslandProps {
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  projects: ProjectRepo[];
  hoveredProp?: ContextualHoverTarget | null;
  obscured?: boolean;
  onOpenProfile?: () => void;
  onOpenBook?: () => void;
  onOpenResume?: () => void;
  onThinkingChange?: (thinking: boolean) => void;
}

const WELCOME_MESSAGE: ChatBubble = {
  id: 0,
  role: 'assistant',
  content:
    "Hi there! I'm Stephen's fairy guide. Ask me about his projects, skills, experience, or how to reach him.",
};

const QUICK_PROMPTS = [
  'Who is Stephen?',
  'Best projects',
  'Why hire Stephen?',
  'Tech stack',
  'How to contact him?',
];

export const SecretaryIsland: React.FC<SecretaryIslandProps> = ({
  expanded,
  onExpandedChange,
  projects,
  hoveredProp = null,
  obscured = false,
  onOpenProfile,
  onOpenBook,
  onOpenResume,
  onThinkingChange,
}) => {
  const [messages, setMessages] = useState<ChatBubble[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apiAvailable, setApiAvailable] = useState<boolean | null>(null);
  const [hoveringFairy, setHoveringFairy] = useState(false);
  const [typingState, setTypingState] = useState<{ id: number; chars: number } | null>(null);
  const [streamingMsgId, setStreamingMsgId] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const nextIdRef = useRef(1);
  const islandRef = useRef<HTMLDivElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fairyTriggerRef = useRef<HTMLButtonElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const lastBlipMsRef = useRef(0);
  const blipStepRef = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/chat/status', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { available?: boolean } | null) => {
        if (typeof data?.available === 'boolean') {
          setApiAvailable(data.available);
        }
      })
      .catch(() => {
        // Leave null if status check fails silently
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (expanded) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [expanded, messages, loading, error, typingState?.chars, streamingMsgId]);

  useEffect(() => {
    onThinkingChange?.(loading || typingState !== null || streamingMsgId !== null);
  }, [loading, typingState, streamingMsgId, onThinkingChange]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (typingTimerRef.current !== null) window.clearInterval(typingTimerRef.current);
    };
  }, []);

  // Close dialogue box smoothly when clicking outside the fairy + dialogue container
  useEffect(() => {
    if (!expanded) return;
    const handleOutside = (e: PointerEvent) => {
      if (islandRef.current && !islandRef.current.contains(e.target as Node)) {
        onExpandedChange(false);
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  }, [expanded, onExpandedChange]);

  // Focus message input right after opening the dialogue
  useEffect(() => {
    if (!expanded) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [expanded]);

  const stopTyping = (playDone = false) => {
    if (typingTimerRef.current !== null) {
      window.clearInterval(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    setTypingState(null);
    if (playDone) dndAudio.playFairyDone();
  };

  const revealAssistantReply = (content: string) => {
    const id = nextIdRef.current++;
    setMessages((prev) => [...prev, { id, role: 'assistant', content }]);

    if (typingTimerRef.current !== null) {
      window.clearInterval(typingTimerRef.current);
      typingTimerRef.current = null;
    }

    if (reducedMotion || content.length <= 2) {
      setTypingState(null);
      dndAudio.playFairyDone();
      return;
    }

    let chars = 0;
    let tick = 0;
    setTypingState({ id, chars: 0 });
    typingTimerRef.current = window.setInterval(() => {
      chars = Math.min(content.length, chars + 3);
      tick++;
      // Play delicate fairy dialogue blip on non-whitespace speech beats
      const lastChar = content[Math.max(0, chars - 1)] ?? '';
      if (tick % 2 === 1 && /\S/.test(lastChar)) {
        dndAudio.playFairyBlip(tick);
      }
      if (chars >= content.length) {
        if (typingTimerRef.current !== null) {
          window.clearInterval(typingTimerRef.current);
          typingTimerRef.current = null;
        }
        setTypingState(null);
        dndAudio.playFairyDone();
      } else {
        setTypingState({ id, chars });
      }
    }, 16);
  };

  const hasUserMessages = messages.some((m) => m.role === 'user');

  const toggleDialogue = () => {
    if (!expanded) {
      dndAudio.playFairyGreet();
    } else {
      dndAudio.playParchment();
    }
    onExpandedChange(!expanded);
  };

  const openDialogue = () => {
    if (!expanded) {
      dndAudio.playFairyGreet();
      onExpandedChange(true);
    }
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;
    if (trimmed.length > 1000) {
      openDialogue();
      setError('Please keep your message under 1,000 characters.');
      return;
    }

    openDialogue();
    setError(null);
    setInput('');

    const userBubble: ChatBubble = {
      id: nextIdRef.current++,
      role: 'user',
      content: trimmed,
    };

    const nextHistory = [...messages, userBubble];
    setMessages(nextHistory);

    // When live AI chat is offline, reply immediately from verified local portfolio facts
    if (apiAvailable === false) {
      const localReply = buildLocalSecretaryReply(trimmed, PROFILE, projects, CERTIFICATIONS);
      revealAssistantReply(localReply);
      return;
    }

    setLoading(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const payload = {
        stream: true,
        messages: nextHistory
          .filter((m) => m.id !== 0)
          .map((m) => ({ role: m.role, content: m.content })),
      };

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const contentType = res.headers.get('content-type') || '';

      // Handle real-time SSE streaming from /api/chat
      if (res.ok && contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let assistantId: number | null = null;
        let accumulated = '';
        let receivedCached = false;

        const playStreamBlip = (chunk: string) => {
          const now = performance.now();
          if (now - lastBlipMsRef.current < 58 || !/\S/.test(chunk)) return;
          lastBlipMsRef.current = now;
          blipStepRef.current += 1;
          dndAudio.playFairyBlip(blipStepRef.current);
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let sepIdx = buffer.indexOf('\n\n');
          while (sepIdx !== -1) {
            const rawEvent = buffer.slice(0, sepIdx);
            buffer = buffer.slice(sepIdx + 2);
            sepIdx = buffer.indexOf('\n\n');

            const dataLine = rawEvent
              .split('\n')
              .find((line) => line.startsWith('data:'));
            if (!dataLine) continue;

            const jsonText = dataLine.slice(5).trim();
            if (!jsonText) continue;

            let eventPayload: { delta?: string; done?: boolean; cached?: boolean; error?: string };
            try {
              eventPayload = JSON.parse(jsonText);
            } catch {
              continue;
            }

            if (eventPayload.error) {
              setError(eventPayload.error);
              return;
            }

            if (eventPayload.done) {
              receivedCached = Boolean(eventPayload.cached);
              break;
            }

            if (eventPayload.delta) {
              accumulated += eventPayload.delta;
              if (assistantId === null) {
                assistantId = nextIdRef.current++;
                const createdId = assistantId;
                setLoading(false);
                if (!reducedMotion) {
                  setStreamingMsgId(createdId);
                }
                setMessages((prev) => [
                  ...prev,
                  { id: createdId, role: 'assistant', content: accumulated },
                ]);
              } else {
                const targetId = assistantId;
                const snapshot = accumulated;
                setMessages((prev) =>
                  prev.map((m) => (m.id === targetId ? { ...m, content: snapshot } : m))
                );
              }
              playStreamBlip(eventPayload.delta);
            }
          }
        }

        setStreamingMsgId(null);
        if (!accumulated.trim()) {
          setError('Unable to get a reply right now. Please try again.');
          return;
        }
        // Only run synthetic typewriter if server returned a single cached blob instantly
        if (receivedCached && !reducedMotion && assistantId !== null) {
          const cachedText = accumulated.trim();
          const targetId = assistantId;
          setMessages((prev) =>
            prev.map((m) => (m.id === targetId ? { ...m, content: cachedText } : m))
          );
          let chars = 0;
          let tick = 0;
          setTypingState({ id: targetId, chars: 0 });
          typingTimerRef.current = window.setInterval(() => {
            chars = Math.min(cachedText.length, chars + 4);
            tick++;
            const ch = cachedText[Math.max(0, chars - 1)] ?? '';
            if (tick % 2 === 1 && /\S/.test(ch)) dndAudio.playFairyBlip(tick);
            if (chars >= cachedText.length) {
              if (typingTimerRef.current !== null) {
                window.clearInterval(typingTimerRef.current);
                typingTimerRef.current = null;
              }
              setTypingState(null);
              dndAudio.playFairyDone();
            } else {
              setTypingState({ id: targetId, chars });
            }
          }, 14);
        } else {
          dndAudio.playFairyDone();
        }
        return;
      }

      // Fallback for JSON responses (non-streaming proxies or errors)
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };

      if (!res.ok || !data.reply) {
        if (res.status === 503) {
          setApiAvailable(false);
          const localReply = buildLocalSecretaryReply(trimmed, PROFILE, projects, CERTIFICATIONS);
          revealAssistantReply(localReply);
          return;
        }
        setError(data.error || 'Unable to get a reply right now. Please try again.');
        return;
      }

      revealAssistantReply(data.reply.trim());
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError('Could not connect right now. Please try again.');
    } finally {
      setLoading(false);
      setStreamingMsgId(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) {
      inputRef.current?.focus();
      return;
    }
    void sendMessage(input);
  };

  const handleClear = () => {
    abortRef.current?.abort();
    stopTyping(false);
    setStreamingMsgId(null);
    setLoading(false);
    setError(null);
    setInput('');
    setMessages([WELCOME_MESSAGE]);
    inputRef.current?.focus();
  };

  if (obscured && !expanded) {
    return null;
  }

  const isTyping = typingState !== null || streamingMsgId !== null;
  const fairyMood: TinkerMood =
    loading || isTyping
      ? 'thinking'
      : expanded
        ? 'open'
        : hoveringFairy
          ? 'hover'
          : 'idle';

  const contextualGreeting = !expanded ? buildContextualFairyGreeting(hoveredProp) : null;

  return (
    <aside
      ref={islandRef}
      aria-label="Fairy guide conversation"
      className="fixed top-3.5 right-3 sm:top-4 sm:right-5 z-30 flex flex-col items-end pointer-events-none"
    >
      {/* Pinned Top-Right Semi-3D Tinker Bell Sprite Trigger (patrols upper-right corner when idle) */}
      <button
        ref={fairyTriggerRef}
        type="button"
        onClick={toggleDialogue}
        onMouseEnter={() => setHoveringFairy(true)}
        onMouseLeave={() => setHoveringFairy(false)}
        aria-expanded={expanded}
        aria-label={expanded ? 'Close fairy guide chat' : "Ask Stephen's fairy guide a question"}
        className="pointer-events-auto group flex flex-col items-center cursor-pointer will-change-transform focus-visible:outline-2 focus-visible:outline-[#f5d06a] focus-visible:outline-offset-4 bg-transparent border-0 p-0"
      >
        <TinkerFairySprite
          mood={fairyMood}
          flightTargetRef={fairyTriggerRef}
          className="w-[74px] h-[81px] sm:w-[116px] sm:h-[126px]"
        />
        {!expanded && (
          <span
            className="relative z-10 -mt-1.5 inline-flex items-center px-2 py-0.5 bg-[#1b140f]/92 border-2 border-[#d8ae56] dnd-pixel-label text-[7px] sm:text-[8px] text-[#fff2c4] tracking-wider whitespace-nowrap transition-colors group-hover:bg-[#2a3f28] group-hover:border-[#9ee85a]"
            style={{ boxShadow: '0 2px 0 rgba(12, 7, 4, 0.78)' }}
          >
            ASK ME
          </span>
        )}
      </button>

      {/* Contextual Prop Hover Greeting Bubble (shown silently when hovering 3D props!) */}
      {contextualGreeting && (
        <div
          role="status"
          aria-live="polite"
          className="dnd-dialogue-pop pointer-events-none relative mt-2 max-w-[238px] sm:max-w-[260px] px-3 py-2 bg-[#1e1510]/94 border-2 border-[#d8ae56] text-[#fbf1dc] font-mono text-[11px] leading-snug"
          style={{
            boxShadow:
              'inset 0 0 0 1px rgba(255, 240, 186, 0.16), 0 8px 18px rgba(8, 4, 2, 0.56)',
          }}
        >
          <span
            aria-hidden="true"
            className="absolute -top-[7px] right-8 w-3 h-3 bg-[#1e1510] border-t-2 border-l-2 border-[#d8ae56] rotate-45"
          />
          {contextualGreeting}
        </div>
      )}

      {/* RPG Fairy Conversation Dialogue Box (replaces the scroll completely!) */}
      {expanded && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Conversation with Fairy Guide"
          className="dnd-dialogue-pop pointer-events-auto relative mt-2 sm:mt-1.5 w-[min(calc(100vw-1.5rem),400px)] sm:w-[400px] bg-[#1e1510]/96 border-[3px] border-[#d8ae56] text-[#faf0d8]"
          style={{
            boxShadow:
              'inset 0 0 0 2px rgba(255, 240, 186, 0.14), 0 12px 28px rgba(8, 4, 2, 0.62)',
          }}
        >
          {/* Crisp Pixel Speech-Bubble Tail pointing straight up at Tinker Bell */}
          <span
            aria-hidden="true"
            className="absolute -top-[11px] right-7 sm:right-11 w-4 h-4 bg-[#1e1510] border-t-[3px] border-l-[3px] border-[#d8ae56] rotate-45"
          />

          {/* Dialogue Header: Speaker Portrait Name + Controls (clean unboxed metadata) */}
          <div className="relative z-10 flex items-center justify-between gap-2 px-4 py-2.5 border-b-2 border-[#6e5028]/80 bg-[#281b13]/92">
            <div className="flex items-center gap-2 min-w-0">
              <span className="dnd-pixel-text text-[15px] font-bold text-[#ffe899] whitespace-nowrap leading-none">
                Fairy Guide
              </span>
              {apiAvailable === false && (
                <>
                  <span className="text-[#9e7d47] text-xs" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-[10px] text-[#e5cf9d] whitespace-nowrap">
                    Quick FAQ
                  </span>
                </>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {hasUserMessages && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono text-[#e8d6ad] hover:text-[#fff6d9] hover:bg-[#3a281d] cursor-pointer whitespace-nowrap transition-colors"
                  aria-label="Clear conversation"
                  title="Start a new chat"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onExpandedChange(false)}
                className="inline-flex items-center justify-center w-7 h-7 text-[#e8d6ad] hover:text-[#fff6d9] hover:bg-[#3a281d] cursor-pointer transition-colors"
                aria-label="Close fairy dialogue"
                title="Close (Esc)"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Dialogue Message Log */}
          <div
            className="overflow-y-auto max-h-[min(320px,calc(100vh-290px))] px-4 py-3 space-y-3"
            aria-live="polite"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] px-3 py-2 bg-[#23472d] border-2 border-[#5fa858] text-[#f5f4e9] text-[13px] leading-relaxed whitespace-pre-wrap break-words font-mono">
                      {msg.content}
                    </div>
                  </div>
                );
              }
              const isThisTyping = typingState?.id === msg.id;
              const isThisStreaming = streamingMsgId === msg.id;
              const shownContent = isThisTyping
                ? msg.content.slice(0, typingState.chars)
                : msg.content;
              return (
                <div key={msg.id} className="flex items-start gap-2.5">
                  <TinkerPortraitBadge className="w-8 h-8 mt-0.5" />
                  <div
                    onClick={isThisTyping ? () => stopTyping(true) : undefined}
                    title={isThisTyping ? 'Click to show full reply' : undefined}
                    className={`min-w-0 flex-1 px-3 py-2 bg-[#2b2017] border-2 border-[#8c6b39] text-[#fbf1dc] text-[13px] leading-relaxed whitespace-pre-wrap break-words font-mono ${
                      isThisTyping ? 'cursor-pointer' : ''
                    }`}
                  >
                    <span className="sr-only">{msg.content}</span>
                    <span aria-hidden="true">
                      {shownContent}
                      {(isThisTyping || isThisStreaming) && (
                        <span className="inline-block w-1.5 h-3.5 ml-0.5 bg-[#ffe899] align-middle" />
                      )}
                    </span>
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="flex items-start gap-2.5">
                <TinkerPortraitBadge className="w-8 h-8 mt-0.5" />
                <div className="px-3 py-2 bg-[#2b2017] border-2 border-[#8c6b39] text-[#ffe899] font-mono text-[12px]">
                  Looking that up...
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="px-3 py-2 bg-[#4a1e18] border-2 border-[#cf6855] text-[#fde4de] font-mono text-[12px] leading-snug"
              >
                {error}
              </div>
            )}

            {/* Honest Offline Note + Direct Navigation */}
            {apiAvailable === false && (
              <div className="px-3 py-2.5 bg-[#291e14] border border-[#94723d]/70 text-[#e8d5ad] font-mono text-[11px] leading-relaxed space-y-2">
                <p>
                  Live AI chat is offline, so I&apos;m answering right away from Stephen&apos;s verified local profile.
                </p>
                <div className="flex flex-wrap gap-2">
                  {onOpenResume && (
                    <button
                      type="button"
                      onClick={() => {
                        onExpandedChange(false);
                        onOpenResume();
                      }}
                      className="px-2.5 py-1 bg-[#2e6338] border border-[#7ad46b] text-[#f4fced] font-mono text-[11px] cursor-pointer hover:bg-[#3a7a46] whitespace-nowrap transition-colors"
                    >
                      Quick Resume
                    </button>
                  )}
                  {onOpenProfile && (
                    <button
                      type="button"
                      onClick={() => {
                        onExpandedChange(false);
                        onOpenProfile();
                      }}
                      className="px-2.5 py-1 bg-[#38271b] border border-[#b99352] text-[#faeacc] font-mono text-[11px] cursor-pointer hover:bg-[#493424] whitespace-nowrap transition-colors"
                    >
                      Open Profile
                    </button>
                  )}
                  {onOpenBook && (
                    <button
                      type="button"
                      onClick={() => {
                        onExpandedChange(false);
                        onOpenBook();
                      }}
                      className="px-2.5 py-1 bg-[#38271b] border border-[#b99352] text-[#faeacc] font-mono text-[11px] cursor-pointer hover:bg-[#493424] whitespace-nowrap transition-colors"
                    >
                      Open CV Book
                    </button>
                  )}
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Interactive Dialogue Choices (visible before first user question) */}
          {!hasUserMessages && (
            <div className="px-4 pb-3 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  disabled={loading}
                  className="px-2.5 py-1.5 bg-[#2d2116] border border-[#a88242] text-[#fae9bd] font-mono text-[11px] hover:bg-[#23472d] hover:border-[#8be05a] hover:text-[#ffffff] cursor-pointer whitespace-nowrap transition-colors disabled:opacity-60"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {/* Reply Composer */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 px-3 py-2.5 border-t-2 border-[#6e5028]/80 bg-[#18100c]"
          >
            <label htmlFor="fairy-dialogue-input" className="sr-only">
              Write a message to the fairy guide
            </label>
            <input
              id="fairy-dialogue-input"
              ref={inputRef}
              type="text"
              value={input}
              maxLength={1000}
              autoComplete="off"
              placeholder={
                apiAvailable === false ? 'Ask a quick question...' : 'Say something to the fairy...'
              }
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 min-w-0 bg-transparent px-1.5 py-1 text-[13px] font-mono text-[#fdf4df] placeholder:text-[#baa079] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="inline-flex items-center justify-center w-8 h-8 bg-[#2e733b] border-2 border-[#82d966] text-[#f5fde9] hover:bg-[#3a8c49] cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-default transition-colors"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </form>
        </div>
      )}
    </aside>
  );
};
