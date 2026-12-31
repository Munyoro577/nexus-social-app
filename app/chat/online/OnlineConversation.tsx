'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useStore } from '@/store/useStore';
import { getConversations, getMessages, sendRemoteMessage, type ApiConversation, type ApiMessage } from '@/lib/api';
import { formatTimestamp } from '@/lib/utils';
import { haptic } from '@/lib/haptics';

export default function OnlineConversation() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const conversationId = searchParams.get('conversationId') || '';
  const authUser = useStore((state) => state.authUser);
  const [conversation, setConversation] = useState<ApiConversation | null>(null);
  const [messages, setMessages] = useState<ApiMessage[]>([]);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    if (!authUser?.token || !conversationId) return;
    try {
      const [conversationResult, messageResult] = await Promise.all([getConversations(), getMessages(conversationId)]);
      setConversation(conversationResult.conversations.find((item) => item.id === conversationId) || null);
      setMessages(messageResult.messages);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh this conversation');
    }
  }, [authUser?.token, conversationId]);

  useEffect(() => {
    if (!authUser?.token) {
      router.replace('/auth');
      return;
    }
    const initialRefresh = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(() => void refresh(), 3000);
    return () => {
      window.clearTimeout(initialRefresh);
      window.clearInterval(timer);
    };
  }, [authUser?.token, refresh, router]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async () => {
    const body = input.trim();
    if (!body || sending) return;
    setSending(true);
    setError('');
    haptic('light');
    try {
      await sendRemoteMessage(conversationId, body);
      setInput('');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message');
    } finally {
      setSending(false);
    }
  };

  if (!conversationId) {
    return <div className="p-8 text-center" style={{ color: 'var(--muted)' }}>Conversation not found.</div>;
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg)' }}>
      <header className="glass sticky top-0 z-30 border-b" style={{ borderColor: 'var(--border)' }}>
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center gap-3">
          <Link href="/chat" onClick={() => haptic('light')} aria-label="Back to chats">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
          </Link>
          <span className="text-2xl">{conversation?.contact_avatar || '👤'}</span>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate">{conversation?.contact_name || 'Conversation'}</div>
            <div className="text-xs" style={{ color: 'var(--muted)' }}>Shared chat · updates live</div>
          </div>
        </div>
      </header>
      <main className="flex-1 overflow-y-auto max-w-lg mx-auto w-full px-4 py-4 space-y-2 pb-36">
        {messages.map((message) => {
          const mine = message.sender_id === authUser?.id;
          return (
            <div key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? 'rounded-br-sm' : 'rounded-bl-sm'}`}
                style={mine
                  ? { background: 'var(--gradient)', color: '#fff' }
                  : { background: 'var(--card)', color: 'var(--text)', border: '1px solid var(--border)' }}
              >
                {message.body}
                <div className={`text-[8px] mt-0.5 ${mine ? 'text-white/50' : ''}`} style={!mine ? { color: 'var(--muted)' } : {}}>
                  {formatTimestamp(Date.parse(message.created_at.replace(' ', 'T') + 'Z'))}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
        {error && <p className="text-xs text-red-400" role="alert">{error}</p>}
      </main>
      <div className="fixed bottom-0 left-0 right-0 glass border-t z-40" style={{ borderColor: 'var(--border)' }}>
        <div className="max-w-lg mx-auto flex items-center gap-2 px-4 py-3 pb-[calc(72px+env(safe-area-inset-bottom))]">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && void handleSend()}
            placeholder="Type a message..."
            className="flex-1 px-4 py-2.5 rounded-full text-sm outline-none"
            style={{ background: 'var(--card)', color: 'var(--text)' }}
          />
          <button
            onClick={() => void handleSend()}
            disabled={!input.trim() || sending}
            aria-label="Send message"
            className="w-10 h-10 rounded-full flex items-center justify-center disabled:opacity-30"
            style={{ background: 'var(--gradient)', color: '#fff' }}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 10l7-7m0 0l7 7m-7-7v18" /></svg>
          </button>
        </div>
      </div>
    </div>
  );
}
