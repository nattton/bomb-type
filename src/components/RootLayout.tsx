import { Link, Outlet } from '@tanstack/react-router';
import { Bomb, ShieldAlert, Sparkles, Trophy } from 'lucide-react';

export function RootLayout() {
  return (
    <div className="relative min-h-screen flex flex-col overflow-x-hidden text-slate-50">
      {/* Ambient ttb spark x Sparktopia EDM floating gradient blobs */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="animate-spark-blob absolute -top-28 -left-24 size-[420px] rounded-full bg-[#0050f0]/25 blur-[110px]" />
        <div className="animate-spark-blob-delayed absolute top-1/4 -right-24 size-[380px] rounded-full bg-[#f68b1f]/20 blur-[110px]" />
        <div className="animate-spark-blob absolute -bottom-32 left-1/3 size-[440px] rounded-full bg-[#4d84f5]/20 blur-[120px]" />
      </div>

      <header className="sticky top-0 z-20 border-b border-[#4d84f5]/20 bg-[#001433]/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Link to="/" className="flex items-center gap-3 group">
            <img
              src="/logo.jpg"
              alt="BOMB TYPE: Office Edition"
              className="size-10 rounded-xl object-cover ring-1 ring-[#f68b1f]/50 shadow-[0_0_18px_rgba(246,139,31,0.35)] transition group-hover:scale-105"
            />
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-black tracking-wider text-white">
                  BOMB TYPE
                </span>
                <span className="hidden items-center gap-1 rounded-full border border-[#f68b1f]/50 bg-[#f68b1f]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#f9ae62] sm:inline-flex">
                  <Sparkles className="size-3" />
                  Sparktopia EDM Party 2026
                </span>
              </div>
              <span className="text-[10px] font-medium tracking-wide text-[#4d84f5]">
                ttb spark · Office Edition
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-1.5" aria-label="Main navigation">
            <Link
              to="/"
              activeOptions={{ exact: true }}
              className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold text-slate-300 transition hover:bg-[#002d63]/70 hover:text-white"
              activeProps={{
                className:
                  'flex items-center gap-1.5 rounded-full bg-[#0050f0] px-3.5 py-1.5 text-sm font-semibold text-white shadow-[0_0_18px_rgba(0,80,240,0.5)]',
              }}
            >
              <Bomb className="size-4" />
              <span>Game</span>
            </Link>

            <Link
              to="/leaderboard"
              className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold text-slate-300 transition hover:bg-[#002d63]/70 hover:text-white"
              activeProps={{
                className:
                  'flex items-center gap-1.5 rounded-full bg-[#0050f0] px-3.5 py-1.5 text-sm font-semibold text-white shadow-[0_0_18px_rgba(0,80,240,0.5)]',
              }}
            >
              <Trophy className="size-4" />
              <span>Leaderboard</span>
            </Link>

            <Link
              to="/admin"
              className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold text-slate-300 transition hover:bg-[#002d63]/70 hover:text-white"
              activeProps={{
                className:
                  'flex items-center gap-1.5 rounded-full bg-[#0050f0] px-3.5 py-1.5 text-sm font-semibold text-white shadow-[0_0_18px_rgba(0,80,240,0.5)]',
              }}
            >
              <ShieldAlert className="size-4" />
              <span>Admin</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
