import { useEffect, useState, useSyncExternalStore } from 'react';
import { SessionWarningDialog } from './screens/session-warning-dialog.tsx';
import { nextCheck, phaseAt } from './session-clock.ts';
import { checkSessionEnd, extendSession, sessionClock } from './session.ts';
import { useUnsaved } from './use-unsaved.ts';

/** Warns before the session ends, and leaves the page when it has ended. */
export function SessionWarning() {
  const times = useSyncExternalStore(sessionClock.subscribe, sessionClock.read);
  const hasUnsaved = useUnsaved().length > 0;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!times) return;
    const { askServer, waitMs } = nextCheck(times, Date.now());
    if (askServer) void checkSessionEnd();
    const timer = setTimeout(() => setNow(Date.now()), waitMs);
    return () => clearTimeout(timer);
  }, [times, now]);

  if (!times) return null;
  // `now` is older than an answer that has just arrived.
  const seenAt = Math.max(now, times.activeAt);
  const phase = phaseAt(times, seenAt);
  if (phase.kind === 'active' || phase.kind === 'ended') return null;
  if (phase.kind === 'final' && times.dismissed) return null;
  return (
    <SessionWarningDialog
      // Another kind is another message, which has to be read out too.
      key={phase.kind}
      kind={phase.kind}
      minutes={Math.max(1, Math.ceil((phase.endsAt - seenAt) / 60_000))}
      hasUnsaved={hasUnsaved}
      onStay={extendSession}
      onDismiss={() => sessionClock.dismiss()}
    />
  );
}
