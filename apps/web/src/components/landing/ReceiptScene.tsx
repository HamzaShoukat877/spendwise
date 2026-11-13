'use client';

import { useEffect, useRef } from 'react';
import { DEMO_RECEIPTS } from './content';
import { Receipt } from './Receipt';
import s from './landing.module.css';

/**
 * The hero's 3D scene: receipts floating in CSS 3D space, lit by a light that follows the pointer.
 *
 * Why CSS 3D and not WebGL: the objects are flat paper, so real DOM text stays crisp, selectable
 * and readable by screen readers; the whole scene costs ~3 KB of JS and no GPU context.
 * Lighting is a Lambert term computed per receipt from its orientation (see `shade`).
 */

interface Placement {
  x: number; // px, from scene centre
  y: number;
  z: number;
  rx: number; // degrees
  ry: number;
  rz: number;
  bob: number; // float amplitude in px
  phase: number;
}

const PLACEMENTS: Placement[] = [
  { x: -120, y: -60, z: 40, rx: 8, ry: 18, rz: -7, bob: 10, phase: 0 },
  { x: 150, y: -120, z: -120, rx: -6, ry: -22, rz: 5, bob: 14, phase: 1.7 },
  { x: 110, y: 120, z: 90, rx: 12, ry: -10, rz: 9, bob: 9, phase: 3.1 },
  { x: -190, y: 150, z: -180, rx: -10, ry: 26, rz: -12, bob: 12, phase: 4.4 },
];

const DEG = Math.PI / 180;

/** Brightness of a plane rotated by (rx, ry) under a light from direction (lx, ly, 1). 0.55–1.05. */
function shade(rxDeg: number, ryDeg: number, lx: number, ly: number) {
  const rx = rxDeg * DEG;
  const ry = ryDeg * DEG;
  const n = [Math.sin(ry) * Math.cos(rx), -Math.sin(rx), Math.cos(ry) * Math.cos(rx)] as const;
  const len = Math.hypot(lx, ly, 1);
  const lambert = Math.max(0, (n[0] * lx + n[1] * -ly + n[2]) / len);
  return 0.55 + lambert * 0.5;
}

export default function ReceiptScene() {
  const sceneRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const scene = sceneRef.current;
    const stage = stageRef.current;
    if (!scene || !stage) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const lowPower = (navigator.hardwareConcurrency ?? 8) <= 2 || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    const animate = !reduced && !lowPower;

    // Pointer target (-1..1) and eased current value.
    const target = { x: 0.25, y: -0.15 };
    const current = { ...target };
    let drag: { startX: number; startTarget: number } | null = null;
    let visible = true;
    let raf = 0;
    const t0 = performance.now();
    // Responsive spread: CSS sets --spread per breakpoint, the scene reads it on resize.
    let spread = 1;
    const readSpread = () => {
      spread = Number(getComputedStyle(scene).getPropertyValue('--spread')) || 1;
      kick();
    };

    const render = (now: number) => {
      const ease = animate ? 0.08 : 1;
      current.x += (target.x - current.x) * ease;
      current.y += (target.y - current.y) * ease;
      const t = (now - t0) / 1000;

      const stageRy = current.x * 16;
      const stageRx = -current.y * 10;
      stage.style.transform = `rotateX(${stageRx}deg) rotateY(${stageRy}deg)`;

      PLACEMENTS.forEach((p, i) => {
        const el = itemRefs.current[i];
        if (!el) return;
        const float = animate ? Math.sin(t * 0.9 + p.phase) * p.bob : 0;
        const wobble = animate ? Math.sin(t * 0.6 + p.phase) * 2 : 0;
        el.style.transform = `translate3d(${p.x * spread}px, ${(p.y + float) * spread}px, ${p.z * spread}px) rotateX(${p.rx + wobble}deg) rotateY(${p.ry}deg) rotateZ(${p.rz}deg)`;
        const b = shade(p.rx + stageRx, p.ry + stageRy, current.x * 1.6, current.y * 1.6);
        el.style.setProperty('--shade', b.toFixed(3));
        el.style.setProperty('--spec-x', `${50 + current.x * 40 - p.ry}%`);
        el.style.setProperty('--spec-y', `${40 + current.y * 40 + p.rx}%`);
      });

      const settled = Math.abs(target.x - current.x) < 0.001 && Math.abs(target.y - current.y) < 0.001;
      if (visible && (animate || !settled)) raf = requestAnimationFrame(render);
      else raf = 0;
    };
    const kick = () => {
      if (!raf && visible) raf = requestAnimationFrame(render);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        if (!drag) return;
        target.x = Math.max(-1, Math.min(1, drag.startTarget + (e.clientX - drag.startX) / 160));
      } else {
        const r = scene.getBoundingClientRect();
        target.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
        target.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      }
      kick();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') drag = { startX: e.clientX, startTarget: target.x };
    };
    const onPointerUp = () => {
      drag = null;
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting && document.visibilityState === 'visible';
      kick();
    });
    io.observe(scene);
    const onVisibility = () => {
      visible = document.visibilityState === 'visible';
      kick();
    };

    readSpread();
    window.addEventListener('resize', readSpread);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    scene.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    document.addEventListener('visibilitychange', onVisibility);
    scene.dataset.ready = 'true';
    if (coarse) scene.dataset.touch = 'true';
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('resize', readSpread);
      window.removeEventListener('pointermove', onPointerMove);
      scene.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <div
      ref={sceneRef}
      className={s.scene}
      role="img"
      aria-label="Four receipts floating in 3D: a Lufthansa flight stamped approved, a Marriott hotel flagged over the travel limit, a café lunch waiting for review and a Figma subscription still in draft."
    >
      <div ref={stageRef} className={s.stage}>
        <div className={s.floor} aria-hidden="true" />
        {DEMO_RECEIPTS.map((r, i) => (
          <div
            key={r.id}
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
            className={s.sceneItem}
            style={{ zIndex: 10 + Math.round((PLACEMENTS[i]?.z ?? 0) / 10) }}
          >
            <Receipt receipt={r} stamped={r.status === 'approved'} className={r.status === 'approved' ? s.receiptHero : undefined} />
          </div>
        ))}
      </div>
    </div>
  );
}
