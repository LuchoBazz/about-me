export type Rng = () => number;

export type EmploymentKind = 'colombian' | 'foreign' | 'freelance' | 'none';
export type OfferStatus = 'none' | 'interviewing' | 'firm';

export interface Profile {
  empleo: EmploymentKind;
  ingreso: number;
  tenure: number;
  autoriza: boolean;
  empresaAntigua: boolean;
  dep: number;
  oferta: OfferStatus;
  ofertaSalario: number;
  ahorros: number;
  viajaMucho: boolean;
  sede: boolean;
  pareja: boolean;
  contarEstudios: boolean;
  horizon: number;
}

export type CheckStatus = 'ok' | 'warn' | 'fail';

export type BlockKey =
  | 'bloq_ingresos'
  | 'bloq_empleador'
  | 'bloq_antig'
  | 'bloq_salario'
  | 'bloq_ahorros'
  | 'bloq_sede'
  | 'bloq_pareja';

export type FailKey =
  | 'dnv_fx'
  | 'denegado_docs'
  | 'renov'
  | 'pierde_trabajo'
  | 'sin_oferta'
  | 'oferta_bajo'
  | 'visa_estudio'
  | 'sin_empleo_post'
  | 'irregular_expulsion'
  | 'irregular_recursos'
  | 'arraigo_denegado'
  | 'empresa_no'
  | 'fam_denegado'
  | 'nat_denegada'
  | 'nat_archivada';

export type SuccessKey = 'ok_fast' | 'ok_mid' | 'ok_late';

export type OutcomeKey = SuccessKey | BlockKey | FailKey;

export type StageKey =
  | 'busqueda'
  | 'tramite'
  | 'estudios'
  | 'irregular'
  | 'residencia'
  | 'preparacion'
  | 'espera'
  | 'jura';

export interface Check {
  label: string;
  status: CheckStatus;
  note?: string;
  key?: BlockKey;
  thr?: number;
}

export interface Stage {
  k: StageKey;
  m: number;
}

export type SimFailure = { ok: false; outcome: FailKey | BlockKey };
export type SimSuccess = { ok: true; notes: string[]; stages: Stage[]; m?: number };
export type SimResult = SimFailure | SimSuccess;
export type SimOutcome = (SimFailure) | (SimSuccess & { m: number });

export interface LossResult {
  fail: FailKey | null;
  delay: number;
  notes: string[];
}

export type NatTail = { fail: FailKey; stages?: undefined } | { fail: null; stages: Stage[] };

export interface ScenarioDef {
  id: ScenarioId;
  name: string;
  short: string;
  checks: (p: Profile) => Check[];
  sim: (r: Rng, p: Profile, b: BlockKey | null) => SimResult;
}

export type ScenarioId =
  | 'dnv_uge'
  | 'dnv_consul'
  | 'blue'
  | 'tourist'
  | 'student'
  | 'ict'
  | 'spouse'
  | 'irregular';

export interface Summary {
  N: number;
  rate: number;
  rate48: number;
  p10: number | null;
  p50: number | null;
  p90: number | null;
  out: Partial<Record<OutcomeKey, number>>;
  nn: Record<string, number>;
  clean: number;
  withinN: number;
  segs: Stage[];
  curve: number[];
}

export interface RouteResult {
  s: ScenarioDef;
  sum: Summary;
  checks: Check[];
  blocked: boolean;
}
