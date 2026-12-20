import { useRef } from 'react';

export const RENDER_CAPTION = '3D render of the design (Blender)';

/** A Blender render (still or looping clip) in a card that tilts in 3D under the pointer.
 *  Motion stops for people who ask for reduced motion. */
export function Render3D({ src, video, alt, caption = RENDER_CAPTION, ratio = '16 / 9', tilt = 7, className = '', children }: {
  src: string; video?: string; alt: string; caption?: string; ratio?: string; tilt?: number; className?: string; children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const move = (e: React.PointerEvent) => {
    const el = ref.current; if (!el || still) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(1100px) rotateY(${x * tilt}deg) rotateX(${-y * tilt}deg) scale(1.015)`;
    el.style.setProperty('--gx', `${(x + 0.5) * 100}%`); el.style.setProperty('--gy', `${(y + 0.5) * 100}%`);
  };
  const leave = () => { if (ref.current) ref.current.style.transform = ''; };
  return (
    <figure className={`r3d ${className}`}>
      <div className="r3d-card" ref={ref} onPointerMove={move} onPointerLeave={leave} style={{ aspectRatio: ratio }}>
        {video && !still
          ? <video src={video} poster={src} autoPlay muted loop playsInline aria-label={alt} />
          : <img src={src} alt={alt} loading="lazy" decoding="async" />}
        <span className="r3d-badge">3D</span>
        <span className="r3d-glare" aria-hidden />
        {children}
      </div>
      <figcaption className="img-caption">{caption}</figcaption>
    </figure>
  );
}
