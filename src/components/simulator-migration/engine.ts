import type {
  BlockKey,
  Check,
  FailKey,
  LossResult,
  NatTail,
  OutcomeKey,
  Profile,
  Rng,
  ScenarioDef,
  SimOutcome,
  SimResult,
  Stage,
  StageKey,
  Summary,
} from './types';

export const K = {
  SMI12: 1424.5, // SMI 2026 prorrateado a 12 pagas (RD 126/2026)
  DNV_MIN: 2849, // 200 % SMI, bruto/mes
  DNV_DEP1: 1069, // +75 % primer familiar
  DNV_DEPN: 357, // +25 % cada familiar adicional
  BLUE: 41356.36, // Tarjeta Azul UE, umbral general 2026
  BLUE_RED: 33085.09, // umbral reducido
  DEN: 75431 / 1143527, // denegaciones / resoluciones 2021–mar 2026
  ARCH: 37455 / 1143527, // archivos / resoluciones 2021–mar 2026
};

export const N_TRIALS = 5000;

export function mulberry32(seed: number): Rng {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randn(r: Rng): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = r();
  while (v === 0) v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function tri(r: Rng, a: number, m: number, b: number): number {
  const u = r();
  const c = (m - a) / (b - a);
  return u < c ? a + Math.sqrt(u * (b - a) * (m - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - m));
}

export function dnvThreshold(p: Profile): number {
  return K.DNV_MIN + (p.dep >= 1 ? K.DNV_DEP1 : 0) + Math.max(0, p.dep - 1) * K.DNV_DEPN;
}

export function blocker(checks: Check[]): BlockKey | null {
  for (const c of checks) {
    if (c.status === 'fail' && c.key) return c.key;
  }
  return null;
}

/* ---------- Requisitos por ruta (para el perfil) ---------- */
function dnvChecks(p: Profile, consul: boolean): Check[] {
  const thr = dnvThreshold(p);
  const employee = p.empleo === 'colombian' || p.empleo === 'foreign';
  const c: Check[] = [];
  c.push({
    label: 'Trabajas en remoto para una empresa o clientes fuera de España',
    status: p.empleo === 'none' ? 'fail' : 'ok',
    key: 'bloq_empleador',
    note:
      p.empleo === 'none'
        ? 'Sin trabajo remoto previo no hay visado de nómada digital.'
        : 'Empleador o clientes fuera de España.',
  });
  const okInc = p.ingreso >= thr;
  c.push({
    label: `Ingreso bruto ≥ ${Math.round(thr)}/mes (200 % del SMI de 2026${p.dep ? ' + familiares' : ''})`,
    thr,
    status: okInc ? (p.ingreso < thr * 1.1 ? 'warn' : 'ok') : 'fail',
    key: 'bloq_ingresos',
    note: okInc
      ? `Margen sobre el umbral: ${Math.round(((p.ingreso - thr) / thr) * 100)} %.`
      : `Te faltan ${Math.round(thr - p.ingreso)} €/mes.`,
  });
  const need = p.empleo === 'freelance' ? 12 : 3;
  c.push({
    label:
      p.empleo === 'freelance'
        ? '≥ 12 meses de actividad con clientes (≥ 80 % de ingresos fuera de España)'
        : '≥ 3 meses de relación laboral con tu empleador',
    status: p.tenure >= need ? 'ok' : 'fail',
    key: 'bloq_antig',
    note: `Llevas ${p.tenure} meses.`,
  });
  if (employee) {
    c.push({
      label: 'Tu contrato o una carta del empleador autoriza trabajar desde España',
      status: p.autoriza ? 'ok' : 'fail',
      key: 'bloq_empleador',
      note: p.autoriza ? 'Confirmado por ti.' : 'Sin esa autorización la solicitud no prospera.',
    });
    c.push({
      label: 'La empresa lleva ≥ 1 año de actividad',
      status: p.empresaAntigua ? 'ok' : 'fail',
      key: 'bloq_empleador',
      note: p.empresaAntigua ? 'Confirmado por ti.' : 'Se exige acreditar un año de actividad.',
    });
  }
  c.push({
    label: 'Título universitario o ≥ 3 años de experiencia profesional',
    status: 'ok',
    note: 'Cumples con 5 años como desarrollador (apostillado y traducido).',
  });
  c.push({
    label: 'Antecedentes penales apostillados (últimos 5 años) y seguro médico privado sin copagos',
    status: 'warn',
    note: 'No cierran la ruta, pero son causa frecuente de denegación cuando se presentan mal.',
  });
  if (consul) {
    c.push({
      label: 'Cita consular y renovación a los 12 meses',
      status: 'warn',
      note: 'El permiso inicial es de 1 año y en la renovación vuelven a revisar ingresos.',
    });
  }
  return c;
}

function blueChecks(p: Profile): Check[] {
  const s = p.ofertaSalario;
  return [
    {
      label: `Salario bruto anual ≥ ${Math.round(K.BLUE)} € (Tarjeta Azul) o ≥ ${Math.round(K.BLUE_RED)} € en categorías reducidas`,
      status: s >= K.BLUE ? 'ok' : s >= K.BLUE_RED ? 'warn' : 'fail',
      key: 'bloq_salario',
      note:
        s >= K.BLUE
          ? 'Tu salario objetivo supera el umbral general.'
          : s >= K.BLUE_RED
            ? 'Solo pasa si el puesto entra en una categoría de umbral reducido.'
            : 'Por debajo del umbral reducido.',
    },
    { label: 'Título universitario o ≥ 3 años de experiencia en TI', status: 'ok', note: 'Cumples con 5 años.' },
    {
      label: 'Empresa española dispuesta a patrocinar',
      status: p.oferta === 'firm' ? 'ok' : 'warn',
      note:
        p.oferta === 'firm'
          ? 'Tienes oferta firme.'
          : p.oferta === 'interviewing'
            ? 'En proceso: el modelo asume ~8 % de éxito por mes.'
            : 'Sin proceso activo: el modelo asume ~3 % por mes.',
    },
    {
      label: 'La empresa califica para la vía rápida UGE-CE (20 días hábiles)',
      status: 'warn',
      note: 'Si no califica, va por extranjería ordinaria (2–5 meses).',
    },
  ];
}

function touristChecks(p: Profile): Check[] {
  return [
    {
      label: 'Colombia: entrada sin visado Schengen hasta 90 días',
      status: 'ok',
      note: 'Puedes entrar y buscar, pero no trabajar.',
    },
    {
      label: 'Ahorros para 90 días (≈ 6.200 € con vuelos y alquiler)',
      status: p.ahorros >= 6200 ? 'ok' : 'fail',
      key: 'bloq_ahorros',
      note: `Tienes ${Math.round(p.ahorros)} €.`,
    },
    {
      label: 'Que el sueldo de una oferta alcance el umbral de Tarjeta Azul',
      status: p.ofertaSalario >= K.BLUE ? 'ok' : p.ofertaSalario >= K.BLUE_RED ? 'warn' : 'fail',
      key: 'bloq_salario',
      note: 'Mismo umbral que la ruta de contrato.',
    },
    {
      label: 'Una empresa que inicie el patrocinio con alguien presente solo 90 días',
      status: 'warn',
      note: 'Poco frecuente; la mayoría contrata después de entrevistas a distancia.',
    },
  ];
}

function irregularChecks(p: Profile): Check[] {
  return [
    {
      label: 'Regularización extraordinaria de 2026',
      status: 'fail',
      note: 'Cerró el 30 de junio de 2026 y exigía estar en España antes del 1 de enero de 2026.',
    },
    {
      label: 'Quedarte tras los 90 días',
      status: 'fail',
      note: 'Es una infracción: multa y posible expulsión con prohibición de entrada.',
    },
    {
      label: 'Arraigo ordinario: unos 2 años de permanencia acreditable',
      status: 'warn',
      note: 'Ese tiempo irregular no cuenta para la nacionalidad.',
    },
    {
      label: 'Recursos para ~2 años sin poder trabajar legalmente',
      status: p.ahorros >= 24000 ? 'ok' : p.ahorros >= 12000 ? 'warn' : 'fail',
      note: `Tienes ${Math.round(p.ahorros)} €.`,
    },
  ];
}

function studentChecks(p: Profile): Check[] {
  return [
    {
      label: 'Fondos para matrícula + 12 meses de vida (≈ 20.000 €)',
      status: p.ahorros >= 20000 ? 'ok' : p.ahorros >= 12000 ? 'warn' : 'fail',
      key: 'bloq_ahorros',
      note: `Tienes ${Math.round(p.ahorros)} €. Entre 12.000 y 20.000 € solo con universidad pública y vida austera.`,
    },
    {
      label: 'Admisión en un máster o programa que dé estancia por estudios',
      status: 'warn',
      note: 'Depende de la universidad y de la coherencia del plan de estudios.',
    },
    {
      label: 'Empleo con patrocinio al terminar (o trabajo a tiempo parcial durante)',
      status: 'warn',
      note: 'El modelo asume ~40 % de éxito en 12 meses.',
    },
    {
      label: 'Que la estancia por estudios cuente para la nacionalidad',
      status: p.contarEstudios ? 'warn' : 'fail',
      note: p.contarEstudios
        ? 'Supuesto optimista activado: confírmalo con un abogado.'
        : 'Supuesto prudente: el reloj arranca con la residencia por trabajo.',
    },
  ];
}

function ictChecks(p: Profile): Check[] {
  return [
    {
      label: 'Tu empresa (o su grupo) tiene sede en España',
      status: p.sede ? 'ok' : 'fail',
      key: 'bloq_sede',
      note: p.sede ? 'Confirmado por ti.' : 'Sin sede en España no hay traslado intraempresarial.',
    },
    {
      label: '≈ 12 meses en el grupo para especialistas o directivos',
      status: p.tenure >= 12 ? 'ok' : 'fail',
      key: 'bloq_antig',
      note: `Llevas ${p.tenure} meses.`,
    },
    {
      label: 'Que tu empresa quiera trasladarte',
      status: 'warn',
      note: 'Es una decisión de la empresa, no un trámite tuyo. El modelo asume ~18 %.',
    },
  ];
}

function spouseChecks(p: Profile): Check[] {
  return [
    {
      label: 'Tienes pareja o cónyuge español(a) con relación documentable',
      status: p.pareja ? 'ok' : 'fail',
      key: 'bloq_pareja',
      note: p.pareja ? 'Confirmado por ti.' : 'Sin vínculo con ciudadano español, esta ruta no existe.',
    },
    {
      label: 'Relación genuina, convivencia y prueba documental',
      status: 'warn',
      note: 'Las oficinas revisan con lupa los matrimonios de conveniencia.',
    },
  ];
}

/* ---------- Piezas comunes ---------- */
function lossModel(r: Rng, pLoss: number, pRec: number, pLocal: number, failKey: FailKey): LossResult {
  if (r() >= pLoss) return { fail: null, delay: 0, notes: [] };
  if (r() < pRec) return { fail: null, delay: tri(r, 0, 1, 3), notes: ['Perdió el trabajo y lo recuperó'] };
  if (r() < pLocal) {
    return { fail: null, delay: tri(r, 2, 4, 8), notes: ['Pasó a un contrato local tras perder el trabajo'] };
  }
  return { fail: failKey, delay: 0, notes: [] };
}

function natTail(r: Rng, p: Profile, resMonths: number, delay: number, notes: string[]): NatTail {
  let prep = tri(r, 0.3, 0.7, 1.5);
  if (r() >= 0.88) {
    prep += tri(r, 1, 2, 4);
    notes.push('Repitió el examen CCSE');
  }
  let brk = 0;
  if (p.viajaMucho && r() < 0.12) {
    brk = tri(r, 9, 14, 24);
    notes.push('Se rompió la continuidad de residencia por ausencias largas');
  }
  const espera = tri(r, 8, 15, 32);
  const x = r();
  if (x < K.DEN) return { fail: 'nat_denegada' };
  if (x < K.DEN + K.ARCH) return { fail: 'nat_archivada' };
  const jura = tri(r, 1, 2, 5);
  return {
    fail: null,
    stages: [
      { k: 'residencia', m: resMonths + delay + brk },
      { k: 'preparacion', m: prep },
      { k: 'espera', m: espera },
      { k: 'jura', m: jura },
    ],
  };
}

function offerTime(r: Rng, status: Profile['oferta'], maxM: number, rateNone: number, rateInt: number): number | null {
  if (status === 'firm') return 0;
  const rate = status === 'interviewing' ? rateInt : rateNone;
  for (let m = 1; m <= maxM; m++) {
    if (r() < rate) return m - r();
  }
  return null;
}

/* ---------- Simulaciones por ruta ---------- */
const dnvSim =
  (consul: boolean) =>
  (r: Rng, p: Profile, b: BlockKey | null): SimResult => {
    if (b) return { ok: false, outcome: b };
    const thr = dnvThreshold(p);
    const notes: string[] = [];
    const sigma = p.empleo === 'colombian' ? 0.08 : 0.045;
    const inc = p.ingreso * Math.exp(randn(r) * sigma);
    if (inc < thr) return { ok: false, outcome: 'dnv_fx' };
    const prep = tri(r, 1, 2, 4);
    let tramite = consul ? tri(r, 1, 2, 3.5) : tri(r, 0.7, 1.2, 2.5);
    const pDocs = p.empleo === 'freelance' ? 0.18 : 0.1;
    if (r() < pDocs) {
      if (r() < 0.6) {
        tramite += tri(r, 1.5, 2.5, 4);
        notes.push('Subsanó una denegación o un requerimiento');
      } else return { ok: false, outcome: 'denegado_docs' };
    }
    if (consul) {
      const inc2 = p.ingreso * Math.exp(randn(r) * sigma * 1.4);
      if (inc2 < thr || r() < 0.07) return { ok: false, outcome: 'renov' };
    }
    const loss = lossModel(r, p.empleo === 'freelance' ? 0.25 : p.empleo === 'colombian' ? 0.16 : 0.14, 0.5, 0.2, 'pierde_trabajo');
    if (loss.fail) return { ok: false, outcome: loss.fail };
    notes.push(...loss.notes);
    const t = natTail(r, p, 24, loss.delay, notes);
    if (t.fail) return { ok: false, outcome: t.fail };
    return { ok: true, notes, stages: [{ k: 'tramite', m: prep + tramite }, ...t.stages] };
  };

function salaryGate(r: Rng, p: Profile, notes: string[]): boolean {
  const sal = p.ofertaSalario * (1 + randn(r) * 0.06);
  if (sal < K.BLUE) {
    if (sal >= K.BLUE_RED && r() < 0.2) {
      notes.push('Entró por una categoría de umbral reducido');
      return true;
    }
    return false;
  }
  return true;
}

function blueSim(r: Rng, p: Profile, b: BlockKey | null): SimResult {
  if (b) return { ok: false, outcome: b };
  const notes: string[] = [];
  const search = offerTime(r, p.oferta, 12, 0.03, 0.08);
  if (search === null) return { ok: false, outcome: 'sin_oferta' };
  if (!salaryGate(r, p, notes)) return { ok: false, outcome: 'oferta_bajo' };
  let tramite = (r() < 0.65 ? tri(r, 0.7, 1, 1.8) : tri(r, 2, 3, 5)) + tri(r, 1, 1.5, 2.5) + 0.8;
  if (r() < 0.08) {
    if (r() < 0.6) {
      tramite += tri(r, 1.5, 2.5, 4);
      notes.push('Subsanó una denegación o un requerimiento');
    } else return { ok: false, outcome: 'denegado_docs' };
  }
  const loss = lossModel(r, 0.1, 0.55, 0.0, 'pierde_trabajo');
  if (loss.fail) return { ok: false, outcome: loss.fail };
  notes.push(...loss.notes);
  const t = natTail(r, p, 24, loss.delay, notes);
  if (t.fail) return { ok: false, outcome: t.fail };
  const stages: Stage[] = [];
  if (search > 0) stages.push({ k: 'busqueda', m: search });
  stages.push({ k: 'tramite', m: tramite });
  return { ok: true, notes, stages: stages.concat(t.stages) };
}

function touristSim(r: Rng, p: Profile, b: BlockKey | null): SimResult {
  if (b) return { ok: false, outcome: b };
  const notes: string[] = [];
  const pOffer = p.oferta === 'firm' ? 1 : p.oferta === 'interviewing' ? 0.18 : 0.06;
  if (r() >= pOffer) return { ok: false, outcome: 'sin_oferta' };
  if (!salaryGate(r, p, notes)) return { ok: false, outcome: 'oferta_bajo' };
  const found = p.oferta === 'firm' ? 0 : tri(r, 0.5, 2, 3);
  let tramite = (r() < 0.65 ? tri(r, 0.7, 1, 1.8) : tri(r, 2, 3, 5)) + 0.8;
  if (r() < 0.4) {
    tramite += tri(r, 1.5, 2, 3.5);
    notes.push('Tuvo que salir y tramitar en consulado');
  }
  const loss = lossModel(r, 0.1, 0.55, 0.0, 'pierde_trabajo');
  if (loss.fail) return { ok: false, outcome: loss.fail };
  notes.push(...loss.notes);
  const t = natTail(r, p, 24, loss.delay, notes);
  if (t.fail) return { ok: false, outcome: t.fail };
  const stages: Stage[] = [];
  if (found > 0) stages.push({ k: 'busqueda', m: found });
  stages.push({ k: 'tramite', m: tramite });
  return { ok: true, notes, stages: stages.concat(t.stages) };
}

function irregularSim(r: Rng, p: Profile, b: BlockKey | null): SimResult {
  if (b) return { ok: false, outcome: b };
  const notes: string[] = [];
  if (r() < 0.1) return { ok: false, outcome: 'irregular_expulsion' };
  const pDrop = Math.min(0.55, Math.max(0.15, 0.55 - p.ahorros / 40000));
  if (r() < pDrop) return { ok: false, outcome: 'irregular_recursos' };
  if (r() < 0.22) return { ok: false, outcome: 'arraigo_denegado' };
  const irr = 24 + tri(r, 0.5, 1, 3);
  const tramite = tri(r, 3, 5, 9);
  const t = natTail(r, p, 24, 0, notes);
  if (t.fail) return { ok: false, outcome: t.fail };
  return {
    ok: true,
    notes,
    stages: [{ k: 'irregular', m: irr }, { k: 'tramite', m: tramite }, ...t.stages],
  };
}

function studentSim(r: Rng, p: Profile, b: BlockKey | null): SimResult {
  if (b) return { ok: false, outcome: b };
  const notes: string[] = [];
  const pVisa = p.ahorros >= 20000 ? 0.88 : 0.75;
  const prep = tri(r, 2, 3, 5);
  if (r() >= pVisa) return { ok: false, outcome: 'visa_estudio' };
  const study = tri(r, 10, 12, 20);
  if (r() >= 0.4) return { ok: false, outcome: 'sin_empleo_post' };
  const hunt = tri(r, 2, 5, 10);
  const tramite2 = tri(r, 1, 2, 4);
  const loss = lossModel(r, 0.1, 0.5, 0.1, 'pierde_trabajo');
  if (loss.fail) return { ok: false, outcome: loss.fail };
  notes.push(...loss.notes);
  const pre = study + hunt + tramite2;
  const resM = p.contarEstudios ? Math.max(24 - pre, 0) : 24;
  const t = natTail(r, p, resM, loss.delay, notes);
  if (t.fail) return { ok: false, outcome: t.fail };
  return {
    ok: true,
    notes,
    stages: [
      { k: 'tramite', m: prep },
      { k: 'estudios', m: study },
      { k: 'busqueda', m: hunt },
      { k: 'tramite', m: tramite2 },
      ...t.stages,
    ],
  };
}

function ictSim(r: Rng, p: Profile, b: BlockKey | null): SimResult {
  if (b) return { ok: false, outcome: b };
  const notes: string[] = [];
  if (r() >= 0.18) return { ok: false, outcome: 'empresa_no' };
  const nego = tri(r, 1, 3, 8);
  const tramite = tri(r, 1, 2.5, 5);
  const loss = lossModel(r, 0.08, 0.3, 0.2, 'pierde_trabajo');
  if (loss.fail) return { ok: false, outcome: loss.fail };
  notes.push(...loss.notes);
  const t = natTail(r, p, 24, loss.delay, notes);
  if (t.fail) return { ok: false, outcome: t.fail };
  return { ok: true, notes, stages: [{ k: 'busqueda', m: nego }, { k: 'tramite', m: tramite }, ...t.stages] };
}

function spouseSim(r: Rng, p: Profile, b: BlockKey | null): SimResult {
  if (b) return { ok: false, outcome: b };
  const notes: string[] = [];
  if (r() < 0.08) return { ok: false, outcome: 'fam_denegado' };
  const tramite = tri(r, 2, 4, 8);
  const t = natTail(r, p, 12, 0, notes);
  if (t.fail) return { ok: false, outcome: t.fail };
  return { ok: true, notes, stages: [{ k: 'tramite', m: tramite }, ...t.stages] };
}

/* ---------- Catálogo de rutas ---------- */
export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'dnv_uge',
    name: 'Nómada digital desde España (UGE, 3 años)',
    short: 'Trabajo remoto actual, permiso pedido ya en España',
    checks: (p) => dnvChecks(p, false),
    sim: dnvSim(false),
  },
  {
    id: 'dnv_consul',
    name: 'Nómada digital con visado desde Bogotá (1 año)',
    short: 'Mismos requisitos, trámite consular y renovación',
    checks: (p) => dnvChecks(p, true),
    sim: dnvSim(true),
  },
  {
    id: 'blue',
    name: 'Contrato con empresa española (Tarjeta Azul / altamente cualificado)',
    short: 'Patrocinio desde Colombia',
    checks: blueChecks,
    sim: blueSim,
  },
  {
    id: 'tourist',
    name: 'Viajar 90 días de turista a buscar empleo',
    short: 'Buscar presencialmente, sin poder trabajar',
    checks: touristChecks,
    sim: touristSim,
  },
  {
    id: 'student',
    name: 'Máster en España y empleo después',
    short: 'Estancia por estudios y luego permiso de trabajo',
    checks: studentChecks,
    sim: studentSim,
  },
  {
    id: 'ict',
    name: 'Traslado intraempresarial',
    short: 'Tu empresa te mueve a su sede en España',
    checks: ictChecks,
    sim: ictSim,
  },
  {
    id: 'spouse',
    name: 'Pareja o cónyuge español(a)',
    short: 'Residencia familiar y nacionalidad en 1 año',
    checks: spouseChecks,
    sim: spouseSim,
  },
  {
    id: 'irregular',
    name: 'Quedarse irregular y esperar el arraigo',
    short: 'No recomendado',
    checks: irregularChecks,
    sim: irregularSim,
  },
];

export const OUTCOMES: Record<OutcomeKey, string> = {
  ok_fast: 'Pasaporte en 4 años o menos',
  ok_mid: 'Pasaporte entre 4 años y tu horizonte',
  ok_late: 'Pasaporte, pero después de tu horizonte',
  bloq_ingresos: 'Bloqueado: ingresos bajo el umbral',
  bloq_empleador: 'Bloqueado: empleador sin trabajo remoto, sin autorización o sin antigüedad de empresa',
  bloq_antig: 'Bloqueado: antigüedad insuficiente',
  bloq_salario: 'Bloqueado: salario objetivo bajo el umbral',
  bloq_ahorros: 'Bloqueado: ahorros insuficientes',
  bloq_sede: 'Bloqueado: tu empresa no tiene sede en España',
  bloq_pareja: 'Bloqueado: sin pareja española',
  dnv_fx: 'Cae bajo el umbral el día de la solicitud (tipo de cambio)',
  denegado_docs: 'Solicitud denegada (contrato, extractos, apostillas)',
  renov: 'No logra renovar el permiso al año',
  pierde_trabajo: 'Pierde el trabajo que sostiene el permiso',
  sin_oferta: 'No consigue una oferta con patrocinio a tiempo',
  oferta_bajo: 'La oferta queda por debajo del umbral salarial',
  visa_estudio: 'Visado de estudios denegado',
  sin_empleo_post: 'Termina los estudios sin empleo patrocinado',
  irregular_expulsion: 'Es detectado: sanción o expulsión con prohibición de entrada',
  irregular_recursos: 'Se queda sin recursos y regresa',
  arraigo_denegado: 'Arraigo denegado',
  empresa_no: 'La empresa no acepta trasladarlo',
  fam_denegado: 'Permiso familiar denegado o cuestionado',
  nat_denegada: 'Nacionalidad denegada',
  nat_archivada: 'Expediente de nacionalidad archivado',
};

export const STAGES: Record<StageKey, string> = {
  busqueda: 'Búsqueda o negociación',
  tramite: 'Trámite y visado',
  estudios: 'Estudios',
  irregular: 'Irregular (no cuenta)',
  residencia: 'Residencia legal que cuenta',
  preparacion: 'Expediente y examen CCSE',
  espera: 'Espera de resolución',
  jura: 'Jura y registro',
};

export const STAGE_ORDER: StageKey[] = [
  'busqueda',
  'tramite',
  'estudios',
  'irregular',
  'residencia',
  'preparacion',
  'espera',
  'jura',
];

export function runScenario(def: ScenarioDef, p: Profile, seed: number, N: number): SimOutcome[] {
  const r = mulberry32(seed);
  const b = blocker(def.checks(p));
  const out: SimOutcome[] = [];
  for (let i = 0; i < N; i++) {
    const x = def.sim(r, p, b);
    if (x.ok === true) {
      let m = 0;
      for (const s of x.stages) m += s.m;
      out.push({ ...x, m });
    } else {
      out.push(x);
    }
  }
  return out;
}

export function summarize(res: SimOutcome[], horizon: number): Summary {
  const N = res.length;
  const ok = res.filter((x): x is Extract<SimOutcome, { ok: true }> => x.ok);
  const ms = ok.map((x) => x.m).sort((a, b) => a - b);
  const q = (f: number): number | null => (ms.length ? ms[Math.min(ms.length - 1, Math.floor(f * ms.length))] : null);
  const within = ok.filter((x) => x.m <= horizon);
  const out: Partial<Record<OutcomeKey, number>> = {};
  res.forEach((x) => {
    const k: OutcomeKey = x.ok === true ? (x.m <= 48 ? 'ok_fast' : x.m <= horizon ? 'ok_mid' : 'ok_late') : x.outcome;
    out[k] = (out[k] || 0) + 1;
  });
  const nn: Record<string, number> = {};
  let clean = 0;
  within.forEach((x) => {
    if (!x.notes.length) clean++;
    else {
      const seen = new Set<string>();
      x.notes.forEach((n) => {
        if (!seen.has(n)) {
          seen.add(n);
          nn[n] = (nn[n] || 0) + 1;
        }
      });
    }
  });
  const order: StageKey[] = [];
  const sums: Partial<Record<StageKey, number>> = {};
  if (ok.length) {
    ok[0].stages.forEach((s) => {
      if (order.indexOf(s.k) < 0) order.push(s.k);
    });
    ok.forEach((x) => {
      x.stages.forEach((s) => {
        sums[s.k] = (sums[s.k] || 0) + s.m;
      });
    });
  }
  let segs: Stage[] = order.filter((k) => sums[k]).map((k) => ({ k, m: (sums[k] as number) / ok.length }));
  const tot = segs.reduce((a, s) => a + s.m, 0);
  const med = q(0.5);
  if (tot && med) segs = segs.map((s) => ({ k: s.k, m: (s.m * med) / tot }));
  const curve: number[] = [];
  let j = 0;
  for (let x = 0; x <= 96; x++) {
    while (j < ms.length && ms[j] <= x) j++;
    curve.push(j / N);
  }
  return {
    N,
    rate: within.length / N,
    rate48: ok.filter((x) => x.m <= 48).length / N,
    p10: q(0.1),
    p50: med,
    p90: q(0.9),
    out,
    nn,
    clean: within.length ? clean / within.length : 0,
    withinN: within.length,
    segs,
    curve,
  };
}

/* ---------- Formato ---------- */
export const nf0 = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const eur = (n: number): string => `${nf0(n)} €`;
export const pc = (x: number): string => `${Math.round(x * 100)} %`;
export const yrs = (m: number): string => `${(m / 12).toFixed(1).replace('.', ',')} años`;
export const months1 = (m: number): string => m.toFixed(1).replace('.', ',');

/* ---------- Lectura crítica por ruta ---------- */
export function critique(id: string, p: Profile): string[] {
  const out: string[] = [];
  if (id === 'dnv_uge' || id === 'dnv_consul') {
    const thr = dnvThreshold(p);
    if (id === 'dnv_uge') {
      out.push(
        'Es el camino más directo si ya tienes trabajo remoto: los colombianos entran a España sin visado Schengen hasta 90 días, así que puedes entrar como turista y pedir el permiso desde allí (plazo legal de 20 días hábiles, con silencio positivo). El permiso inicial es de 3 años y el reloj de la nacionalidad corre desde que lo tienes.',
      );
    } else {
      out.push(
        'Mismos requisitos que la ruta UGE, con peor trámite: cita consular, permiso inicial de 1 año y una renovación donde vuelven a revisar tus ingresos. Como los colombianos no necesitan visado para entrar, solo tiene sentido si quieres llegar con el permiso ya resuelto.',
      );
    }
    out.push(
      `El cuello de botella no es el trámite sino tu empleador y tu salario. El umbral es de ${eur(thr)} brutos al mes (${eur(thr * 12)} al año). Algunas páginas muestran cifras menores, como 2.442 €; toma 2.849 € como valor prudente.`,
    );
    if (p.empleo === 'none') {
      out.push('Sin un trabajo remoto en marcha no hay visado de nómada digital. No sirve “buscar trabajo remoto desde España”.');
    } else if (p.ingreso < thr) {
      out.push(
        `Hoy te faltan ${eur(thr - p.ingreso)} al mes. Con un sueldo en pesos, la forma habitual de cerrar esa brecha es cambiar a un empleador que pague en dólares o euros.`,
      );
    } else if (p.ingreso < thr * 1.1) {
      out.push(
        'Tu margen es menor al 10 %: un mal día del tipo de cambio en la solicitud o la renovación puede dejarte fuera. Busca al menos un 15 % de colchón.',
      );
    }
    if ((p.empleo === 'colombian' || p.empleo === 'foreign') && !p.autoriza) {
      out.push(
        'Sin una carta que autorice el teletrabajo desde España no hay solicitud. Muchas empresas se niegan por riesgos fiscales y de seguridad social.',
      );
    }
    out.push(
      'Mientras dure esta autorización no puedes trabajar para empresas españolas (los autónomos pueden tener hasta ~20 % de ingresos de fuente española). Fiscalmente serás residente si pasas más de 183 días en España: consulta el régimen de impatriados con un gestor.',
    );
    if (p.viajaMucho) {
      out.push(
        'Viajar mucho es el perfil de riesgo para la continuidad de residencia: el modelo le asigna 12 % de probabilidad de perder entre 9 y 24 meses.',
      );
    }
  } else if (id === 'blue') {
    out.push(
      'Es la ruta más estable si sale: permiso y trabajo en un solo paso, con hasta 20 días hábiles en la UGE-CE si la empresa califica. El cuello de botella es conseguir que una empresa española patrocine a alguien que todavía está en Colombia.',
    );
    out.push(
      `El umbral de 2026 es de ${eur(K.BLUE)} brutos al año para la Tarjeta Azul (${eur(K.BLUE_RED)} en categorías reducidas). Muchos puestos de nivel medio en España pagan menos, así que el umbral filtra más de lo que parece. El permiso de profesional altamente cualificado tiene un umbral parecido: verifícalo con la empresa o su gestoría.`,
    );
    if (p.ofertaSalario < K.BLUE) {
      out.push(
        `Tu salario objetivo de ${eur(p.ofertaSalario)} queda ${eur(K.BLUE - p.ofertaSalario)} por debajo del umbral general. Negociar por encima de ${eur(K.BLUE)} pesa más que cualquier otro ajuste.`,
      );
    }
    if (p.oferta === 'none') {
      out.push(
        'Sin un proceso activo, el modelo asume que solo ~3 % de las veces aparece una oferta cada mes. Si hoy no tienes entrevistas, esta ruta es una apuesta de largo plazo.',
      );
    }
  } else if (id === 'tourist') {
    out.push(
      'Es legal y barato de intentar, pero estadísticamente poco probable: no puedes trabajar durante la estancia y pocas empresas inician un patrocinio con alguien presente solo 90 días. Cuenta con gastar unos 5.000 a 6.000 € sin garantía.',
    );
    out.push(
      'Si fracasa, el riesgo real no es perder el dinero sino la tentación de quedarte: esa decisión te mueve a la ruta irregular, la peor de la lista.',
    );
    if (p.oferta === 'firm') {
      out.push('Con una oferta firme no necesitas viajar a buscar: la ruta de contrato lo resuelve sin gastar los 90 días.');
    }
  } else if (id === 'student') {
    out.push(
      'Abre la puerta a vivir allí, pero con coste: matrícula más 12 meses de vida (≈ 20.000 €). Después necesitas empleo con patrocinio; el modelo asume ~40 % de éxito en 12 meses.',
    );
    out.push(
      'El reloj de nacionalidad es el punto débil: el modelo parte de que arranca con la residencia por trabajo. Activa el supuesto optimista en el panel solo si un abogado te confirma que tu estancia por estudios cuenta.',
    );
    out.push('Tiene sentido si quieres cambiar de rol y construir red local, no como atajo al pasaporte.');
  } else if (id === 'ict') {
    out.push(
      'Solo sirve si tu empleador (o su grupo) tiene sede en España y decide trasladarte. Es rápido cuando ocurre, pero depende por completo de la voluntad de la empresa: es una conversación con recursos humanos, no un trámite que tú controles.',
    );
  } else if (id === 'spouse') {
    out.push(
      'Es el atajo real: residencia como familiar de ciudadano español y nacionalidad tras 1 año de residencia legal si hay matrimonio. No se improvisa: la relación debe ser genuina y estar documentada, y las oficinas revisan los matrimonios de conveniencia.',
    );
  } else if (id === 'irregular') {
    out.push(
      'La regularización extraordinaria de 2026 cerró el 30 de junio de 2026 y exigía estar en España antes del 1 de enero de 2026: no aplica a quien llega ahora.',
    );
    out.push(
      'Quedarte tras los 90 días es una infracción, no puedes trabajar legalmente y el arraigo exige unos 2 años de permanencia que no cuentan para la nacionalidad. El resultado típico son más de 6 años con riesgos altos. Las condiciones del arraigo pueden cambiar: verifícalas con un abogado.',
    );
  }
  return out;
}
