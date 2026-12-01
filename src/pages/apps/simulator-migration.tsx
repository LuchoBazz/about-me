import React, { useMemo, useState } from 'react';
import Layout from '@theme/Layout';
import Head from '@docusaurus/Head';
import clsx from 'clsx';
import styles from '../../components/simulator-migration/styles.module.css';
import { COLORS, CurveChart, Range, Route, Sel, Tog } from '../../components/simulator-migration/components';
import {
  K,
  N_TRIALS,
  OUTCOMES,
  SCENARIOS,
  STAGES,
  STAGE_ORDER,
  blocker,
  dnvThreshold,
  eur,
  nf0,
  pc,
  runScenario,
  summarize,
  yrs,
} from '../../components/simulator-migration/engine';
import type {
  EmploymentKind,
  OfferStatus,
  OutcomeKey,
  Profile,
  RouteResult,
  ScenarioId,
} from '../../components/simulator-migration/types';

const INITIAL_PROFILE: Profile = {
  empleo: 'colombian',
  ingreso: 2500,
  tenure: 24,
  autoriza: true,
  empresaAntigua: true,
  dep: 0,
  oferta: 'none',
  ofertaSalario: 38000,
  ahorros: 9000,
  viajaMucho: false,
  sede: false,
  pareja: false,
  contarEstudios: false,
  horizon: 72,
};

const EMPLOYMENT_OPTIONS = [
  ['colombian', 'Empleado de empresa colombiana'],
  ['foreign', 'Empleado de empresa extranjera (remoto)'],
  ['freelance', 'Freelance con clientes en el exterior'],
  ['none', 'Sin trabajo remoto'],
] as const satisfies ReadonlyArray<readonly [EmploymentKind, string]>;

const OFFER_OPTIONS = [
  ['none', 'Sin proceso activo'],
  ['interviewing', 'En entrevistas'],
  ['firm', 'Oferta firme'],
] as const satisfies ReadonlyArray<readonly [OfferStatus, string]>;

const ASSUMPTIONS: ReadonlyArray<readonly [string, string]> = [
  ['Umbral de nómada digital', '200 % del SMI de 2026 (1.221 € en 14 pagas, RD 126/2026, equivale a 1.424,50 € en 12 pagas): 2.849 € brutos al mes. +75 % por el primer familiar y +25 % por cada adicional.'],
  ['Umbral de Tarjeta Azul UE', '41.356,36 € general y 33.085,09 € reducido (Orden PJC/44/2026, actualización de 2026).'],
  ['Denegación y archivo de nacionalidad', '6,6 % y 3,3 %: proporción histórica de resoluciones de Justicia entre 2021 y marzo de 2026.'],
  ['Espera del expediente', 'Triangular entre 8 y 32 meses (más probable 15). La ley fija un máximo de 1 año; los despachos reportan de 12 a 36 meses y la prensa menciona esperas de hasta 9 meses.'],
  ['Probabilidades propias del modelo', 'No son datos oficiales: denegación del permiso de nómada (10 %, 18 % en autónomos), pérdida del empleo en 24 meses (14 % a 25 %), éxito del examen CCSE a la primera (88 %), ofertas con patrocinio (3 % u 8 % por mes), éxito del traslado intraempresarial (18 %), empleo tras estudios (40 %), detección en situación irregular (10 % en 2 años).'],
  ['Volatilidad cambiaria', 'El ingreso del día de la solicitud varía ±8 % (sueldo en pesos) o ±4,5 % (sueldo en dólares o euros) alrededor del valor que indicas.'],
  ['Lo que no modela', 'Cambios normativos, el régimen fiscal, la cotización a la seguridad social, rutas de emprendedor (Ley de Startups) y vías por ascendencia española. Un abogado de extranjería debe validar tu caso.'],
];

const SOURCES: ReadonlyArray<readonly [string, string]> = [
  ['umbrales de Tarjeta Azul (Inclusión)', 'https://www.inclusion.gob.es/documents/d/unidadgrandesempresas/umbral-salarial.pdf'],
  ['regularización extraordinaria (Moncloa)', 'https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/inclusion/Paginas/2026/proceso-regularizacion-migratoria.aspx'],
  ['estadísticas de nacionalidad (Justicia)', 'https://www.mjusticia.gob.es/es/Ciudadano/Nacionalidad/Documents/Estadisticas%20nacionalidad%2030-06-2026.pdf'],
  ['requisitos del visado de nómada digital', 'https://delaguialuzon.com/blog/visa-nomada-digital-en-espana-requisitos/'],
  ['nacionalidad para colombianos', 'https://machelindiaz.com/nacionalidad-espanola-colombianos/'],
];

type Tab = 'good' | 'bad';

export default function SimulatorMigration() {
  const [p, setP] = useState<Profile>(INITIAL_PROFILE);
  const [seed, setSeed] = useState(2026);
  const [open, setOpen] = useState<ScenarioId | null>('dnv_uge');
  const [hidden, setHidden] = useState<Partial<Record<ScenarioId, boolean>>>({});
  const [tab, setTab] = useState<Tab>('good');

  const set = <Key extends keyof Profile>(k: Key, v: Profile[Key]) => setP((o) => ({ ...o, [k]: v }));

  const results = useMemo<RouteResult[]>(
    () =>
      SCENARIOS.map((s, i) => {
        const res = runScenario(s, p, seed + i * 101, N_TRIALS);
        const checks = s.checks(p);
        return { s, sum: summarize(res, p.horizon), checks, blocked: !!blocker(checks) };
      }),
    [p, seed],
  );

  const ranked = results.slice().sort((a, b) => b.sum.rate - a.sum.rate);
  const best = ranked.filter((r) => r.s.id !== 'irregular')[0];
  const blockedN = results.filter((r) => r.blocked).length;
  const thr = dnvThreshold(p);
  const years = p.horizon / 12;

  let headline: string;
  let sub: string;
  if (best.sum.rate >= 0.5) {
    headline = `La ruta más sólida para este perfil: ${best.s.name}`;
    sub = `Probabilidad de tener el pasaporte en ${years} años o menos: ${pc(best.sum.rate)}. Mediana: ${best.sum.p50 !== null ? yrs(best.sum.p50) : '—'} desde que empiezas los trámites.`;
  } else {
    headline = `Con este perfil, ninguna ruta supera el 50 % en ${years} años`;
    sub =
      best.sum.rate > 0
        ? `La mejor, “${best.s.name}”, llega a ${pc(best.sum.rate)}. Abajo ves qué bloquea cada ruta y qué cambiar.`
        : 'Todas las rutas quedan bloqueadas o por debajo del 1 %. Abajo ves qué cambiar.';
  }

  const nuance: string[] = [
    'Los 2 años son de residencia legal, no de estancia. Turista, irregular y (según el caso) estudiante no cuentan: el reloj arranca con el permiso de residencia.',
    'Entre cumplir los 2 años y tener el pasaporte hay una cola. A 31 de marzo de 2026 Justicia tenía 281.099 expedientes de nacionalidad por residencia pendientes, y entre 2021 y esa fecha denegó cerca del 6,6 % y archivó cerca del 3,3 % de los que resolvió. El modelo usa una espera de 8 a 32 meses.',
  ];
  if (best.sum.p50) {
    nuance.push(`En la mejor ruta, el tiempo típico desde que empiezas los trámites hasta la jura es de ${yrs(best.sum.p50)}, no de 2 años.`);
  }
  if (p.empleo !== 'none' && p.ingreso < thr) {
    nuance.push(`Tu ingreso actual queda ${eur(thr - p.ingreso)} al mes por debajo del umbral de nómada digital (${eur(thr)}). Es la palanca que más mueve el resultado.`);
  }
  nuance.push('Los iberoamericanos no tienen que renunciar a su nacionalidad de origen al naturalizarse (excepción del Código Civil): verifica el texto vigente antes de decidir.');

  const okView = ranked
    .filter((r) => r.sum.withinN > 0)
    .map((r) => {
      const s = r.sum;
      const notes = Object.keys(s.nn).sort((a, b) => s.nn[b] - s.nn[a]);
      return (
        <li key={r.s.id}>
          <div className={styles.ohead}>
            <strong>{r.s.name}</strong>
            <span className={clsx(styles.chip, styles.ok)}>{pc(s.rate)} llega al pasaporte</span>
          </div>
          <p>
            Llegan sin incidentes: {pc(s.clean)}. En 4 años o menos: {pc(s.rate48)} del total.
          </p>
          {notes.length ? (
            <ul className={styles.minor}>
              {notes.map((n) => (
                <li key={n}>
                  {n}: {pc(s.nn[n] / s.withinN)} de los que llegan
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      );
    });

  const failView = ranked.map((r) => {
    const s = r.sum;
    const keys = (Object.keys(s.out) as OutcomeKey[])
      .filter((k) => !k.startsWith('ok'))
      .sort((a, b) => (s.out[b] ?? 0) - (s.out[a] ?? 0))
      .slice(0, 4);
    return (
      <li key={r.s.id}>
        <div className={styles.ohead}>
          <strong>{r.s.name}</strong>
          <span className={clsx(styles.chip, r.blocked ? styles.bad : styles.warn)}>
            {r.blocked ? 'bloqueada' : `${pc(1 - s.rate)} no llega`}
          </span>
        </div>
        <ul className={styles.minor}>
          {keys.map((k) => (
            <li key={k}>
              {OUTCOMES[k]}: {pc((s.out[k] ?? 0) / s.N)}
            </li>
          ))}
        </ul>
      </li>
    );
  });

  return (
    <Layout title="Simulador de migración Colombia–España" description="Simulación de rutas migratorias de Colombia a España hacia la nacionalidad española.">
      <Head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=Public+Sans:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </Head>
      <div className={styles.root}>
        <div className={styles.wrap}>
          <div className={styles.header}>
            <h1>Colombia–España: ¿qué caminos llegan realmente al pasaporte?</h1>
            <p className={styles.lede}>
              Simulación de un ingeniero de sistemas colombiano de unos 30 años, con 5 años de experiencia como desarrollador, que busca la nacionalidad española a los 2 años de residencia legal. Cada ruta se simula {nf0(N_TRIALS)} veces con sus riesgos. Modelo educativo con datos verificados el 1 de diciembre de 2026; no es asesoría legal.
            </p>
          </div>
          <div className={styles.grid}>
            <aside className={clsx(styles.panel, styles.controls)} aria-label="Tu perfil">
              <h2>Tu perfil</h2>
              <p className={styles.hint}>
                Ajusta los datos y el resultado se recalcula. Si cobras en pesos o dólares, conviértelo a euros al cambio de hoy.
              </p>
              <Sel label="Tu trabajo actual" value={p.empleo} options={EMPLOYMENT_OPTIONS} onChange={(v) => set('empleo', v)} />
              <Range label="Ingreso bruto mensual (12 pagas)" value={p.ingreso} min={1000} max={6000} step={50} fmt={eur} onChange={(v) => set('ingreso', v)} hint={`Umbral de nómada digital con tu familia: ${eur(thr)}.`} />
              <Range label="Meses con tu empleador o clientes" value={p.tenure} min={0} max={72} step={1} fmt={(v) => `${v} meses`} onChange={(v) => set('tenure', v)} />
              <Tog label="Mi empleador autoriza trabajar desde España" value={p.autoriza} onChange={(v) => set('autoriza', v)} />
              <Tog label="Mi empresa lleva más de 1 año activa" value={p.empresaAntigua} onChange={(v) => set('empresaAntigua', v)} />
              <Range label="Familiares que te acompañan" value={p.dep} min={0} max={4} step={1} onChange={(v) => set('dep', v)} />
              <Sel label="Empleo con empresa española" value={p.oferta} options={OFFER_OPTIONS} onChange={(v) => set('oferta', v)} />
              <Range label="Salario anual bruto esperado en España" value={p.ofertaSalario} min={24000} max={70000} step={500} fmt={eur} onChange={(v) => set('ofertaSalario', v)} hint={`Umbral de Tarjeta Azul: ${eur(K.BLUE)}.`} />
              <Range label="Ahorros disponibles" value={p.ahorros} min={0} max={40000} step={500} fmt={eur} onChange={(v) => set('ahorros', v)} />
              <Range label="Horizonte de éxito" value={p.horizon} min={48} max={96} step={6} fmt={(v) => `${v / 12} años`} onChange={(v) => set('horizon', v)} hint="Cuenta como éxito el pasaporte antes de este plazo." />
              <div className={styles.togs}>
                <Tog label="Viajo mucho fuera de España (nómada real)" value={p.viajaMucho} onChange={(v) => set('viajaMucho', v)} />
                <Tog label="Mi empresa tiene sede en España" value={p.sede} onChange={(v) => set('sede', v)} />
                <Tog label="Tengo pareja o cónyuge español(a)" value={p.pareja} onChange={(v) => set('pareja', v)} />
                <Tog label="Supuesto optimista: la estancia por estudios cuenta para nacionalidad" value={p.contarEstudios} onChange={(v) => set('contarEstudios', v)} />
              </div>
              <button className={styles.btn} onClick={() => setSeed(seed + 7919)}>
                Volver a simular
              </button>
            </aside>

            <div className={styles.results}>
              <section className={clsx(styles.panel, styles.lead)}>
                <h2>{headline}</h2>
                <p className={styles.sub}>{sub}</p>
                <ul className={styles.nuance}>
                  {nuance.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
                <p className={styles.hint}>
                  {blockedN} de {results.length} rutas quedan bloqueadas de entrada con tu perfil actual.
                </p>
              </section>

              <section className={styles.panel}>
                <h2>Probabilidad de tener el pasaporte, año a año</h2>
                <p className={styles.hint}>
                  Cada línea acumula las trayectorias que ya terminaron con jura. Toca el nombre de una ruta para ocultarla.
                </p>
                <CurveChart results={results} hidden={hidden} horizon={p.horizon} />
                <div className={styles.legend}>
                  {results.map((r, i) => {
                    if (r.sum.curve[96] <= 0) return null;
                    const off = !!hidden[r.s.id];
                    return (
                      <button
                        key={r.s.id}
                        aria-pressed={!off}
                        className={clsx(styles.lg, off && styles.off)}
                        onClick={() => setHidden((h) => ({ ...h, [r.s.id]: !off }))}
                      >
                        <span className={styles.swatch} style={{ background: `var(${COLORS[i]})` }} />
                        {r.s.name}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section>
                <h2 className={styles.sec}>Las ocho rutas</h2>
                <p className={styles.hint}>
                  Cada barra muestra el recorrido típico en 8 años: tiempo hasta tener permiso, 2 años de residencia, expediente y espera.
                </p>
                <div className={styles.stageLegend}>
                  {STAGE_ORDER.map((k) => (
                    <span key={k}>
                      <i style={{ background: `var(--st-${k})` }} />
                      {STAGES[k]}
                    </span>
                  ))}
                </div>
                {results.map((r, i) => (
                  <Route
                    key={r.s.id}
                    r={r}
                    index={i}
                    p={p}
                    open={open === r.s.id}
                    onToggle={() => setOpen(open === r.s.id ? null : r.s.id)}
                  />
                ))}
              </section>

              <section className={styles.panel}>
                <h2>Qué sale bien y qué sale mal</h2>
                <div className={styles.tabs} role="tablist">
                  <button role="tab" aria-selected={tab === 'good'} className={tab === 'good' ? styles.on : ''} onClick={() => setTab('good')}>
                    Escenarios exitosos
                  </button>
                  <button role="tab" aria-selected={tab === 'bad'} className={tab === 'bad' ? styles.on : ''} onClick={() => setTab('bad')}>
                    Escenarios no exitosos
                  </button>
                </div>
                <ul className={styles.outlist}>
                  {tab === 'good'
                    ? okView.length
                      ? okView
                      : <li>Con este perfil ninguna ruta llega al pasaporte dentro del horizonte. Cambia los datos del panel.</li>
                    : failView}
                </ul>
              </section>

              <section className={styles.panel}>
                <h2>Supuestos y fuentes</h2>
                <dl className={styles.assume}>
                  {ASSUMPTIONS.map(([term, text]) => (
                    <React.Fragment key={term}>
                      <dt>{term}</dt>
                      <dd>{text}</dd>
                    </React.Fragment>
                  ))}
                </dl>
                <p className={clsx(styles.hint, styles.src)}>
                  Fuentes consultadas:{' '}
                  {SOURCES.map(([text, href], i) => (
                    <React.Fragment key={href}>
                      {i > 0 ? (i === SOURCES.length - 1 ? ' y ' : ', ') : null}
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        {text}
                      </a>
                    </React.Fragment>
                  ))}
                  .
                </p>
              </section>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
