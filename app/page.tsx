'use client';

import { useCallback, useEffect, useState } from 'react';
import { getPosts, mapApiPost } from '@/lib/api';
import CreatePost from '@/components/CreatePost';
import PostCard from '@/components/PostCard';
import { useStore } from '@/store/useStore';

export default function FeedPage() {
  const posts = useStore((s) => s.posts);
  const user = useStore((s) => s.user);
  const authUser = useStore((s) => s.authUser);
  const [feedError, setFeedError] = useState('');

  const refreshFeed = useCallback(async () => {
    if (!authUser?.token) return;
    try {
      const response = await getPosts();
      useStore.setState({ posts: response.posts.map(mapApiPost) });
      setFeedError('');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Could not refresh the feed');
    }
  }, [authUser?.token]);

  useEffect(() => {
    if (!authUser?.token) return;
    const initialRefresh = window.setTimeout(() => void refreshFeed(), 0);
    const interval = window.setInterval(() => void refreshFeed(), 5000);
    const handleFocus = () => void refreshFeed();
    window.addEventListener('focus', handleFocus);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(initialRefresh);
      window.removeEventListener('focus', handleFocus);
    };
  }, [authUser?.token, refreshFeed]);

  return (
    <div className="feed-page">
      <div className="feed-header glass">
        <div className="feed-header-inner">
          <h1 className="feed-title gradient-text">Nexus</h1>
          <span className="feed-avatar">{user.avatar}</span>
        </div>
      </div>
      <div className="feed-content">
        <CreatePost />
        {feedError && <p className="text-xs text-amber-400" role="status">{feedError} — showing saved posts.</p>}
        {posts.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
        <div className="feed-end">
          You&apos;re all caught up \u2728
        </div>
      </div>
    </div>
  );
}
