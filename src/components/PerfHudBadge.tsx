import type { PerfSnapshot } from '../game/perfDiagnostics';

export function PerfHudBadge({
  visible,
  snapshot,
}: {
  visible: boolean;
  snapshot: PerfSnapshot | null;
}) {
  if (!visible || !snapshot) return null;

  const fpsColor =
    snapshot.fps >= 50
      ? 'text-emerald-300'
      : snapshot.fps >= 30
        ? 'text-amber-300'
        : 'text-rose-300';

  return (
    <div
      className="fixed bottom-2 right-2 z-20 pointer-events-none rounded-lg bg-[#04111d]/85 border border-[#1f4263] px-2.5 py-1 text-[10px] font-mono-num text-slate-300 shadow-lg flex items-center gap-2"
      aria-hidden="true"
    >
      <span className={`font-extrabold ${fpsColor}`}>{snapshot.fps} FPS</span>
      <span className="text-slate-400">
        {snapshot.avgFrameMs.toFixed(1)}ms (pico {snapshot.worstFrameMs.toFixed(0)}ms)
      </span>
      <span className="text-cyan-300">
        {snapshot.islandsCount}I · {snapshot.enemiesCount}E · {snapshot.botShipsCount}B
      </span>
      <span className="uppercase text-amber-300 font-bold">{snapshot.tierLabel}</span>
    </div>
  );
}
