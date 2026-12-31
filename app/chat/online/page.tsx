import { Suspense } from 'react';
import OnlineConversation from './OnlineConversation';

export default function OnlineChatPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center" style={{ color: 'var(--muted)' }}>Loading conversation…</div>}>
      <OnlineConversation />
    </Suspense>
  );
}
