/* Motor de cálculo de AgroCalibra. Funciones puras, sin DOM: se puede probar en Node. */
(function (root) {
  const Mezclas = root.Mezclas || require('./mezclas.js');
  // Orden de carga según el informe técnico "Orden de mezcla" de Syngenta Argentina.
  const FORMULACIONES = {
    corrector: { orden: 1, nombre: 'Corrector de agua / Secuestrante', corto: 'Corrector', tip: 'Dejar actuar unos minutos antes de seguir.' },
    wg: { orden: 2, nombre: 'Gránulos dispersables / Polvo mojable (WG / WP)', corto: 'WG / WP', tip: 'Agregar de a poco y esperar que se disperse del todo.' },
    sc: { orden: 3, nombre: 'Suspensión concentrada (SC / Flowable)', corto: 'SC', tip: 'Agitar bien el envase antes de abrirlo.' },
    sl: { orden: 5, nombre: 'Solución acuosa / Sal soluble (SL)', corto: 'SL', tip: '' },
    aceite: { orden: 6, nombre: 'Aceite / Coadyuvante', corto: 'Aceite / Coadyuvante', tip: '' },
    foliar: { orden: 7, nombre: 'Fertilizante foliar', corto: 'Foliar', tip: 'Al final.' },
    ec: { orden: 4, nombre: 'Concentrado emulsionable (EC / EW)', corto: 'EC / EW', tip: '' },
  };

  // Caudal nominal en L/min a 3 bar y código de color ISO 10625.
  const PASTILLAS = [
    { cal: '01', color: 'Naranja', hex: '#f07d00', q3: 0.39 },
    { cal: '015', color: 'Verde', hex: '#00963f', q3: 0.59 },
    { cal: '02', color: 'Amarilla', hex: '#ffd800', q3: 0.79 },
    { cal: '025', color: 'Lila', hex: '#8a5aa8', q3: 0.99 },
    { cal: '03', color: 'Azul', hex: '#0067b1', q3: 1.18 },
    { cal: '04', color: 'Roja', hex: '#dc0f17', q3: 1.58 },
    { cal: '05', color: 'Marrón', hex: '#7a4a2b', q3: 1.97 },
    { cal: '06', color: 'Gris', hex: '#8c9196', q3: 2.37 },
    { cal: '08', color: 'Blanca', hex: '#ffffff', q3: 3.16 },
  ];
  const PMIN = 2.5, PMAX = 4.5, PMED = 3.5;

  /* Lee números escritos a la argentina: "2,5", "2.5", "3.500". Con miles=true, "3.500" es 3500. */
  function num(v, miles) {
    let s = String(v == null ? '' : v).trim().replace(/\s/g, '');
    if (!s) return NaN;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (miles && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
  }

  const esLiquido = u => u === 'L/ha' || u === 'cc/ha';
  const esChica = u => u === 'cc/ha' || u === 'g/ha';

  /* Altura para pastillas de 110°: 35 cm -> 40, 52,5 cm -> 55, 70 cm -> 75 */
  const alturaSugerida = cm => (cm > 0 ? Math.max(40, Math.round((cm * 1.05) / 5) * 5) : NaN);

  const presion = (q, p) => 3 * (q / p.q3) ** 2;

  function calibrar(tasa, cm, kmh) {
    const q = (tasa * (cm / 100) * kmh) / 600;
    const opciones = PASTILLAS.map(p => {
      const bar = presion(q, p);
      return { ...p, bar, ok: bar >= PMIN && bar <= PMAX };
    });
    const sugerida = opciones.filter(o => o.ok).sort((a, b) => Math.abs(a.bar - PMED) - Math.abs(b.bar - PMED))[0] || null;
    return { q, cc: q * 1000, opciones, sugerida, seg50: 50 / (kmh / 3.6) };
  }

  /* Avión y dron: el caudal sale del ancho de faja. Sin cantidad de picos, solo hay caudal total. */
  function calibrarAereo(tasa, faja, kmh, picos) {
    const haMin = (kmh * faja) / 600, total = tasa * haMin, q = picos > 0 ? total / picos : null;
    return { haMin, total, q, cc: q ? q * 1000 : null, opciones: [], sugerida: null };
  }

  function armarTanque(ha, litros, productos) {
    const items = productos.map(p => ({ ...p, cant: p.dosisBase * ha }));
    const liquidos = items.reduce((s, p) => s + (p.liquido ? p.cant : 0), 0);
    let inicial = Math.round(litros * 0.6);
    let final = litros - inicial - liquidos;
    const justo = final < 0;
    if (justo) { inicial = Math.max(0, litros - liquidos); final = 0; }
    return { ha, litros, items, liquidos, inicial, final, justo };
  }

  /* d: { ha, cap, tasa, muerto, cm, kmh, productos:[{nombre,dosis,unidad,form,envase}] } en números */
  function calcular(d) {
    const haTanque = d.cap / d.tasa;
    let llenos = Math.floor(d.ha / haTanque + 1e-9);
    let haUltimo = d.ha - llenos * haTanque;
    if (haUltimo < 0.005) haUltimo = 0;
    const productos = d.productos
      .map((p, i) => ({
        ...p, i, liquido: esLiquido(p.unidad), orden: FORMULACIONES[p.form].orden,
        dosisBase: esChica(p.unidad) ? p.dosis / 1000 : p.dosis,
      }))
      .sort((a, b) => a.orden - b.orden || Mezclas.desempate(a) - Mezclas.desempate(b) || a.i - b.i);
    const completo = llenos ? armarTanque(haTanque, d.cap, productos) : null;
    const ultimo = haUltimo ? armarTanque(haUltimo, haUltimo * d.tasa + d.muerto, productos) : null;
    const totales = productos.map(p => {
      const total = p.dosisBase * d.ha;
      const envases = p.envase > 0 ? Math.ceil(total / p.envase - 1e-9) : null;
      return { ...p, total, envases, sobra: envases ? envases * p.envase - total : null };
    });
    return {
      haTanque, llenos, haUltimo, completo, ultimo, totales,
      excede: !!ultimo && ultimo.litros > d.cap + 1e-6,
      cal: d.faja ? calibrarAereo(d.tasa, d.faja, d.kmh, d.nPicos) : calibrar(d.tasa, d.cm, d.kmh),
    };
  }

  /* Celular argentino a formato wa.me. '' = sin número, null = inválido */
  function telefono(v) {
    let t = String(v || '').replace(/\D/g, '').replace(/^00/, '');
    if (!t) return '';
    if (t.startsWith('549') && t.length === 13) return t;
    if (t.startsWith('54') && t.length === 12) return '549' + t.slice(2);
    t = t.replace(/^0/, '');
    return t.length === 10 ? '549' + t : null;
  }

  const api = { FORMULACIONES, PASTILLAS, PMIN, PMAX, num, alturaSugerida, presion, calibrar, calibrarAereo, calcular, telefono };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Agro = api;
})(typeof window !== 'undefined' ? window : globalThis);
