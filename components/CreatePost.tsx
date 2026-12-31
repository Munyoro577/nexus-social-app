'use client';

import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { haptic } from '@/lib/haptics';
import { createRemotePost, getPosts, mapApiPost } from '@/lib/api';
import { getStoredAuth } from '@/lib/auth';

export default function CreatePost() {
  const [content, setContent] = useState('');
  const [error, setError] = useState('');
  const [posting, setPosting] = useState(false);
  const addPost = useStore((s) => s.addPost);

  const handlePost = async () => {
    if (!content.trim()) return;
    setError('');
    haptic('success');
    const text = content.trim();
    const session = getStoredAuth();
    if (!session?.token) {
      addPost(text);
      setContent('');
      return;
    }
    setPosting(true);
    try {
      await createRemotePost(text);
      const response = await getPosts();
      useStore.setState({ posts: response.posts.map(mapApiPost) });
      setContent('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish post');
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="p-4 rounded-2xl" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
      <div className="flex gap-3">
        <span className="text-2xl">{useStore((s) => s.user.avatar)}</span>
        <div className="flex-1">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="What's on your mind?"
            rows={2}
            className="w-full bg-transparent text-sm resize-none outline-none placeholder:opacity-50"
            style={{ color: 'var(--text)' }}
          />
          <div className="flex items-center justify-between mt-2">
            <div className="flex gap-2 text-lg">
              <button onClick={() => haptic('light')} className="opacity-50 hover:opacity-100">\ud83d\udcf7</button>
              <button onClick={() => haptic('light')} className="opacity-50 hover:opacity-100">\ud83d\udc99</button>
              <button onClick={() => haptic('light')} className="opacity-50 hover:opacity-100">\ud83c\udfa4</button>
            </div>
            <button
              onClick={handlePost}
              disabled={!content.trim() || posting}
              className="px-4 py-1.5 rounded-full text-sm font-medium disabled:opacity-30"
              style={{ background: 'var(--gradient)', color: '#fff' }}
            >
              {posting ? 'Posting…' : 'Post'}
            </button>
          </div>
          {error && <p className="mt-2 text-xs text-red-400" role="alert">{error}</p>}
        </div>
      </div>
    </div>
  );
}
