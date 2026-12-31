import { describe, expect, it } from 'vitest';
import {
  getNextStep,
  getPrevStep,
  getStepNumber,
  isLastStepBeforeComplete,
} from '@/lib/onboarding';
import { mapApiPost } from '@/lib/api';

describe('onboarding flow', () => {
  it('moves forward and backward through canonical steps', () => {
    expect(getNextStep('welcome')).toBe('account');
    expect(getNextStep('privacy')).toBe('complete');
    expect(getPrevStep('account')).toBe('welcome');
    expect(getPrevStep('welcome')).toBeNull();
  });

  it('reports completion and step positions', () => {
    expect(isLastStepBeforeComplete('privacy')).toBe(true);
    expect(isLastStepBeforeComplete('profile')).toBe(false);
    expect(getStepNumber('welcome')).toBe(1);
    expect(getStepNumber('complete')).toBe(8);
  });

  it('maps shared feed posts to the UI model', () => {
    const post = mapApiPost({
      id: 'post-id',
      author_id: 'user-id',
      display_name: 'Nexus User',
      avatar_text: 'N',
      body: 'Hello from another device',
      media_url: null,
      likes_count: 2,
      comments_count: 1,
      liked: 1,
      created_at: '2026-12-31 18:00:00',
    });

    expect(post.source).toBe('remote');
    expect(post.userName).toBe('Nexus User');
    expect(post.content).toBe('Hello from another device');
    expect(post.liked).toBe(true);
    expect(post.timestamp).toBe(Date.parse('2026-12-31T18:00:00Z'));
  });
});
