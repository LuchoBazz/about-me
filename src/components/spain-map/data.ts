export const nf = new Intl.NumberFormat('es-ES');
export const eur = (n: number) => nf.format(Math.round(n)) + '\u00A0€';
export const pct = (n: number) => Math.round(n * 100) + '\u00A0%';

/* Precio medio de una habitación (€/mes). Tipo: f = Fotocasa (capital, jul. 2026),
   i = Idealista (2.º trim. 2026), e = estimación cuando no hay dato publicado. */
export const DATA: [string,string,number,string,string][] = [
  ['01','Álava',408,'f','Vitoria-Gasteiz'],
  ['02','Albacete',312,'f','Albacete capital'],
  ['03','Alicante',427,'f','Alicante capital'],
  ['04','Almería',324,'f','Almería capital'],
  ['05','Ávila',332,'f','Ávila capital'],
  ['06','Badajoz',291,'f','Badajoz capital'],
  ['07','Baleares',653,'f','Palma de Mallorca'],
  ['08','Barcelona',632,'f','Barcelona capital'],
  ['09','Burgos',362,'f','Burgos capital'],
  ['10','Cáceres',283,'f','Cáceres capital'],
  ['11','Cádiz',476,'f','Cádiz capital'],
  ['12','Castellón',312,'f','Castelló de la Plana'],
  ['13','Ciudad Real',309,'f','Ciudad Real capital'],
  ['14','Córdoba',291,'f','Córdoba capital'],
  ['15','A Coruña',355,'f','A Coruña capital'],
  ['16','Cuenca',298,'f','Cuenca capital'],
  ['17','Girona',450,'e','Media de Idealista (407 €) y pisos.com (490 €) para Girona capital'],
  ['18','Granada',343,'f','Granada capital'],
  ['19','Guadalajara',360,'e','Sin dato publicado: entre la media de Castilla-La Mancha (307 €) y la cercanía a Madrid'],
  ['20','Gipuzkoa',584,'f','Donostia-San Sebastián'],
  ['21','Huelva',326,'f','Huelva capital'],
  ['22','Huesca',340,'e','Sin dato publicado: a partir de Aragón (393 €) y Zaragoza capital (403 €)'],
  ['23','Jaén',265,'f','Jaén capital'],
  ['24','León',308,'f','León capital'],
  ['25','Lleida',348,'f','Lleida capital'],
  ['26','La Rioja',339,'f','Logroño'],
  ['27','Lugo',328,'f','Lugo capital'],
  ['28','Madrid',629,'f','Madrid capital'],
  ['29','Málaga',513,'f','Málaga capital'],
  ['30','Murcia',344,'f','Murcia capital'],
  ['31','Navarra',494,'f','Pamplona'],
  ['32','Ourense',310,'f','Ourense capital'],
  ['33','Asturias',337,'f','Oviedo'],
  ['34','Palencia',285,'e','Sin dato publicado: entre Castilla y León (329 €) y pisos.com (267 €) para Palencia capital'],
  ['35','Las Palmas',460,'f','Las Palmas de Gran Canaria'],
  ['36','Pontevedra',350,'f','Media de Pontevedra (327 €) y Vigo (374 €)'],
  ['37','Salamanca',321,'f','Salamanca capital'],
  ['38','S. C. de Tenerife',500,'f','Santa Cruz de Tenerife'],
  ['39','Cantabria',400,'f','Santander'],
  ['40','Segovia',490,'f','Segovia capital'],
  ['41','Sevilla',431,'f','Sevilla capital'],
  ['42','Soria',290,'e','Sin dato publicado: a partir de la media de Castilla y León (329 €)'],
  ['43','Tarragona',380,'f','Media de Tarragona y Reus'],
  ['44','Teruel',280,'e','Sin dato publicado: a partir de Aragón (393 €) y provincias vecinas de interior'],
  ['45','Toledo',384,'f','Toledo capital'],
  ['46','Valencia',467,'f','Valencia capital'],
  ['47','Valladolid',357,'f','Valladolid capital'],
  ['48','Bizkaia',617,'f','Bilbao'],
  ['49','Zamora',280,'e','Sin dato publicado: a partir de pisos.com (278 €) para Zamora capital'],
  ['50','Zaragoza',403,'f','Zaragoza capital'],
  ['51','Ceuta',415,'i','Ceuta'],
  ['52','Melilla',380,'e','Sin dato publicado fiable: estimación orientativa'],
];
export const SOURCE: Record<string,string> = { f: 'Fotocasa, julio 2026', i: 'Idealista, 2.º trimestre 2026', e: 'Estimación' };
export const NATIONAL = 505; // Fotocasa, julio 2026

/* Puntuación: 100 si la habitación cuesta ≤ 20 % del sueldo neto; 0 si cuesta ≥ 55 %. */
export const EFFORT_BEST = 0.20, EFFORT_WORST = 0.55;
export const scoreOf = (price: number, income: number) => {
  const effort = price / income;
  const s = ((EFFORT_WORST - effort) / (EFFORT_WORST - EFFORT_BEST)) * 100;
  return Math.max(0, Math.min(100, Math.round(s)));
};
export const band = (s: number) => s >= 75 ? 'Muy económica' : s >= 55 ? 'Económica' : s >= 35 ? 'Cara' : s >= 15 ? 'Muy cara' : 'Casi inasumible';

export const STOPS: [number,number[]][] = [[0,[194,65,45]],[25,[232,131,58]],[50,[240,206,85]],[75,[156,198,94]],[100,[47,158,110]]];
export const colorFor = (s: number) => {
  let a = STOPS[0], b = STOPS[STOPS.length - 1];
  for (let i = 0; i < STOPS.length - 1; i++) if (s >= STOPS[i][0] && s <= STOPS[i + 1][0]) { a = STOPS[i]; b = STOPS[i + 1]; break; }
  const t = (s - a[0]) / (b[0] - a[0] || 1);
  const rgb = a[1].map((v, i) => Math.round(v + (b[1][i] - v) * t));
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  return { css: `rgb(${rgb.join(',')})`, text: lum > 0.52 ? '#14202B' : '#FFFFFF' };
};

/* Población de nacionalidad ucraniana y búlgara por provincia.
   Padrón municipal (INE), 1 de enero de 2021. [ucranianos, búlgaros] */
export const MIG: Record<string,number[]> = {
  '01':[506,304],'02':[965,747],'03':[11506,8331],'04':[1531,2371],'05':[86,408],'06':[162,246],
  '07':[2135,5896],'08':[13191,5246],'09':[207,4071],'10':[77,49],'11':[606,264],'12':[1388,1133],
  '13':[506,662],'14':[440,151],'15':[352,257],'16':[777,757],'17':[4366,1746],'18':[578,313],
  '19':[553,1897],'20':[1491,503],'21':[939,1580],'22':[620,1799],'23':[173,106],'24':[242,1612],
  '25':[3079,2218],'26':[376,614],'27':[79,165],'28':[23352,19204],'29':[11503,3473],'30':[7433,5140],
  '31':[1549,5878],'32':[103,89],'33':[859,462],'34':[45,737],'35':[441,1205],'36':[258,313],
  '37':[255,501],'38':[937,1602],'39':[915,643],'40':[117,4870],'41':[1644,475],'42':[126,1407],
  '43':[2983,1885],'44':[185,202],'45':[1146,1149],'46':[8886,15758],'47':[281,5272],'48':[530,189],
  '49':[47,961],'50':[1499,3255],'51':[5,2],'52':[4,2],
};
/* Población latinoamericana aproximada por provincia (cifras facilitadas, redondeadas). */
export const LAT: Record<string,number> = {
  '01':28000,'02':22000,'03':195000,'04':45000,'05':10000,'06':18000,'07':145000,'08':750000,'09':26000,'10':12000,'11':42000,'12':52000,'13':24000,'14':21000,'15':88000,'16':14000,'17':92000,'18':54000,'19':36000,'20':62000,'21':22000,'22':18000,'23':15000,'24':26000,'25':38000,'26':32000,'27':24000,'28':1100000,'29':155000,'30':130000,'31':76000,'32':28000,'33':75000,'34':9500,'35':120000,'36':68000,'37':21000,'38':140000,'39':48000,'40':14000,'41':95000,'42':9000,'43':74000,'44':8500,'45':68000,'46':250000,'47':34000,'48':98000,'49':7000,'50':85000,'51':1200,'52':1000
};

/* Escala logarítmica: 0 = provincia con menos (rojo), 100 = provincia con más (verde). */
export const mkScale = (vals: number[]) => {
  const lo = Math.log10(Math.min(...vals)), hi = Math.log10(Math.max(...vals));
  return { score: (n: number) => Math.round(((Math.log10(n) - lo) / (hi - lo)) * 100), at: (s: number) => Math.pow(10, lo + (s / 100) * (hi - lo)) };
};
export const SCALES: Record<string,{score:(n:number)=>number;at:(s:number)=>number}> = { migr: mkScale(Object.values(MIG).map((v) => v[0] + v[1])), lat: mkScale(Object.values(LAT)) };
export const compact = (n: number) => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace('.', ',') + 'k' : String(n);
export const approx = (n: number) => n < 100 ? String(Math.round(n)) : n < 1000 ? String(Math.round(n / 10) * 10) : compact(Math.round(n / 100) * 100);

