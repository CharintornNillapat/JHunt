export default function JobsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse motion-reduce:animate-none">
      {/* Filter Toolbar Skeleton */}
      <div className="p-4 sm:p-5 rounded-2xl border border-white/[0.07] bg-[#0c0d12] space-y-4">
        <div className="h-11 w-full rounded-xl bg-zinc-900 border border-white/[0.06]" />
        <div className="flex flex-wrap gap-2">
          <div className="h-10 w-16 rounded-lg bg-zinc-900 border border-white/[0.06]" />
          <div className="h-10 w-24 rounded-lg bg-zinc-900 border border-white/[0.06]" />
          <div className="h-10 w-24 rounded-lg bg-zinc-900 border border-white/[0.06]" />
          <div className="h-10 w-28 rounded-lg bg-zinc-900 border border-white/[0.06]" />
          <div className="h-10 w-20 rounded-lg bg-zinc-900 border border-white/[0.06]" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.05]">
          <div className="flex gap-2">
            <div className="h-10 w-20 rounded-lg bg-zinc-900 border border-white/[0.06]" />
            <div className="h-10 w-24 rounded-lg bg-zinc-900 border border-white/[0.06]" />
            <div className="h-10 w-24 rounded-lg bg-zinc-900 border border-white/[0.06]" />
          </div>
          <div className="h-10 w-44 rounded-lg bg-zinc-900 border border-white/[0.06]" />
        </div>
      </div>

      {/* Job Card Grid Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="p-5 rounded-xl border border-white/[0.07] bg-[#0d0e12] space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2 flex-1">
                <div className="flex gap-2">
                  <div className="h-5 w-16 rounded bg-zinc-800/80" />
                  <div className="h-5 w-20 rounded bg-zinc-800/60" />
                </div>
                <div className="h-5 w-3/4 rounded bg-zinc-800" />
                <div className="h-4 w-1/2 rounded bg-zinc-900" />
              </div>
              <div className="h-6 w-24 rounded bg-zinc-800/70" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <div className="h-7 w-16 rounded bg-zinc-900" />
              <div className="h-7 w-20 rounded bg-zinc-900" />
              <div className="h-7 w-14 rounded bg-zinc-900" />
            </div>
            <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between">
              <div className="h-4 w-24 rounded bg-zinc-900" />
              <div className="h-10 w-40 rounded-lg bg-zinc-800" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
