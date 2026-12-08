import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import WORLD from './world-data';
import './world-map.css';

/* Países con página: código numérico ISO 3166 → ruta interna. */
const ENABLED: Record<string, string> = { '724': '/apps/spain-map' };

const W = 960, H = 500, MAX_K = 40;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
type V = { k: number; x: number; y: number };
const fit = (v: V): V => ({ k: v.k, x: clamp(v.x, W - W * v.k, 0), y: clamp(v.y, H - H * v.k, 0) });

type Country = { id: string; name: string; d: string; c?: number[] };
const spain = WORLD.countries.find((c) => c.id === '724') as Country & { c: number[] };
const others = WORLD.countries.filter((c) => c.id !== '724');

export default function WorldMap() {
  const [view, setView] = useState<V>({ k: 1, x: 0, y: 0 });
  const [hover, setHover] = useState<{ id: string; name: string } | null>(null);
  const [drag, setDrag] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const moved = useRef(false);
  const viewRef = useRef(view);
  viewRef.current = view;
  const spainUrl = useBaseUrl(ENABLED['724']);

  const zoomAt = useCallback((factor: number, cx = W / 2, cy = H / 2) => {
    setView((v) => {
      const k = clamp(v.k * factor, 1, MAX_K);
      const f = k / v.k;
      return fit({ k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f });
    });
  }, []);

  const focusSpain = () => {
    const k = 9;
    setView(fit({ k, x: W / 2 - k * spain.c[0], y: H / 2 - k * spain.c[1] }));
  };

  /* Ctrl o ⌘ + rueda para acercar sin bloquear el desplazamiento de la página. */
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return undefined;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.25 : 0.8, ((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== undefined && e.button !== 0) return;
    const r = svgRef.current!.getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY;
    const base = viewRef.current;
    moved.current = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved.current && Math.hypot(dx, dy) < 4) return;
      moved.current = true;
      setDrag(true);
      setView(fit({ k: base.k, x: base.x + (dx / r.width) * W, y: base.y + (dy / r.height) * H }));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDrag(false);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div className="worldmap">
      <div className="wrap">
        <header>
          <h1>Mapa del mundo: elige un país</h1>
          <p className="lede">Por ahora solo España tiene su propia página. Haz clic en ella para ver el mapa de sus provincias con el alquiler de habitaciones y la población migrante. El resto de países se irán activando.</p>
        </header>

        <section className="card" aria-label="Mapa del mundo">
          <div className="toolbar">
            <div className="legend">
              <span><i className="sw on" />Disponible</span>
              <span><i className="sw off" />Sin página todavía</span>
            </div>
            <div className="zoom" role="group" aria-label="Zoom del mapa">
              <button onClick={() => zoomAt(1.6)} aria-label="Acercar">+</button>
              <button onClick={() => zoomAt(1 / 1.6)} aria-label="Alejar">−</button>
              <button onClick={focusSpain}>Ir a España</button>
              <button onClick={() => setView({ k: 1, x: 0, y: 0 })}>Restablecer</button>
            </div>
          </div>

          <div className="stage">
            <svg ref={svgRef} className={'world' + (drag ? ' drag' : '')} viewBox="0 0 960 500" role="group" aria-label="Países del mundo" onPointerDown={onDown}>
              <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
                {others.map((c, i) => (
                  <path key={c.id + '-' + i} className="c" d={c.d} aria-disabled="true"
                    onMouseEnter={() => setHover({ id: c.id, name: c.name })} onMouseLeave={() => setHover(null)} />
                ))}
                <a href={spainUrl} aria-label="España: abrir el mapa de provincias"
                  onClick={(e) => { if (moved.current) e.preventDefault(); }}
                  onMouseEnter={() => setHover({ id: '724', name: spain.name })} onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover({ id: '724', name: spain.name })} onBlur={() => setHover(null)}>
                  <path className="es" d={spain.d} />
                </a>
                <circle className="ping" cx={spain.c[0]} cy={spain.c[1]} r={6 / view.k} />
              </g>
            </svg>
          </div>

          <div className="status">
            <div className="hover" aria-live="polite">
              {hover
                ? <><b>{hover.name}</b>{ENABLED[hover.id]
                    ? <span className="tag on">Disponible: haz clic para abrir</span>
                    : <span className="tag">Sin página todavía</span>}</>
                : <span style={{ color: 'var(--muted)' }}>Pasa el ratón por un país. Con Ctrl o ⌘ y la rueda también puedes acercar.</span>}
            </div>
            <Link className="open" to={ENABLED['724']}>Abrir el mapa de España</Link>
          </div>
          <p className="note">{WORLD.countries.length} países y territorios dibujados. España es el único con página por ahora. Los territorios muy pequeños, como algunos microestados e islas, no se ven a esta escala.</p>
        </section>
      </div>
    </div>
  );
}
