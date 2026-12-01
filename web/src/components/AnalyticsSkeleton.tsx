export default function AnalyticsSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading market analytics">
      {/* Market Demand Explorer Skeleton */}
      <div className="border border-white/[0.08] bg-[#0c0d12] rounded-2xl p-6 space-y-5 animate-pulse motion-reduce:animate-none">
        <div className="space-y-2 pb-4 border-b border-white/[0.06]">
          <div className="h-6 w-56 rounded bg-zinc-800/80" />
          <div className="h-3.5 w-80 rounded bg-zinc-900" />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[72, 104, 112, 108, 128].map((w, idx) => (
            <div
              key={idx}
              className="h-11 rounded-xl bg-zinc-900 border border-white/[0.06] shrink-0"
              style={{ width: `${w}px` }}
            />
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {[96, 84, 88, 92, 72].map((w, idx) => (
            <div
              key={idx}
              className="h-11 rounded-lg bg-zinc-900/70 border border-white/[0.05]"
              style={{ width: `${w}px` }}
            />
          ))}
        </div>

        <div className="space-y-3 pt-2">
          {[88, 76, 68, 60, 52, 46, 38, 30].map((width, idx) => (
            <div
              key={idx}
              className="grid grid-cols-12 items-center gap-3 py-2.5 px-3 rounded-xl bg-zinc-900/30 border border-white/[0.04]"
            >
              <div className="col-span-3 h-3.5 rounded bg-zinc-800/70" />
              <div className="col-span-5">
                <div
                  className="h-2.5 rounded-full bg-cyan-500/20"
                  style={{ width: `${width}%` }}
                />
              </div>
              <div className="col-span-2 h-3.5 rounded bg-zinc-800/60" />
              <div className="col-span-2 h-9 rounded-lg bg-zinc-900" />
            </div>
          ))}
        </div>
      </div>

      {/* Compensation Benchmarks Table Skeleton */}
      <div className="border border-white/[0.08] bg-[#0c0d12] rounded-2xl p-6 space-y-4 animate-pulse motion-reduce:animate-none">
        <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
          <div className="h-5 w-64 rounded bg-zinc-800/80" />
          <div className="h-3.5 w-32 rounded bg-zinc-900" />
        </div>
        <div className="divide-y divide-white/[0.05]">
          {[90, 78, 70, 62, 54, 46].map((width, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-3 py-3 items-center">
              <div className="col-span-3 h-3.5 rounded bg-zinc-800/70" />
              <div className="col-span-4 flex items-center gap-3">
                <div className="h-3.5 w-24 rounded bg-cyan-500/20" />
                <div className="h-2 flex-1 rounded-full bg-zinc-900">
                  <div
                    className="h-full rounded-full bg-cyan-500/20"
                    style={{ width: `${width}%` }}
                  />
                </div>
              </div>
              <div className="col-span-3 h-3.5 rounded bg-zinc-800/50" />
              <div className="col-span-2 h-3.5 rounded bg-zinc-900" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SkillGapSkeleton() {
  return (
    <div
      className="border border-white/[0.08] bg-[#0c0d12] rounded-2xl animate-pulse motion-reduce:animate-none p-6 sm:p-8 min-h-[420px] flex flex-col justify-between"
      aria-busy="true"
      aria-label="Loading stack benchmark workspace"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/[0.06]">
        <div className="space-y-2">
          <div className="h-5 w-44 rounded bg-cyan-500/20" />
          <div className="h-7 w-60 rounded bg-zinc-800/80" />
          <div className="h-3.5 w-80 rounded bg-zinc-900" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 py-6">
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-zinc-900 border border-white/[0.06]" />
            ))}
          </div>
          <div className="h-11 w-full rounded-xl bg-zinc-900/80" />
          <div className="flex flex-wrap gap-2">
            {[72, 88, 64, 80, 96].map((w, i) => (
              <div
                key={i}
                className="h-11 rounded-md bg-zinc-900/70"
                style={{ width: `${w}px` }}
              />
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-zinc-900/40 border border-white/[0.06] rounded-xl p-5 flex flex-col justify-center space-y-3">
          <div className="h-4 w-32 rounded bg-zinc-800/70" />
          <div className="h-3.5 w-full rounded bg-zinc-900" />
          <div className="h-3.5 w-3/4 rounded bg-zinc-900" />
        </div>
      </div>
    </div>
  );
}
