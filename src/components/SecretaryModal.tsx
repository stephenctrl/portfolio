import React, { useEffect, useRef, useState } from 'react';
import { MessageSquareText, RotateCcw, Send } from 'lucide-react';
import type { ScreenOrigin } from '../types/portfolio';
import { PixelScroll } from './PixelScroll';

interface ChatBubble {
  id: number;
  role: 'user' | 'assistant';
  content: string;
}

interface SecretaryModalProps {
  origin: ScreenOrigin;
  onClose: () => void;
}

const WELCOME_MESSAGE: ChatBubble = {
  id: 0,
  role: 'assistant',
  content:
    "Greetings! I'm Stephen's personal secretary. Ask me anything about who he is, his computer science work at UST, his projects, his tech stack, or how to get in touch about working together.",
};

const QUICK_PROMPTS = [
  'Who is Stephen?',
  'Explain his best projects',
  'Why hire Stephen?',
  "What's his tech stack?",
  'How can I contact him?',
];

function computeOriginOffset(origin: ScreenOrigin): React.CSSProperties {
  if (typeof window === 'undefined') return {};
  const dx = Math.round(origin.x - window.innerWidth / 2);
  const dy = Math.round(origin.y - window.innerHeight / 2);
  return {
    ['--dnd-dx' as string]: `${Math.max(-420, Math.min(420, dx))}px`,
    ['--dnd-dy' as string]: `${Math.max(-320, Math.min(320, dy))}px`,
  };
}

export const SecretaryModal: React.FC<SecretaryModalProps> = ({ origin, onClose }) => {
  const [messages, setMessages] = useState<ChatBubble[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextIdRef = useRef(1);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading, error]);

  useEffect(() => {
    inputRef.current?.focus();
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const hasUserMessages = messages.some((m) => m.role === 'user');

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;
    if (trimmed.length > 1000) {
      setError('Please keep your message under 1,000 characters.');
      return;
    }

    setError(null);
    setInput('');

    const userBubble: ChatBubble = {
      id: nextIdRef.current++,
      role: 'user',
      content: trimmed,
    };

    const nextHistory = [...messages, userBubble];
    setMessages(nextHistory);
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
      setError('Could not connect to the secretary right now. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setLoading(false);
    setError(null);
    setInput('');
    setMessages([WELCOME_MESSAGE]);
    inputRef.current?.focus();
  };

  return (
    <div
      className="dnd-backdrop-enter fixed inset-0 z-40 flex items-center justify-center bg-[#120b07]/78 p-4 md:p-7"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="secretary-modal-title"
    >
      <div
        className="dnd-scroll-enter w-full max-w-2xl max-h-[88vh]"
        style={computeOriginOffset(origin)}
        onClick={(e) => e.stopPropagation()}
      >
        <PixelScroll
          variant="vertical"
          className="w-full max-h-[88vh]"
          innerClassName="flex flex-col max-h-[calc(88vh-68px)] px-1 md:px-3 py-1"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4 pb-3 shrink-0">
            <div>
              <p className="dnd-pixel-label text-[9px] text-[#7c1f1a] mb-1 inline-flex items-center gap-1.5">
                <MessageSquareText className="w-3.5 h-3.5 text-[#7c1f1a]" />
                <span>PERSONAL SECRETARY · ASK ABOUT STEPHEN</span>
              </p>
              <h2
                id="secretary-modal-title"
                className="dnd-pixel-text text-2xl md:text-3xl font-bold text-[#2c1507] leading-tight"
              >
                Speak with the Secretary
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {hasUserMessages && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="dnd-parch-btn dnd-pixel-text inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold cursor-pointer whitespace-nowrap"
                  aria-label="Clear conversation"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="dnd-wax-seal cursor-pointer shrink-0"
                aria-label="Close secretary chat"
              >
                <svg width="12" height="12" viewBox="0 0 6 6" shapeRendering="crispEdges" aria-hidden="true">
                  <rect x="0" y="0" width="2" height="2" fill="#f8da9c" />
                  <rect x="4" y="0" width="2" height="2" fill="#f8da9c" />
                  <rect x="2" y="2" width="2" height="2" fill="#f8da9c" />
                  <rect x="0" y="4" width="2" height="2" fill="#f8da9c" />
                  <rect x="4" y="4" width="2" height="2" fill="#f8da9c" />
                </svg>
              </button>
            </div>
          </div>

          <div className="dnd-pixel-divider mb-3 shrink-0" aria-hidden="true" />

          {/* Conversation Ledger */}
          <div
            className="flex-1 min-h-[240px] max-h-[46vh] overflow-y-auto pr-1.5 space-y-3 mb-3 p-3 border-[3px] border-[#633312] bg-[#e5b86f]/70"
            style={{ boxShadow: 'inset 2px 2px 0 rgba(78, 38, 12, 0.25)' }}
            aria-live="polite"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <span className="dnd-pixel-label text-[7px] text-[#5e2d0e] mb-1 px-0.5">
                    {isUser ? 'VISITOR' : 'SECRETARY'}
                  </span>
                  <div
                    className={`max-w-[88%] px-3.5 py-2.5 border-[3px] dnd-pixel-body text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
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
                <span className="dnd-pixel-label text-[7px] text-[#5e2d0e] mb-1 px-0.5">
                  SECRETARY
                </span>
                <div className="px-3.5 py-2 border-[3px] border-[#783c16] bg-[#f8e0aa] dnd-pixel-label text-[8px] text-[#7c1f1a]">
                  Consulting the archives...
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="px-3 py-2 border-[3px] border-[#59120c] bg-[#f7d3c8] text-[#59120c] dnd-pixel-body text-xs leading-snug"
              >
                {error}
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Starter Quick Prompts */}
          {!hasUserMessages && (
            <div className="flex flex-wrap gap-1.5 mb-3 shrink-0">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  disabled={loading}
                  className="dnd-parch-btn dnd-pixel-text px-2.5 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {/* Composer */}
          <form onSubmit={handleSubmit} className="flex items-end gap-2 shrink-0">
            <div className="flex-1 min-w-0">
              <label htmlFor="secretary-input" className="sr-only">
                Ask a question about Stephen Pangan
              </label>
              <textarea
                id="secretary-input"
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={2}
                maxLength={1000}
                placeholder="Ask about Stephen's work, skills, or how to hire him..."
                disabled={loading}
                className="w-full resize-none px-3 py-2 border-[3px] border-[#633312] bg-[#fae8be] text-[#2c1507] placeholder:text-[#8f5b2e] dnd-pixel-body text-[13px] leading-snug focus:outline-none focus:border-[#7c1f1a] disabled:opacity-60"
                style={{ boxShadow: 'inset 2px 2px 0 #d9a760' }}
              />
            </div>
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="dnd-ink-btn dnd-pixel-text self-stretch inline-flex items-center justify-center gap-1.5 px-4 text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Ask</span>
            </button>
          </form>
        </PixelScroll>
      </div>
    </div>
  );
};
