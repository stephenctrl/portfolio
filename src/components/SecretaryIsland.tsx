import React, { useEffect, useRef, useState } from 'react';
import { ChevronUp, RotateCcw, Search, Send } from 'lucide-react';
import { CERTIFICATIONS } from '../data/certifications';
import { PROFILE } from '../data/profile';
import { dndAudio } from '../lib/dndAudio';
import { buildLocalSecretaryReply } from '../lib/secretaryFaq';
import type { ProjectRepo } from '../types/portfolio';
import { PixelScroll } from './PixelScroll';

interface ChatBubble {
  id: number;
  role: 'user' | 'assistant';
  content: string;
}

interface SecretaryIslandProps {
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  projects: ProjectRepo[];
  obscured?: boolean;
  onOpenProfile?: () => void;
  onOpenBook?: () => void;
}

const WELCOME_MESSAGE: ChatBubble = {
  id: 0,
  role: 'assistant',
  content:
    "Greetings! I'm Stephen's personal secretary. Ask me about who he is, his projects, skills, availability, or how to get in touch.",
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
  obscured = false,
  onOpenProfile,
  onOpenBook,
}) => {
  const [messages, setMessages] = useState<ChatBubble[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apiAvailable, setApiAvailable] = useState<boolean | null>(null);
  const nextIdRef = useRef(1);
  const islandRef = useRef<HTMLDivElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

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
    if (expanded) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [expanded, messages, loading, error]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Roll the scroll back up cleanly when clicking outside the island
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

  const hasUserMessages = messages.some((m) => m.role === 'user');

  const openIsland = (focusInput = false) => {
    if (!expanded) {
      dndAudio.playParchment();
      onExpandedChange(true);
    }
    if (focusInput) {
      inputRef.current?.focus();
    }
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;
    if (trimmed.length > 1000) {
      openIsland(false);
      setError('Please keep your message under 1,000 characters.');
      return;
    }

    openIsland(false);
    setError(null);
    setInput('');

    const userBubble: ChatBubble = {
      id: nextIdRef.current++,
      role: 'user',
      content: trimmed,
    };

    const nextHistory = [...messages, userBubble];
    setMessages(nextHistory);

    // When live AI chat is offline, answer immediately from verified local portfolio facts
    if (apiAvailable === false) {
      const localReply = buildLocalSecretaryReply(trimmed, PROFILE, projects, CERTIFICATIONS);
      setMessages((prev) => [
        ...prev,
        {
          id: nextIdRef.current++,
          role: 'assistant',
          content: localReply,
        },
      ]);
      return;
    }

    setLoading(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const payload = {
        messages: nextHistory
          .filter((m) => m.id !== 0)
          .map((m) => ({ role: m.role, content: m.content })),
      };

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };

      if (!res.ok || !data.reply) {
        if (res.status === 503) {
          setApiAvailable(false);
          const localReply = buildLocalSecretaryReply(trimmed, PROFILE, projects, CERTIFICATIONS);
          setMessages((prev) => [
            ...prev,
            {
              id: nextIdRef.current++,
              role: 'assistant',
              content: localReply,
            },
          ]);
          return;
        }
        setError(data.error || 'Unable to get a reply right now. Please try again.');
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: nextIdRef.current++,
          role: 'assistant',
          content: data.reply!.trim(),
        },
      ]);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError('Could not connect to the secretary right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) {
      openIsland(true);
      return;
    }
    void sendMessage(input);
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setLoading(false);
    setError(null);
    setInput('');
    setMessages([WELCOME_MESSAGE]);
    inputRef.current?.focus();
  };

  if (obscured && !expanded) {
    return null;
  }

  return (
    <aside
      ref={islandRef}
      aria-label="Personal secretary chat"
      className={`fixed top-[144px] left-4 right-4 sm:left-auto sm:top-5 sm:right-6 z-30 flex flex-col items-stretch sm:items-end dnd-island-width ${
        expanded ? 'sm:w-[410px]' : 'sm:w-[320px]'
      }`}
    >
      {/* Smooth Downward-Unfurling Vertical Scroll Drawer (pushes the typing bar down as it unrolls!) */}
      <div
        className="dnd-unfurl-shell w-full px-1.5 sm:px-2"
        data-open={expanded ? 'true' : 'false'}
        aria-hidden={!expanded}
      >
        <div className="dnd-unfurl-inner">
          <PixelScroll
            variant="vertical"
            className="w-full"
            style={{ padding: '24px 28px 26px' }}
            innerClassName="flex flex-col gap-2.5"
          >
            {/* Scroll Header Controls */}
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b-2 border-dashed border-[#8f4c1e]">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                    apiAvailable === false
                      ? 'bg-[#b45309] border border-[#78350f]'
                      : apiAvailable === true
                        ? 'bg-[#15803d] border border-[#14532d]'
                        : 'bg-[#a87b44]'
                  }`}
                  title={
                    apiAvailable === false
                      ? 'Chat offline right now'
                      : apiAvailable === true
                        ? 'Chat online'
                        : 'Checking availability'
                  }
                  aria-hidden="true"
                />
                <p className="dnd-pixel-label text-[8px] text-[#7c1f1a] whitespace-nowrap">
                  {apiAvailable === false ? 'SECRETARY · QUICK FAQ' : 'PERSONAL SECRETARY'}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {hasUserMessages && (
                  <button
                    type="button"
                    tabIndex={expanded ? 0 : -1}
                    onClick={handleClear}
                    className="dnd-parch-btn dnd-pixel-label inline-flex items-center gap-1 px-2 py-0.5 text-[7px] cursor-pointer whitespace-nowrap"
                    aria-label="Clear conversation"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>Clear</span>
                  </button>
                )}
                <button
                  type="button"
                  tabIndex={expanded ? 0 : -1}
                  onClick={() => onExpandedChange(false)}
                  className="dnd-parch-btn dnd-pixel-label inline-flex items-center gap-1 px-2 py-0.5 text-[7px] cursor-pointer whitespace-nowrap"
                  aria-label="Roll up secretary scroll"
                >
                  <ChevronUp className="w-3 h-3" />
                  <span>Roll Up</span>
                </button>
              </div>
            </div>

            {/* Conversation Ledger (hidden while offline with no conversation so copy stays honest) */}
            {(apiAvailable !== false || hasUserMessages) && (
              <div
                className="overflow-y-auto max-h-[min(320px,calc(100vh-300px))] pr-1 space-y-2.5 p-2.5 border-[3px] border-[#633312] bg-[#e5b86f]/70"
                style={{ boxShadow: 'inset 2px 2px 0 rgba(78, 38, 12, 0.22)' }}
                aria-live="polite"
              >
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <span className="dnd-pixel-label text-[6px] text-[#5e2d0e] mb-0.5 px-0.5">
                        {isUser ? 'VISITOR' : 'SECRETARY'}
                      </span>
                      <div
                        className={`max-w-[92%] px-3 py-2 border-[2px] dnd-pixel-body text-[12px] leading-relaxed whitespace-pre-wrap break-words ${
                          isUser
                            ? 'bg-[#8c231b] text-[#fae8be] border-[#4a140c]'
                            : 'bg-[#f8e0aa] text-[#2c1507] border-[#783c16]'
                        }`}
                        style={{
                          boxShadow: isUser
                            ? 'inset 2px 2px 0 #c94638, 2px 2px 0 #4a140c'
                            : 'inset 2px 2px 0 #fff5d8, 2px 2px 0 #633312',
                        }}
                      >
                        {msg.content}
                      </div>
                    </div>
                  );
                })}

                {loading && (
                  <div className="flex flex-col items-start">
                    <span className="dnd-pixel-label text-[6px] text-[#5e2d0e] mb-0.5 px-0.5">
                      SECRETARY
                    </span>
                    <div className="px-3 py-1.5 border-[2px] border-[#783c16] bg-[#f8e0aa] dnd-pixel-label text-[7px] text-[#7c1f1a]">
                      Consulting the archives...
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="px-2.5 py-2 border-[2px] border-[#59120c] bg-[#f7d3c8] text-[#59120c] dnd-pixel-body text-[11px] leading-snug"
                  >
                    {error}
                  </div>
                )}

                <div ref={scrollEndRef} />
              </div>
            )}

            {/* Honest Offline Notice with Local FAQ Mode + Direct Recruiter Navigation */}
            {apiAvailable === false && (
              <div className="px-3 py-2 border-[2px] border-[#8f4c1e] bg-[#f6dfb0] text-[#3c1e0a] dnd-pixel-body text-[11px] leading-snug space-y-2">
                <p>
                  Live AI chat is offline, so I&apos;m answering instantly from Stephen&apos;s verified local profile.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {onOpenProfile && (
                    <button
                      type="button"
                      tabIndex={expanded ? 0 : -1}
                      onClick={() => {
                        onExpandedChange(false);
                        onOpenProfile();
                      }}
                      className="dnd-ink-btn dnd-pixel-label px-2.5 py-1 text-[7px] cursor-pointer"
                    >
                      Open Profile
                    </button>
                  )}
                  {onOpenBook && (
                    <button
                      type="button"
                      tabIndex={expanded ? 0 : -1}
                      onClick={() => {
                        onExpandedChange(false);
                        onOpenBook();
                      }}
                      className="dnd-parch-btn dnd-pixel-label px-2.5 py-1 text-[7px] cursor-pointer"
                    >
                      Open CV Book
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Starter Quick Prompts (available in both live AI and instant offline FAQ mode) */}
            {!hasUserMessages && (
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    tabIndex={expanded ? 0 : -1}
                    onClick={() => void sendMessage(prompt)}
                    disabled={loading}
                    className="dnd-parch-btn dnd-pixel-text px-2 py-1 text-[10px] font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
          </PixelScroll>
        </div>
      </div>

      {/* Bottom Handle Search Bar (sits at top-right when closed, rides to the bottom as the scroll unrolls!) */}
      <form
        onSubmit={handleSubmit}
        className={`relative z-10 w-full cursor-text transition-[margin] duration-[520ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
          expanded ? '-mt-3' : 'mt-0'
        }`}
        onClick={() => openIsland(true)}
      >
        <PixelScroll
          variant="horizontal"
          style={{ padding: '16px 26px' }}
          innerClassName="flex items-center gap-2"
        >
          <Search className="w-4 h-4 text-[#7c1f1a] shrink-0" aria-hidden="true" />
          <label htmlFor="secretary-island-input" className="sr-only">
            Ask Stephen&apos;s secretary a question
          </label>
          <input
            id="secretary-island-input"
            ref={inputRef}
            type="text"
            value={input}
            maxLength={1000}
            autoComplete="off"
            placeholder={
              apiAvailable === false ? 'Ask FAQ (offline mode)...' : 'Ask about Stephen...'
            }
            onFocus={() => openIsland(false)}
            onChange={(e) => {
              setInput(e.target.value);
              if (!expanded) openIsland(false);
            }}
            className="flex-1 min-w-0 bg-transparent text-[#241004] placeholder:text-[#7c4a21] dnd-pixel-text text-[14px] font-semibold focus:outline-none"
          />
          {apiAvailable === false && (
            <span
              className="inline-block w-2 h-2 rounded-full bg-[#b45309] border border-[#78350f] shrink-0"
              title="Live AI offline — using instant local FAQ answers"
              aria-label="Offline FAQ mode"
            />
          )}
          <button
            type="submit"
            disabled={loading}
            aria-label={expanded && !input.trim() ? 'Send question' : 'Open secretary and ask'}
            onClick={(e) => e.stopPropagation()}
            className="dnd-ink-btn inline-flex items-center justify-center w-7 h-7 shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </PixelScroll>
      </form>
    </aside>
  );
};
