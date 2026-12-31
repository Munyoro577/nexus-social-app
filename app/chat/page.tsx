'use client';

import { useCallback, useEffect, useState } from 'react';
import { useStore } from '@/store/useStore';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { haptic } from '@/lib/haptics';
import { formatTimestamp } from '@/lib/utils';
import { createConversation, getConversations, searchContacts, type ApiContact, type ApiConversation } from '@/lib/api';

export default function ChatListPage() {
  const router = useRouter();
  const chats = useStore((s) => s.chats);
  const e2eEnabled = useStore((s) => s.e2eEncryption);
  const authUser = useStore((s) => s.authUser);
  const [onlineChats, setOnlineChats] = useState<ApiConversation[]>([]);
  const [query, setQuery] = useState('');
  const [contacts, setContacts] = useState<ApiContact[]>([]);
  const [error, setError] = useState('');

  const refreshConversations = useCallback(async () => {
    if (!authUser?.token) return;
    try {
      const result = await getConversations();
      setOnlineChats(result.conversations);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load conversations');
    }
  }, [authUser?.token]);

  useEffect(() => {
    if (!authUser?.token) return;
    const initialRefresh = window.setTimeout(() => void refreshConversations(), 0);
    const timer = window.setInterval(() => void refreshConversations(), 5000);
    return () => {
      window.clearTimeout(initialRefresh);
      window.clearInterval(timer);
    };
  }, [authUser?.token, refreshConversations]);

  useEffect(() => {
    if (!authUser?.token || query.trim().length < 2) {
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      searchContacts(query.trim())
        .then((result) => { if (active) setContacts(result.users); })
        .catch((err: unknown) => {
          if (active) setError(err instanceof Error ? err.message : 'Could not search accounts');
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [authUser?.token, query]);

  const startConversation = async (contact: ApiContact) => {
    try {
      const { id } = await createConversation(contact.id);
      setQuery('');
      setContacts([]);
      router.push(`/chat/online?conversationId=${encodeURIComponent(id)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start conversation');
    }
  };

  return (
    <div className="min-h-screen pb-20" style={{ background: 'var(--bg)' }}>
      <div className="glass sticky top-0 z-30 border-b" style={{ borderColor: 'var(--border)' }}>
        <div className="max-w-lg mx-auto px-4 py-3">
          <h1 className="text-xl font-bold gradient-text">Chats</h1>
        </div>
      </div>
      <div className="max-w-lg mx-auto px-4 py-4 space-y-2">
        {authUser?.token && (
          <div className="space-y-2 pb-2">
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                if (event.target.value.trim().length < 2) setContacts([]);
              }}
              placeholder="Find someone by name or username"
              aria-label="Find someone to chat with"
              className="w-full px-4 py-3 rounded-xl text-sm outline-none"
              style={{ background: 'var(--card)', color: 'var(--text)', border: '1px solid var(--border)' }}
            />
            {contacts.map((contact) => (
              <button
                key={contact.id}
                type="button"
                onClick={() => startConversation(contact)}
                className="w-full text-left flex items-center gap-3 p-3 rounded-xl"
                style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
              >
                <span className="text-xl">{contact.avatar_text || '👤'}</span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{contact.display_name}</span>
                  <span className="block text-xs" style={{ color: 'var(--muted)' }}>@{contact.username}</span>
                </span>
              </button>
            ))}
            {error && <p className="text-xs text-red-400" role="alert">{error}</p>}
            {onlineChats.map((chat) => (
              <Link
                key={chat.id}
                href={`/chat/online?conversationId=${encodeURIComponent(chat.id)}`}
                onClick={() => haptic('light')}
                className="flex items-center gap-3 p-3 rounded-xl transition-all hover:opacity-80"
                style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
              >
                <span className="text-2xl">{chat.contact_avatar || '👤'}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium truncate">{chat.contact_name}</span>
                  <span className="block text-xs truncate" style={{ color: 'var(--muted)' }}>
                    {chat.last_message || 'Start a conversation'}
                    {chat.last_message_time ? ` · ${formatTimestamp(Date.parse(chat.last_message_time + 'Z'))}` : ''}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
        {!authUser?.token && chats.map((c) => (
          <Link
            key={c.id}
            href={`/chat/${c.id}`}
            onClick={() => haptic('light')}
            className="flex items-center gap-3 p-3 rounded-xl transition-all hover:opacity-80"
            style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
          >
            <div className="relative">
              <span className="text-2xl">{c.contactAvatar}</span>
              {c.online && <div className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-green-500 border-2" style={{ borderColor: 'var(--card)' }} />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-sm font-medium truncate">{c.contactName}</span>
                {e2eEnabled && <span className="text-[10px]" style={{ color: 'var(--accent)' }}>\ud83d\udd12</span>}
              </div>
              <div className="text-xs truncate" style={{ color: 'var(--muted)' }}>{c.lastMessage} \u00b7 {formatTimestamp(c.lastMessageTime)}</div>
            </div>
            {c.unread > 0 && (
              <div className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white" style={{ background: 'var(--accent)' }}>
                {c.unread}
              </div>
            )}
          </Link>
        ))}
        {authUser?.token && onlineChats.length === 0 && !query && (
          <p className="py-8 text-center text-sm" style={{ color: 'var(--muted)' }}>Search for someone to start a shared chat.</p>
        )}
      </div>
    </div>
  );
}
