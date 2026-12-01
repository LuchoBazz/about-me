import React, { useId } from 'react';
import clsx from 'clsx';
import styles from './styles.module.css';
import { OUTCOMES, STAGES, blocker, critique, nf0, pc, yrs, months1 } from './engine';
import type { OutcomeKey, Profile, RouteResult, ScenarioId } from './types';

export const COLORS = ['--c0', '--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7'];

/* ---------- Controles ---------- */
interface FieldBase {
  label: string;
  hint?: string;
}

interface RangeProps extends FieldBase {
  value: number;
  min: number;
  max: number;
  step: number;
  fmt?: (v: number) => string;
  onChange: (v: number) => void;
}

export function Range({ label, value, min, max, step, fmt, hint, onChange }: RangeProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        <span>{label}</span>
        <output htmlFor={id}>{fmt ? fmt(value) : value}</output>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint ? <p className={styles.hint}>{hint}</p> : null}
    </div>
  );
}

interface SelProps<T extends string> extends FieldBase {
  value: T;
  options: ReadonlyArray<readonly [T, string]>;
  onChange: (v: T) => void;
}

export function Sel<T extends string>({ label, value, options, hint, onChange }: SelProps<T>) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        <span>{label}</span>
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
    </div>
  );
}

interface TogProps {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}

export function Tog({ label, value, onChange }: TogProps) {
  const id = useId();
  return (
    <div className={styles.tog}>
      <input id={id} type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <label htmlFor={id}>{label}</label>
    </div>
  );
}

/* ---------- Gráfico de curvas acumuladas ---------- */
interface CurveChartProps {
  results: RouteResult[];
  hidden: Partial<Record<ScenarioId, boolean>>;
  horizon: number;
}

export function CurveChart({ results, hidden, horizon }: CurveChartProps) {
  const W = 760;
  const H = 330;
  const L = 46;
  const R = 14;
  const T = 14;
  const B = 44;
  const xs = (m: number) => L + (m / 96) * (W - L - R);
  const ys = (v: number) => T + (1 - v) * (H - T - B);
  return (
    <svg
      className={styles.chart}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Probabilidad acumulada de tener el pasaporte español según los años desde el inicio de los trámites"
    >
      {[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => (
        <g key={`g${v}`}>
          <line x1={L} x2={W - R} y1={ys(v)} y2={ys(v)} className={styles.gridline} />
          <text x={L - 8} y={ys(v) + 4} textAnchor="end" className={styles.axis}>
            {Math.round(v * 100)} %
          </text>
        </g>
      ))}
      {[0, 12, 24, 36, 48, 60, 72, 84, 96].map((m) => (
        <text key={`x${m}`} x={xs(m)} y={H - 24} textAnchor="middle" className={styles.axis}>
          {String(m / 12)}
        </text>
      ))}
      <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" className={styles.axis}>
        Años desde que empiezas los trámites
      </text>
      <line x1={xs(horizon)} x2={xs(horizon)} y1={T} y2={H - B} className={styles.horizon} />
      <text x={xs(horizon) - 6} y={T + 12} textAnchor="end" className={clsx(styles.axis, styles.strong)}>
        Tu horizonte: {horizon / 12} años
      </text>
      {results.map((r, i) => {
        if (hidden[r.s.id] || r.sum.curve[96] <= 0) return null;
        const d = r.sum.curve
          .map((v, m) => `${m === 0 ? 'M' : 'L'}${xs(m).toFixed(1)} ${ys(v).toFixed(1)}`)
          .join(' ');
        return (
          <path
            key={r.s.id}
            d={d}
            fill="none"
            stroke={`var(${COLORS[i]})`}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
        );
      })}
    </svg>
  );
}

/* ---------- Tarjeta de ruta ---------- */
interface RouteProps {
  r: RouteResult;
  index: number;
  p: Profile;
  open: boolean;
  onToggle: () => void;
}

type ChipKind = 'ok' | 'warn' | 'bad';

const outcomeKind = (k: OutcomeKey): 'good' | 'late' | 'block' | 'bad' =>
  k.startsWith('ok') ? (k === 'ok_late' ? 'late' : 'good') : k.startsWith('bloq') ? 'block' : 'bad';

export function Route({ r, index, p, open, onToggle }: RouteProps) {
  const { s, sum } = r;
  const b = blocker(r.checks);
  const AX = 96;
  const [statusLabel, statusKind]: [string, ChipKind] = r.blocked
    ? ['bloqueada', 'bad']
    : sum.rate >= 0.6
      ? ['viable', 'ok']
      : sum.rate >= 0.25
        ? ['incierta', 'warn']
        : ['improbable', 'bad'];

  let strip: React.ReactNode = null;
  if (!r.blocked && sum.segs.length) {
    let tot = 0;
    strip = (
      <div className={styles.strip} aria-hidden="true">
        {sum.segs.map((g) => {
          const w = Math.min((g.m / AX) * 100, 100 - tot);
          tot += w;
          return (
            <span
              key={g.k + g.m}
              title={`${STAGES[g.k]}: ${months1(g.m)} meses`}
              style={{ width: `${w}%`, background: `var(--st-${g.k})` }}
            />
          );
        })}
      </div>
    );
  }

  let body: React.ReactNode = null;
  if (open) {
    const outs = (Object.keys(sum.out) as OutcomeKey[]).sort((a, c) => (sum.out[c] ?? 0) - (sum.out[a] ?? 0));
    const crit = critique(s.id, p);
    body = (
      <div className={styles.routeBody}>
        <div className={styles.cols}>
          <div>
            <h4>Requisitos frente a tu perfil</h4>
            <ul className={styles.checks}>
              {r.checks.map((c, i) => (
                <li key={i} className={clsx(styles.ck, styles[c.status])}>
                  <span
                    className={styles.ic}
                    aria-label={c.status === 'ok' ? 'cumple' : c.status === 'warn' ? 'incierto' : 'no cumple'}
                  >
                    {c.status === 'ok' ? '✓' : c.status === 'warn' ? '!' : '✗'}
                  </span>
                  <span>
                    {c.label}
                    {c.note ? <small>{c.note}</small> : null}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>{r.blocked ? 'Qué pasa con tu perfil' : `Desenlaces de ${nf0(sum.N)} trayectorias`}</h4>
            <ul className={styles.outs}>
              {outs.map((k) => {
                const v = (sum.out[k] ?? 0) / sum.N;
                return (
                  <li key={k}>
                    <span>{OUTCOMES[k]}</span>
                    <span className={styles.bar}>
                      <i className={styles[outcomeKind(k)]} style={{ width: `${Math.max(v * 100, 1.5)}%` }} />
                    </span>
                    <b>{pc(v)}</b>
                  </li>
                );
              })}
            </ul>
            {!r.blocked && sum.segs.length ? (
              <p className={styles.stagelist}>
                Etapas típicas: {sum.segs.map((g) => `${STAGES[g.k].toLowerCase()} ${g.m.toFixed(0)} m`).join(' · ')}
              </p>
            ) : null}
          </div>
        </div>
        <div className={styles.crit}>
          <h4>Lectura crítica</h4>
          {crit.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </div>
      </div>
    );
  }

  return (
    <article className={clsx(styles.route, r.blocked && styles.blocked)}>
      <button className={styles.routeHead} aria-expanded={open} onClick={onToggle}>
        <span className={styles.routeTitle}>
          <span className={styles.swatch} style={{ background: `var(${COLORS[index]})` }} />
          <span>
            <strong>{s.name}</strong>
            <small>{s.short}</small>
          </span>
        </span>
        <span className={clsx(styles.chip, styles[statusKind])}>{statusLabel}</span>
        <span className={styles.num}>
          {r.blocked ? '0 %' : pc(sum.rate)}
          <small>probabilidad</small>
        </span>
        <span className={styles.num}>
          {sum.p50 ? yrs(sum.p50) : '—'}
          <small>mediana</small>
        </span>
      </button>
      {r.blocked && b ? (
        <p className={styles.blockline}>
          Bloqueada con tu perfil:{' '}
          {OUTCOMES[b].replace('Bloqueado: ', '').replace(/^./, (c) => c.toUpperCase())}.
        </p>
      ) : (
        strip
      )}
      {body}
    </article>
  );
}
