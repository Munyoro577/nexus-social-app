import { getStoredAuth } from '@/lib/auth';
import type { Comment, Post } from '@/store/useStore';

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const session = getStoredAuth();
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
      ...options.headers,
    },
  });

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.message || 'Request failed');
  }
  return body as T;
}

export async function signUp(email: string, password: string, name: string) {
  const username = (name || email.split('@')[0]).toLowerCase().replace(/[^a-z0-9_]/g, '_');
  return apiRequest<{ token: string; user: { id: string; email: string; username: string } }>('/api/auth/sign-up', {
    method: 'POST',
    body: JSON.stringify({ email, username, password }),
  });
}

export async function signIn(email: string, password: string) {
  return apiRequest<{ token: string; user: { id: string; email: string; username: string } }>('/api/auth/sign-in', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export interface ApiPost {
  id: string;
  author_id: string;
  display_name: string;
  avatar_text: string;
  body: string;
  media_url: string | null;
  likes_count: number;
  comments_count: number;
  liked: number;
  created_at: string;
}

export interface ApiComment {
  id: string;
  body: string;
  created_at: string;
  display_name: string;
  avatar_text: string;
}

export function mapApiPost(post: ApiPost): Post {
  return {
    id: post.id,
    userId: post.author_id,
    userName: post.display_name,
    userAvatar: post.avatar_text || post.display_name.slice(0, 1),
    content: post.body,
    image: post.media_url || undefined,
    timestamp: Date.parse(post.created_at.replace(' ', 'T') + (post.created_at.includes('Z') ? '' : 'Z')),
    likes: post.likes_count,
    liked: Boolean(post.liked),
    commentsCount: post.comments_count,
    comments: [],
    source: 'remote',
  };
}

export function mapApiComment(comment: ApiComment): Comment {
  return {
    id: comment.id,
    userName: comment.display_name,
    userAvatar: comment.avatar_text || comment.display_name.slice(0, 1),
    content: comment.body,
    timestamp: Date.parse(comment.created_at.replace(' ', 'T') + (comment.created_at.includes('Z') ? '' : 'Z')),
  };
}

export async function getPosts() {
  return apiRequest<{ posts: ApiPost[] }>('/api/posts');
}

export async function getComments(postId: string) {
  return apiRequest<{ comments: ApiComment[] }>(`/api/posts/${encodeURIComponent(postId)}/comments`);
}

export async function createComment(postId: string, body: string) {
  return apiRequest<{ id: string }>(`/api/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
}

export async function createRemotePost(body: string) {
  return apiRequest<{ id: string }>('/api/posts', {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
}

export async function toggleRemoteLike(postId: string) {
  return apiRequest<{ liked: boolean }>(`/api/posts/${encodeURIComponent(postId)}/like`, {
    method: 'POST',
    body: '{}',
  });
}

export interface ApiContact {
  id: string;
  username: string;
  display_name: string;
  avatar_text: string;
}

export interface ApiConversation {
  id: string;
  contact_id: string;
  contact_name: string;
  contact_avatar: string;
  last_message: string | null;
  last_message_time: string | null;
}

export interface ApiMessage {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

export async function searchContacts(query: string) {
  return apiRequest<{ users: ApiContact[] }>(`/api/users/search?q=${encodeURIComponent(query)}`);
}

export async function getConversations() {
  return apiRequest<{ conversations: ApiConversation[] }>('/api/messages/conversations');
}

export async function createConversation(participantId: string) {
  return apiRequest<{ id: string }>('/api/messages/conversations', {
    method: 'POST',
    body: JSON.stringify({ participantIds: [participantId] }),
  });
}

export async function getMessages(conversationId: string) {
  return apiRequest<{ messages: ApiMessage[] }>(`/api/messages/${encodeURIComponent(conversationId)}`);
}

export async function sendRemoteMessage(conversationId: string, body: string) {
  return apiRequest<{ id: string; senderId: string; body: string }>(`/api/messages/${encodeURIComponent(conversationId)}`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
}
