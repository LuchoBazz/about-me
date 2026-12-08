import React, { useMemo, useState } from 'react';
import GEO from './geo-data';
import './spain-map.css';
import {
  DATA, EFFORT_BEST, EFFORT_WORST, LAT, MIG, NATIONAL, SCALES, SOURCE,
  approx, band, colorFor, compact, eur, nf, pct, scoreOf,
} from './data';

type View = 'rent' | 'migr' | 'lat';
type Mode = 'low' | 'high';
type Color = { css: string; text: string };
type Row = {
  id: string; name: string; price: number; kind: string; note: string;
  u: number; b: number; total: number; score: number; color: Color;
};

const SMALL = new Set(['51', '52']);

function Map({ rows, view, activeId, onHover, onPin, showLabels }: {
  rows: Row[]; view: View; activeId: string | null;
  onHover: (id: string | null) => void; onPin: (id: string) => void; showLabels: boolean;
}) {
  const aria = (r: Row) => view === 'rent'
    ? `${r.name}: ${eur(r.price)}, puntuación ${r.score}`
    : `${r.name}: ${nf.format(r.total)} personas`;
  const draw = (r: Row, extra?: string) => {
    const g = GEO[r.id];
    const common = {
      className: 'prov' + (extra ? ' on' : ''), fill: r.color.css,
      tabIndex: extra ? -1 : 0, role: 'button', 'aria-label': aria(r),
      onMouseEnter: () => onHover(r.id), onMouseLeave: () => onHover(null), onClick: () => onPin(r.id),
      onFocus: () => onHover(r.id), onBlur: () => onHover(null),
      onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPin(r.id); } },
    };
    const key = r.id + (extra || '');
    return SMALL.has(r.id)
      ? <circle key={key} {...common} cx={g.c[0]} cy={g.c[1]} r={7} />
      : <path key={key} {...common} d={g.d} />;
  };
  const active = rows.find((r) => r.id === activeId);
  const text = (r: Row) => view === 'rent' ? r.price : compact(r.total);
  return (
    <svg className="map" viewBox="0 0 760 640" role="group" aria-label="Mapa de España por provincias">
      <defs>
        <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" stroke="rgba(0,0,0,.34)" strokeWidth="1.1" />
        </pattern>
      </defs>
      <rect className="frame" x="18" y="530" width="246" height="104" rx="8" />
      <text className="maptext" x="272" y="604">Canarias</text>
      <text className="maptext" x="248" y="506">Ceuta</text>
      <text className="maptext" x="368" y="552">Melilla</text>
      {rows.map((r) => draw(r))}
      {view === 'rent' && rows.filter((r) => r.kind === 'e').map((r) => SMALL.has(r.id)
        ? <circle key={'h' + r.id} cx={GEO[r.id].c[0]} cy={GEO[r.id].c[1]} r={7} fill="url(#hatch)" pointerEvents="none" />
        : <path key={'h' + r.id} d={GEO[r.id].d} fill="url(#hatch)" pointerEvents="none" />)}
      {active && draw(active, '-top')}
      {showLabels && rows.filter((r) => !SMALL.has(r.id) && GEO[r.id].a >= 1400).map((r) => (
        <text key={'t' + r.id} className="plabel" x={GEO[r.id].c[0]} y={GEO[r.id].c[1]} fill={r.color.text}>{text(r)}</text>
      ))}
    </svg>
  );
}

function Detail({ row, income }: { row: Row | null; income: number }) {
  if (!row) return <div className="card"><h2>Provincia</h2><p className="hint">Pasa el ratón o toca una provincia del mapa para ver su precio y su puntuación.</p></div>;
  const effort = row.price / income;
  const diff = row.price - NATIONAL;
  return (
    <div className="card" aria-live="polite">
      <div className="d-name"><h3>{row.name}</h3><span className="badge">{row.kind === 'e' ? 'Estimado' : 'Dato publicado'}</span></div>
      <p className="d-price"><b>{eur(row.price)}</b>al mes por una habitación</p>
      <div className="score-row">
        <div className="score" style={{ background: row.color.css, color: row.color.text }}><b>{row.score}</b><small>/100</small></div>
        <div><div className="band">{band(row.score)}</div><div className="sub">Puntuación de 0 (inasumible) a 100 (muy económica)</div></div>
      </div>
      <div className="meter" aria-hidden="true"><i style={{ width: row.score + '%', background: row.color.css }} /></div>
      <dl className="dl">
        <div><dt>Parte de un sueldo de {eur(income)}</dt><dd>{pct(effort)}</dd></div>
        <div><dt>Frente a la media nacional ({eur(NATIONAL)})</dt><dd>{(diff >= 0 ? '+' : '−') + eur(Math.abs(diff))}</dd></div>
      </dl>
      <p className="src">{row.kind === 'e' ? row.note : row.note + ' · ' + SOURCE[row.kind]}</p>
    </div>
  );
}

function DetailMig({ row, rank, natTotal, view }: { row: Row | null; rank: number; natTotal: number; view: View }) {
  if (!row) return <div className="card"><h2>Provincia</h2><p className="hint">Pasa el ratón o toca una provincia del mapa para ver cuántas personas hay.</p></div>;
  const lat = view === 'lat';
  const share = (row.total / natTotal) * 100;
  return (
    <div className="card" aria-live="polite">
      <div className="d-name"><h3>{row.name}</h3><span className="badge">{lat ? 'Cifra aproximada' : 'Padrón 2021'}</span></div>
      <p className="d-price"><b>{nf.format(row.total)}</b>{lat ? 'personas de origen latinoamericano (aprox.)' : 'personas de nacionalidad ucraniana o búlgara'}</p>
      <div className="score-row">
        <div className="score" style={{ background: row.color.css, color: row.color.text }}><b>{rank}</b><small>/52</small></div>
        <div><div className="band">Puesto {rank} de 52</div><div className="sub">Ordenadas de más a menos personas</div></div>
      </div>
      <div className="meter" aria-hidden="true"><i style={{ width: Math.max(3, row.score) + '%', background: row.color.css }} /></div>
      <dl className="dl">
        {!lat && <div><dt>Nacionalidad ucraniana</dt><dd>{nf.format(row.u)}</dd></div>}
        {!lat && <div><dt>Nacionalidad búlgara</dt><dd>{nf.format(row.b)}</dd></div>}
        <div><dt>Parte del total sumado de las 52 provincias ({nf.format(natTotal)})</dt><dd>{share.toLocaleString('es-ES', { maximumFractionDigits: 1 })}{' '}%</dd></div>
      </dl>
      <p className="src">{lat
        ? 'Cifra aproximada y redondeada, facilitada para este mapa; no procede de una tabla oficial concreta.'
        : 'Padrón municipal del INE a 1 de enero de 2021. Cuenta la nacionalidad, no el origen: no incluye a quienes ya tienen nacionalidad española.'}</p>
    </div>
  );
}

function Ranking({ rows, view, mode, setMode, activeId, onPin }: {
  rows: Row[]; view: View; mode: Mode; setMode: (m: Mode) => void; activeId: string | null; onPin: (id: string) => void;
}) {
  const sorted = useMemo(() => {
    const key = view === 'rent' ? (r: Row) => r.price : (r: Row) => r.total;
    return [...rows].sort((a, b) => mode === 'low' ? key(a) - key(b) : key(b) - key(a));
  }, [rows, view, mode]);
  const opts: [Mode, string][] = view === 'rent' ? [['low', 'Más baratas'], ['high', 'Más caras']] : [['high', 'Más migrantes'], ['low', 'Menos migrantes']];
  return (
    <div className="card">
      <div className="rankhead">
        <h2>Ranking de provincias</h2>
        <div className="seg" role="group" aria-label="Orden del ranking">
          {opts.map(([id, label]) => <button key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>{label}</button>)}
        </div>
      </div>
      <div className={'rank' + (view === 'rent' ? '' : ' m')}>
        {sorted.map((r, i) => (
          <button key={r.id} className={r.id === activeId ? 'on' : ''} onClick={() => onPin(r.id)}>
            <span className="n">{i + 1}</span>
            <span className="nm"><span>{r.name}{view === 'rent' && r.kind === 'e' ? ' ≈' : ''}</span><i style={{ width: Math.max(4, r.score) + '%', background: r.color.css }} /></span>
            <span className="p">{view === 'rent' ? eur(r.price) : nf.format(r.total)}</span>
            {view === 'rent' && <span className="s">{r.score}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

const TITLES: Record<View, [string, string]> = {
  rent: ['¿Dónde le llega el sueldo a un joven para alquilar una habitación?', 'Precio medio de una habitación en piso compartido en las 52 provincias, con una puntuación de 0 a 100 según el sueldo neto que indiques. Verde es barato; rojo, caro.'],
  migr: ['¿Dónde viven más migrantes eslavos en España?', 'Personas de nacionalidad ucraniana o búlgara empadronadas en cada provincia. Verde es donde hay más; rojo, donde hay menos.'],
  lat: ['¿Dónde viven más migrantes latinos en España?', 'Población de origen latinoamericano, en cifras aproximadas, en cada provincia. Verde es donde hay más; rojo, donde hay menos.'],
};

export default function SpainMap() {
  const [view, setView] = useState<View>('rent');
  const [income, setIncome] = useState(1200);
  const [pinned, setPinned] = useState<string | null>('28');
  const [hover, setHover] = useState<string | null>(null);
  const [labels, setLabels] = useState(true);
  const [mode, setMode] = useState<Mode>('low');
  const isRent = view === 'rent';

  const rows: Row[] = useMemo(() => DATA.map(([id, name, price, kind, note]) => {
    const [u, b] = MIG[id];
    const total = view === 'lat' ? LAT[id] : u + b;
    const score = isRent ? scoreOf(price, income) : SCALES[view].score(total);
    return { id, name, price, kind, note, u, b, total, score, color: colorFor(score) };
  }), [income, view, isRent]);

  const switchView = (v: View) => { setView(v); setMode(v === 'rent' ? 'low' : 'high'); };
  const activeId = hover || pinned;
  const active = rows.find((r) => r.id === activeId) || null;
  const togglePin = (id: string) => setPinned((p) => (p === id ? null : id));

  const byPrice = [...rows].sort((a, b) => a.price - b.price);
  const byTotal = [...rows].sort((a, b) => b.total - a.total);
  const natTotal = rows.reduce((s, r) => s + r.total, 0);
  const top3 = byTotal.slice(0, 3).reduce((s, r) => s + r.total, 0) / natTotal;
  const okCount = rows.filter((r) => r.score >= 55).length;
  const priceAt = (s: number) => Math.round(((EFFORT_WORST - (s / 100) * (EFFORT_WORST - EFFORT_BEST)) * income) / 5) * 5;
  const rankOf = active ? byTotal.findIndex((r) => r.id === active.id) + 1 : 0;

  const facts: [string, string][] = isRent ? [
    [eur(NATIONAL), 'Media nacional al mes'],
    [byPrice[0].name + ' · ' + eur(byPrice[0].price), 'Provincia más barata'],
    [byPrice[51].name + ' · ' + eur(byPrice[51].price), 'Provincia más cara'],
    [okCount + ' de ' + rows.length, 'Provincias con puntuación de 55 o más'],
  ] : [
    [nf.format(natTotal), view === 'lat' ? 'Suma aproximada de las 52 provincias' : 'Personas ucranianas y búlgaras empadronadas'],
    [byTotal[0].name + ' · ' + nf.format(byTotal[0].total), 'Provincia con más'],
    [byTotal[51].name + ' · ' + nf.format(byTotal[51].total), 'Provincia con menos'],
    [pct(top3), 'Se concentra en solo tres provincias'],
  ];
  const ticks = [0, 25, 50, 75, 100].map((s, i) => isRent
    ? { b: String(s), sub: (i === 0 ? '≥ ' : i === 4 ? '≤ ' : '') + eur(priceAt(s)) }
    : { b: approx(SCALES[view].at(s)), sub: i === 0 ? 'menos' : i === 4 ? 'más' : '' });

  return (
    <div className="spainmap">
      <div className="wrap">
        <header>
          <h1>{TITLES[view][0]}</h1>
          <p className="lede">{TITLES[view][1]}</p>
          <div className="seg viewswitch" role="group" aria-label="Mapa que se muestra">
            <button aria-pressed={isRent} onClick={() => switchView('rent')}>Precio de alquiler</button>
            <button aria-pressed={view === 'migr'} onClick={() => switchView('migr')}>Migrantes eslavos</button>
            <button aria-pressed={view === 'lat'} onClick={() => switchView('lat')}>Migrantes latinos</button>
          </div>
        </header>

        <div className="facts">
          {facts.map(([b, s]) => <div className="fact" key={s}><b>{b}</b><span>{s}</span></div>)}
        </div>

        <div className="grid">
          <section className="card" aria-label="Mapa">
            <div className="maphead">
              <h2>{isRent ? 'Puntuación de asequibilidad por provincia' : 'Personas por provincia (escala logarítmica)'}</h2>
              <label className="check"><input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} />{isRent ? 'Mostrar precios (€/mes)' : 'Mostrar cifras'}</label>
            </div>
            <Map rows={rows} view={view} activeId={activeId} onHover={setHover} onPin={togglePin} showLabels={labels} />
            <div className="legend">
              <div className="bar" aria-hidden="true" />
              <div className="ticks">{ticks.map((t, i) => <span key={i}><b>{t.b}</b>{t.sub || ' '}</span>)}</div>
              <div className="legend-row">
                {isRent ? <span><span className="sw" />Rayado: precio estimado, sin dato publicado</span>
                  : <span>La escala es logarítmica para que se distingan también las provincias pequeñas</span>}
                <span>Canarias, Ceuta y Melilla se muestran fuera de escala</span>
              </div>
            </div>
          </section>

          <aside>
            {isRent ? (
              <div className="card">
                <div className="slider-row"><h2 style={{ margin: 0 }}>Sueldo neto mensual</h2><b>{eur(income)}</b></div>
                <input type="range" min={800} max={2200} step={50} value={income} aria-label="Sueldo neto mensual en euros" onChange={(e) => setIncome(Number(e.target.value))} />
                <p className="hint">Ajústalo a tu caso: la puntuación y los colores se recalculan al instante.</p>
              </div>
            ) : (
              <div className="card">
                <h2>Qué muestra este mapa</h2>
                <p className="hint">{view === 'lat'
                  ? 'Muestra la población latinoamericana aproximada de cada provincia a partir de cifras redondeadas facilitadas para este mapa. Son estimaciones, no un recuento oficial, y no se sabe si cuentan por nacionalidad o por país de nacimiento.'
                  : 'Suma las personas empadronadas con nacionalidad ucraniana y búlgara, las dos comunidades eslavas con datos provinciales comparables. No incluye Rusia, Polonia ni otros países, y las cifras son de 2021: desde entonces la población ucraniana ha crecido mucho y se ha concentrado en Alicante, Madrid, Barcelona, Valencia y Málaga.'}</p>
              </div>
            )}
            {isRent ? <Detail row={active} income={income} /> : <DetailMig row={active} rank={rankOf} natTotal={natTotal} view={view} />}
            <Ranking rows={rows} view={view} mode={mode} setMode={setMode} activeId={activeId} onPin={togglePin} />
          </aside>
        </div>

        <details>
          <summary>Cómo se calcula y de dónde salen los datos</summary>
          {isRent ? (
            <div>
              <p><strong>Puntuación.</strong> Se mide qué parte del sueldo neto se va en la habitación. Si cuesta el 20 % o menos, la puntuación es 100; si cuesta el 55 % o más, es 0; entre ambos valores baja de forma lineal. Con 1.200 € netos, una habitación de 350 € (29 % del sueldo) obtiene 74 puntos.</p>
              <p><strong>Precios.</strong> Son medias de lo que se pide por una habitación en piso compartido. Para la mayoría de provincias se usa el precio de su capital en el índice de Fotocasa de julio de 2026; Ceuta viene de Idealista (2.º trimestre de 2026). Las provincias rayadas (Girona, Guadalajara, Huesca, Palencia, Soria, Teruel, Zamora y Melilla) no tenían un dato publicado comparable y llevan una estimación orientativa.</p>
              <ul>
                <li>La capital suele ser más cara que el resto de la provincia, así que en provincias grandes el precio real medio puede ser algo menor.</li>
                <li>Cada portal mide distinto: la media nacional es 505 € en Fotocasa, 498 € en pisos.com y 425 € en Idealista. Las posiciones relativas son más fiables que el euro exacto.</li>
                <li>No se incluyen gastos ni fianza, ni diferencias de sueldo entre provincias.</li>
              </ul>
              <p>Fuentes: <a href="https://blogprofesional.fotocasa.es/analisis-precio-vivienda-compartida-espana/" target="_blank" rel="noopener noreferrer">Fotocasa, Viviendas compartidas en España en 2026</a>; informe Piso compartido 2026 de pisos.com; informe de habitaciones de Idealista (2.º trimestre de 2026). Límites provinciales: IGN vía es-atlas.</p>
            </div>
          ) : view === 'lat' ? (
            <div>
              <p><strong>Qué se cuenta.</strong> La población de origen latinoamericano en cada provincia, en cifras aproximadas y redondeadas que se han facilitado para este mapa. No indican una fuente oficial concreta ni si cuentan por nacionalidad o por país de nacimiento.</p>
              <p><strong>Color.</strong> Verde para las provincias con más personas y rojo para las que tienen menos. Como Madrid tiene unas 1.100 veces más que Melilla, la escala es logarítmica: cada salto de color multiplica la cifra en vez de sumarla.</p>
              <ul>
                <li>Son cifras absolutas, no proporcionales a la población: las provincias grandes salen favorecidas.</li>
                <li>Pueden diferir de las cifras por nacionalidad del INE. Por ejemplo, el INE contaba en julio de 2026 unas 407.000 personas con nacionalidad americana en Madrid y unas 285.000 en Barcelona; si estas cifras cuentan país de nacimiento o incluyen a personas nacionalizadas, serán más altas.</li>
                <li>Al ser aproximadas, conviene fijarse en el orden entre provincias más que en la cifra exacta.</li>
              </ul>
            </div>
          ) : (
            <div>
              <p><strong>Qué se cuenta.</strong> El número de personas con nacionalidad ucraniana o búlgara inscritas en el Padrón municipal de cada provincia, sumadas. Se usa la nacionalidad como aproximación a «migrantes eslavos»; no mide origen étnico ni lengua, y no incluye a quienes han obtenido la nacionalidad española.</p>
              <p><strong>Color.</strong> Verde para las provincias con más personas y rojo para las que tienen menos. Como Madrid tiene unas 7.000 veces más que Melilla, la escala es logarítmica: cada salto de color multiplica la cifra en vez de sumarla.</p>
              <ul>
                <li>Son cifras absolutas, no proporcionales a la población: las provincias grandes salen favorecidas.</li>
                <li>Los datos son del Padrón a 1 de enero de 2021. Desde la invasión de Ucrania en 2022, la población ucraniana ha crecido mucho (más de 300.000 personas con autorización de residencia a mediados de 2025), con mayor peso en Alicante, Madrid, Barcelona, Valencia y Málaga.</li>
                <li>Faltan Rusia, Polonia y otros países eslavos porque no hay cifras provinciales comparables a mano.</li>
              </ul>
              <p>Fuentes: Padrón municipal del INE (1-1-2021), tablas por provincia de ucranianos y búlgaros en <a href="https://epa.com.es/padron/ucranianos-en-espana/" target="_blank" rel="noopener noreferrer">epa.com.es</a>; Observatorio Permanente de la Inmigración (Ministerio de Inclusión) para la distribución reciente. Límites provinciales: IGN vía es-atlas.</p>
            </div>
          )}
        </details>
      </div>
    </div>
  );
}
