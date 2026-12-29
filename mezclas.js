/* Avisos de mezcla de AgroCalibra. Solo cubre los casos listados: que no haya aviso no significa que la mezcla sea compatible. */
(function (root) {
  // Activos con alguna regla. La expresión detecta el activo por el nombre; el usuario lo puede corregir.
  const ACTIVOS = {
    enlist: { nombre: '2,4-D colina (Enlist)', re: /enlist|2[.,]?4.?d.*colina/ },
    ester: { nombre: '2,4-D éster', re: /2[.,]?4.?d.*ester/ },
    amina: { nombre: '2,4-D sal amina', re: /2[.,]?4.?d(?!b)/ },
    glifoK: { nombre: 'Glifosato potásico', re: /glifosato.*potasic|potasic.*glifosato/ },
    glifo: { nombre: 'Glifosato, otra sal', re: /glifosato|round ?up/ },
    glufo: { nombre: 'Glufosinato de amonio', re: /glufosinato|liberty/ },
    haloxi: { nombre: 'Haloxifop', re: /halox[iy]fop|galant/ },
    cleto: { nombre: 'Cletodim', re: /cleth?odim/ },
    atraWG: { nombre: 'Atrazina', re: /atrazina/ },
    ams: { nombre: 'Sulfato de amonio', re: /sulfato de amonio|\bams\b/ },
    manga: { nombre: 'Manganeso foliar', re: /mangan/ },
    cobrezinc: { nombre: 'Sulfato de cobre o de zinc', re: /sulfato de (cobre|zinc|cinc)/ },
  };
  const plano = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const detectar = nombre => { const t = plano(nombre); for (const k in ACTIVOS) if (ACTIVOS[k].re.test(t)) return k; return ''; };
  const activoDe = p => (p.activo === 'otro' ? '' : ACTIVOS[p.activo] ? p.activo : detectar(p.nombre));

  /* ctx: { tasa, tipo, aereo }. Devuelve [{ t: aviso, f: fuente }] */
  function revisar(productos, ctx) {
    const por = {}; for (const p of productos) { const a = activoDe(p); if (a) (por[a] = por[a] || []).push(p); }
    const hay = (...k) => k.some(x => por[x]), av = [], pone = (t, f) => av.push({ t, f });
    const MARB = 'marbete de Enlist Argentina', GUIA = 'guía de uso Enlist Argentina';
    if (hay('enlist') && hay('haloxi', 'cleto')) pone('Enlist con graminicida (haloxifop o cletodim): no van juntos. Primero el graminicida y Enlist 48 horas después.', MARB);
    if (hay('amina', 'ester') && hay('haloxi')) pone('2,4-D con haloxifop: baja el control de gramíneas y subir la dosis lo compensa solo en parte. Conviene aplicarlos por separado.', 'INTA, ensayo en sorgo de Alepo');
    if (hay('amina') && hay('cleto')) pone('2,4-D amina con cletodim: baja el control de gramíneas. Consultá la dosis o aplicalos por separado.', 'INTA, ensayo en sorgo de Alepo');
    if (hay('enlist') && hay('glifoK') && hay('ams')) pone('Enlist con glifosato potásico: no usar sulfato de amonio. Usá otro secuestrante.', GUIA);
    if (hay('enlist') && ctx.aereo) pone('Enlist no se aplica por vía aérea.', MARB);
    else if (hay('enlist') && ctx.tasa < 70) pone('Enlist no se aplica con menos de 70 L/ha.', MARB);
    if (hay('glufo') && ctx.tasa < 90) pone('Glufosinato necesita al menos 90 L/ha.', GUIA);
    if (hay('enlist') && (ctx.tipo === 'plano' || ctx.tipo === 'cono')) pone('Enlist se aplica solo con pastillas de aire inducido, gota gruesa a muy gruesa.', MARB);
    if (hay('amina') && hay('cobrezinc')) pone('2,4-D amina con sulfato de cobre o de zinc: puede formar gel o perder control. No los mezcles.', 'Engormix, mezclas de tanque');
    if (hay('glifo', 'glifoK') && hay('manga')) pone('Glifosato con manganeso: algunos fertilizantes de manganeso bajan el control de malezas. Mejor aplicarlo después, por separado.', 'Michigan State University');
    if (hay('ester') && hay('glifo', 'glifoK') && (por.atraWG || []).some(p => p.form === 'wg')) pone('Atrazina granulada con 2,4-D éster y glifosato: la mezcla se cortó en ensayo.', 'Engormix, ensayo de compatibilidad');
    return av;
  }
  /* La guía de Enlist pide cargarlo antes que el glifosato. */
  const desempate = p => (/^glifo/.test(activoDe(p)) ? 1 : 0);

  const api = { ACTIVOS, detectar, activoDe, revisar, desempate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Mezclas = api;
})(typeof window !== 'undefined' ? window : globalThis);
