import { Link, Outlet } from '@tanstack/react-router';
import { Bomb, ShieldAlert, Trophy } from 'lucide-react';

export function RootLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-mono text-sm font-bold tracking-wider text-amber-400"
          >
            <Bomb className="size-5 text-red-500" />
            <span>BOMB TYPE</span>
            <span className="hidden rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400 sm:inline">
              PROGRAMMER EDITION
            </span>
          </Link>

          <nav className="flex items-center gap-1" aria-label="Main navigation">
            <Link
              to="/"
              activeOptions={{ exact: true }}
              className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100"
              activeProps={{
                className:
                  'flex items-center gap-1.5 rounded-md bg-zinc-800 px-3 py-1.5 text-sm font-medium text-amber-400',
              }}
            >
              <Bomb className="size-4" />
              <span>Game</span>
            </Link>

            <Link
              to="/leaderboard"
              className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100"
              activeProps={{
                className:
                  'flex items-center gap-1.5 rounded-md bg-zinc-800 px-3 py-1.5 text-sm font-medium text-amber-400',
              }}
            >
              <Trophy className="size-4" />
              <span>Leaderboard</span>
            </Link>

            <Link
              to="/admin"
              className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100"
              activeProps={{
                className:
                  'flex items-center gap-1.5 rounded-md bg-zinc-800 px-3 py-1.5 text-sm font-medium text-amber-400',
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
