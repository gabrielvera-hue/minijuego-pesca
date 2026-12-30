import { useEffect, useState } from 'react';
import { getNextArgentinaMidnightMs } from '../game/constants.ts';

interface CountdownClockProps {
  targetMs?: number;
}

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function CountdownClock({ targetMs }: CountdownClockProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const endMs = targetMs ?? getNextArgentinaMidnightMs(new Date(nowMs));
  const remaining = Math.max(0, endMs - nowMs);

  return <span className="tabular-nums">{formatRemaining(remaining)}</span>;
}
