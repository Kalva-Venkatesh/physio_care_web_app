import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { api, getApiError } from '../api/client';

interface SourceRef {
  title: string;
  category: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: SourceRef[];
  isError?: boolean;
}

interface ClinicChatbotProps {
  onJumpToBooking: () => void;
}

const STARTER_QUESTIONS = [
  'Which treatments help with lower back or spine pain?',
  'What are Dr. Lakshmi Rao’s working hours and fees?',
  'How do rescheduling and cancellations work?',
  'Are there any upcoming clinic holidays?',
];

export const ClinicChatbot: React.FC<ClinicChatbotProps> = ({ onJumpToBooking }) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hello! I am the PhysioCare Clinic Assistant. Ask me about our physiotherapy treatments, fees in INR, specialist schedules in IST, clinic holidays, or booking policies.',
    },
  ]);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    api
      .get<{ configured: boolean; model: string }>('/chat/status')
      .then(({ data }) => {
        if (active) setConfigured(data.configured);
      })
      .catch(() => {
        if (active) setConfigured(null);
      });
    setTimeout(() => inputRef.current?.focus(), 80);
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending, open]);

  const sendQuestion = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const historyForApi = messages
      .filter((m) => m.id !== 'welcome' && !m.isError)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const { data } = await api.post<{
        answer: string;
        sources?: SourceRef[];
      }>('/chat', {
        message: trimmed,
        history: historyForApi,
      });

      setConfigured(true);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          sources: data.sources,
        },
      ]);
    } catch (err) {
      const errMsg = getApiError(err, 'Unable to reach the clinic assistant right now.');
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content: errMsg,
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  const handleReset = () => {
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content:
          'Hello! I am the PhysioCare Clinic Assistant. Ask me about our physiotherapy treatments, fees in INR, specialist schedules in IST, clinic holidays, or booking policies.',
      },
    ]);
    setInput('');
  };

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40">
      {open ? (
        <section
          aria-label="PhysioCare Clinic Assistant"
          className="w-[calc(100vw-2rem)] sm:w-[390px] h-[540px] max-h-[calc(100vh-5.5rem)] bg-white border border-slate-200 rounded-2xl shadow-xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-sky-800 text-white flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold tracking-tight truncate">
                PhysioCare Assistant
              </h2>
              <p className="text-[11px] text-sky-100 truncate">
                Answers from live clinic treatments & IST schedules
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleReset}
                title="Reset conversation"
                aria-label="Reset conversation"
                className="p-1.5 text-sky-100 hover:text-white hover:bg-sky-700 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close assistant"
                aria-label="Close assistant"
                className="p-1.5 text-sky-100 hover:text-white hover:bg-sky-700 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {configured === false && (
            <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-start gap-2 text-xs text-amber-900 shrink-0">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Add <code className="font-mono font-semibold">GROQ_API_KEY</code> to your server{' '}
                <code className="font-mono font-semibold">.env</code> file and restart to enable
                answers.
              </span>
            </div>
          )}

          {/* Transcript */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-50/70">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-sky-700 text-white rounded-br-sm'
                      : msg.isError
                      ? 'bg-rose-50 text-rose-900 border border-rose-200 rounded-bl-sm'
                      : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm'
                  }`}
                >
                  {msg.content}
                </div>

                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-1.5 px-1 text-[11px] text-slate-500 max-w-[88%]">
                    Sources:{' '}
                    {msg.sources.map((s) => s.title).join(' · ')}
                  </div>
                )}
              </div>
            ))}

            {messages.length === 1 && !sending && (
              <div className="pt-1 space-y-1.5">
                <div className="text-[11px] font-medium text-slate-500 px-1">
                  Suggested questions
                </div>
                <div className="flex flex-col gap-1.5">
                  {STARTER_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendQuestion(q)}
                      className="text-left px-3 py-2 text-xs font-medium text-sky-900 bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 rounded-xl transition-colors cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sending && (
              <div className="flex items-start">
                <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs text-slate-500 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                  <span>Searching clinic records & drafting answer...</span>
                </div>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>

          {/* Quick Booking Shortcut + Input */}
          <div className="p-3 bg-white border-t border-slate-200 space-y-2 shrink-0">
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={1000}
                placeholder="Ask about treatments, prices, doctors..."
                disabled={sending}
                className="flex-1 px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-600 disabled:bg-slate-50"
              />
              <button
                type="submit"
                disabled={!input.trim() || sending}
                aria-label="Send message"
                className="p-2.5 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white rounded-xl transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>

            <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
              <span>Not a medical diagnosis</span>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onJumpToBooking();
                }}
                className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Book a Session</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open PhysioCare Clinic Assistant"
          className="inline-flex items-center gap-2 px-4 py-3 bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold rounded-full shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2"
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">Clinic Assistant</span>
        </button>
      )}
    </div>
  );
};
