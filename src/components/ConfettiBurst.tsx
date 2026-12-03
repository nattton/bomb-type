import { useEffect, useRef } from 'react';

interface ConfettiBurstProps {
  triggerKey: number;
  durationMs?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  tilt: number;
  tiltSpeed: number;
}

const COLORS = [
  '#0050f0', // ttb blue
  '#4d84f5', // ttb sky blue
  '#f68b1f', // ttb spark orange
  '#f9ae62', // ttb warm amber
  '#22d3ee', // edm neon cyan
  '#34d399', // emerald
  '#ffffff', // pure white spark
];

export function ConfettiBurst({ triggerKey, durationMs = 4500 }: ConfettiBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const width = window.innerWidth;
    const height = window.innerHeight;
    const particles: Particle[] = [];

    // Launch bursts from left, center, and right
    const origins = [
      { x: width * 0.15, y: height * 0.35, vxBias: 4 },
      { x: width * 0.5, y: height * 0.25, vxBias: 0 },
      { x: width * 0.85, y: height * 0.35, vxBias: -4 },
    ];

    origins.forEach((origin) => {
      for (let i = 0; i < 45; i += 1) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
        const speed = 5 + Math.random() * 10;
        particles.push({
          x: origin.x + (Math.random() - 0.5) * 40,
          y: origin.y + (Math.random() - 0.5) * 30,
          vx: Math.cos(angle) * speed + origin.vxBias,
          vy: Math.sin(angle) * speed - 2,
          size: 6 + Math.random() * 6,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          rotation: Math.random() * Math.PI * 2,
          rotationSpeed: (Math.random() - 0.5) * 0.2,
          tilt: Math.random() * Math.PI,
          tiltSpeed: 0.08 + Math.random() * 0.08,
        });
      }
    });

    const startedAt = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const elapsed = now - startedAt;
      if (elapsed > durationMs) {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        return;
      }

      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const fade = elapsed > durationMs - 1000 ? Math.max(0, (durationMs - elapsed) / 1000) : 1;

      for (const p of particles) {
        p.vy += 0.22; // gravity
        p.vx *= 0.99; // drag
        p.x += p.vx + Math.sin(p.tilt) * 0.6;
        p.y += p.vy;
        p.rotation += p.rotationSpeed;
        p.tilt += p.tiltSpeed;

        if (p.y > window.innerHeight + 30) continue;

        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        const wobbleH = Math.max(2, Math.abs(Math.cos(p.tilt)) * p.size * 0.65);
        ctx.fillRect(-p.size / 2, -wobbleH / 2, p.size, wobbleH);
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [triggerKey, durationMs]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  );
}
