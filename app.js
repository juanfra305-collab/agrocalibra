/* Interfaz de AgroCalibra. El estado guarda los textos tal como se escribieron. */
{
  const A = window.Agro, $ = id => document.getElementById(id);
  const CLAVE = 'agrocalibra.v1';
  const enClaude = !!window.claude;
  const TIPOS = {
    aimg: 'Aire inducido, gota media-gruesa', aiug: 'Aire inducido, ultra gruesa',
    plano: 'Abanico plano estándar', cono: 'Cono hueco',
  };
  const UNIDADES = ['L/ha', 'cc/ha', 'kg/ha', 'g/ha'];
  const CAMPOS = ['lote', 'ha', 'cap', 'tasa', 'muerto', 'picoOtro', 'kmh', 'altura', 'tipo', 'montada', 'medido', 'tel', 'obs'];
  const INICIAL = {
    lote: 'Lote 4 - Soja Enlist cerrando surco', ha: '92', cap: '3500', tasa: '100', muerto: '0',
    pico: '52,5', picoOtro: '', kmh: '16', altura: '', alturaManual: false, tipo: 'aimg', montada: 'auto', medido: '', tel: '', obs: '',
    ejemplo: true, sec: { sA: true, sB: false, sC: true, sD: false },
    productos: [
      { nombre: 'Aceite metilado', dosis: '500', unidad: 'cc/ha', form: 'ec', envase: '20' },
      { nombre: 'Glufosinato', dosis: '2', unidad: 'L/ha', form: 'sl', envase: '20' },
      { nombre: 'Coragen', dosis: '50', unidad: 'cc/ha', form: 'sc', envase: '1' },
      { nombre: 'Corrector de agua', dosis: '100', unidad: 'cc/ha', form: 'corrector', envase: '5' },
    ],
  };
  const copia = o => JSON.parse(JSON.stringify(o));
  const vacio = () => ({ nombre: '', dosis: '', unidad: 'L/ha', form: '', envase: '' });
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const n = (v, d = 0, min = 0) => v.toLocaleString('es-AR', { maximumFractionDigits: d, minimumFractionDigits: min, useGrouping: true });
  const plural = (c, s, p) => `${n(c)} ${c === 1 ? s : p}`;
  const cantidad = (v, liq) => v < 0.99995
    ? `${n(v * 1000, v < 0.01 ? 1 : 0)} ${liq ? 'cc' : 'g'}`
    : `${n(v, 2, 2)} ${liq ? 'L' : 'kg'}`;

  let S = copia(INICIAL), vista = 'datos', R = null, reloj;

  function normalizar(g) {
    const b = { ...copia(INICIAL), ...(g && typeof g === 'object' ? g : {}) };
    if (!TIPOS[b.tipo]) b.tipo = 'aimg';
    if (!A.PASTILLAS.some(p => p.cal === b.montada)) b.montada = 'auto';
    if (!Array.isArray(b.productos)) b.productos = [];
    b.productos = b.productos.map(p => ({ ...vacio(), ...p })).map(p => ({
      ...p, unidad: UNIDADES.includes(p.unidad) ? p.unidad : 'L/ha', form: A.FORMULACIONES[p.form] ? p.form : '',
    }));
    b.sec = { ...INICIAL.sec, ...b.sec };
    return b;
  }
  function leer() { try { return JSON.parse(localStorage.getItem(CLAVE)); } catch { return null; } }
  function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(S)); } catch { /* sin almacenamiento */ } }

  /* ---------- Validación y cálculo ---------- */
  const distancia = () => A.num(S.pico === 'otro' ? S.picoOtro : S.pico);
  const errProd = p => ({
    nombre: !p.nombre.trim(), dosis: !(A.num(p.dosis, A_esChica(p.unidad)) > 0), form: !p.form,
    envase: !!p.envase.trim() && !(A.num(p.envase) > 0),
  });
  function A_esChica(u) { return u === 'cc/ha' || u === 'g/ha'; }

  function evaluar() {
    const d = {
      ha: A.num(S.ha, true), cap: A.num(S.cap, true), tasa: A.num(S.tasa, true),
      muerto: S.muerto.trim() ? A.num(S.muerto, true) : 0, cm: distancia(), kmh: A.num(S.kmh),
    };
    const alt = A.num(S.altura);
    const errores = [], mal = {};
    const pedir = (id, ok, txt) => { if (!ok) { errores.push(txt); mal[id] = true; } };
    pedir('ha', d.ha > 0, 'Falta la superficie del lote.');
    pedir('cap', d.cap > 0, 'Falta la capacidad del tanque.');
    pedir('tasa', d.tasa > 0, 'Falta la tasa de aplicación.');
    pedir('muerto', d.muerto >= 0, 'El margen extra no es un número válido.');
    pedir('picoOtro', d.cm > 0, 'Falta la distancia entre picos.');
    pedir('kmh', d.kmh > 0, 'Falta la velocidad de avance.');
    pedir('altura', alt > 0, 'Falta la altura de botalón.');
    if (!S.productos.length) errores.push('Agregá al menos un producto a la receta.');
    S.productos.forEach((p, i) => {
      const e = errProd(p), q = p.nombre.trim() || `Producto ${i + 1}`;
      if (e.nombre) errores.push(`Producto ${i + 1}: falta el nombre.`);
      if (e.dosis) errores.push(`${q}: falta la dosis.`);
      if (e.form) errores.push(`${q}: elegí la formulación.`);
      if (e.envase) errores.push(`${q}: el envase no es un número válido.`);
    });
    const base = ['ha', 'cap', 'tasa', 'muerto', 'picoOtro', 'kmh'].every(k => !mal[k]);
    const r = base ? A.calcular({
      ...d,
      productos: S.productos.filter(p => { const e = errProd(p); return !e.nombre && !e.dosis && !e.form; })
        .map(p => ({ nombre: p.nombre.trim(), dosis: A.num(p.dosis, A_esChica(p.unidad)), unidad: p.unidad, form: p.form, envase: A.num(p.envase) || 0 })),
    }) : null;
    if (!r) return { d, errores, mal, r: null };

    r.alt = alt;
    r.auto = S.montada === 'auto';
    r.past = r.auto ? r.cal.sugerida : r.cal.opciones.find(o => o.cal === S.montada);
    if (r.excede) errores.push(`El último tanque con el margen extra suma ${n(r.ultimo.litros)} L y no entra en ${n(d.cap)} L. Bajá el margen o la carga.`);
    for (const t of [r.completo, r.ultimo]) if (t && t.liquidos > t.litros) { errores.push('Los productos líquidos ocupan más que el tanque. Revisá dosis y unidades.'); break; }

    const av = r.avisos = [];
    if (!r.past) av.push(`Ningún calibre de 01 a 08 da ${n(r.cal.cc)} cc/min entre 2,5 y 4,5 bar. Cambiá la velocidad o la tasa.`);
    else if (!r.past.ok) av.push(`La pastilla ${r.past.cal} necesitaría ${n(r.past.bar, 1)} bar, fuera del rango de 2,5 a 4,5 bar.${r.cal.sugerida ? ` Conviene la ${r.cal.sugerida.cal} ${r.cal.sugerida.color.toLowerCase()}.` : ''}`);
    if (d.kmh > 20) av.push(`A ${n(d.kmh, 1)} km/h aumentan la deriva y el movimiento del botalón. Conviene bajar la velocidad.`);
    if (S.tipo === 'cono') av.push('Muchos conos huecos no siguen el caudal ISO y trabajan a otra presión. Confirmá con la tabla del fabricante.');
    if (r.ultimo && r.llenos && r.ultimo.litros < d.cap * 0.15) av.push(`El último tanque es de solo ${n(r.ultimo.litros)} L y puede agitar mal. Podés repartir el lote en ${r.llenos + 1} tanques iguales de ${n(d.ha * d.tasa / (r.llenos + 1))} L.`);
    if (r.ultimo && d.muerto > 0) av.push(`Los ${n(d.muerto)} L extra del último tanque son agua: el producto se calcula solo para las ${n(r.haUltimo, 2)} ha, así que ese caldo queda ${n(d.muerto / r.ultimo.litros * 100, 1)}% más diluido.`);
    if (!r.ultimo && d.muerto > 0) av.push('El lote cierra justo con tanques llenos, así que el margen extra no se suma.');
    if ([r.completo, r.ultimo].some(t => t && t.justo)) av.push('Los productos líquidos ocupan más del 40% del tanque: se carga menos agua inicial que el 60% habitual.');
    return { d, errores, mal, r };
  }

  /* ---------- Textos ---------- */
  const frase = r => {
    const u = r.ultimo && `1 tanque de ${n(r.ultimo.litros)} L`;
    const c = r.llenos && plural(r.llenos, 'tanque lleno', 'tanques llenos');
    return [c, u].filter(Boolean).join(' + ');
  };
  const pastTxt = r => (r.past ? `${r.past.cal} ${r.past.color}` : 'Sin calibre');
  function pasos(t) {
    return [
      { agua: true, t: 'Agua inicial', c: `${n(t.inicial)} L`, tip: 'Encender la agitación y no cortarla.' },
      ...t.items.map(p => ({ t: p.nombre, c: cantidad(p.cant, p.liquido), f: A.FORMULACIONES[p.form].corto, tip: A.FORMULACIONES[p.form].tip })),
      { agua: true, t: 'Completar con agua', c: `${n(t.final)} L`, tip: `Hasta llegar a ${n(t.litros)} L.` },
    ];
  }
  const envTxt = p => (p.envases ? `${plural(p.envases, 'envase', 'envases')} de ${n(p.envase, 2)} ${p.liquido ? 'L' : 'kg'}` : '');
  const tituloTanque = (r, k) => (k === 'completo' ? (r.llenos === 1 ? 'Tanque lleno' : `Tanques llenos (${r.llenos} iguales)`) : r.llenos ? 'Último tanque' : 'Tanque único');
  const PRACTICAS = ['Viento menor a 12-15 km/h, sin calma total.', 'Humedad relativa mayor a 50%.', 'Temperatura menor a 28-30 °C.', 'Agitación continua desde la carga hasta terminar.', 'Prueba de compatibilidad en frasco antes de cargar el tanque.'];
  const fecha = () => new Date().toLocaleDateString('es-AR');

  function mensaje({ d, r }) {
    const li = x => String(x).replace(/[*_~`]/g, '');
    const L = ['🚜 *ORDEN DE PULVERIZACIÓN*', `📍 *${li(S.lote.trim() || 'Lote sin nombre')}*`, `📅 ${fecha()}`];
    if (S.ejemplo) L.push('', '⚠️ *RECETA DE EJEMPLO: NO CARGAR*');
    L.push('', `• Superficie: *${n(d.ha, 2)} ha*`, `• Tasa: *${n(d.tasa, 1)} L/ha*`, `• Tanque: ${n(d.cap)} L (${n(r.haTanque, 2)} ha por tanque)`, `• Carga: *${frase(r)}*`,
      '', '⚙️ *CALIBRACIÓN*',
      `• Pastilla: *${pastTxt(r)}* - ${TIPOS[S.tipo]}`);
    if (r.past) L.push(`• Presión aprox.: ${n(r.past.bar, 1)} bar`);
    L.push(`• Caudal por pico: *${n(r.cal.cc)} cc/min* (${n(r.cal.q, 2, 2)} L/min)`,
      `• Velocidad: ${n(d.kmh, 1)} km/h`, `• Picos a ${n(d.cm, 1)} cm, botalón a ${n(r.alt)} cm`);
    for (const k of ['completo', 'ultimo']) if (r[k]) {
      L.push('', `💧 *${tituloTanque(r, k).toUpperCase()}: ${n(r[k].litros)} L* (${n(r[k].ha, 2)} ha)`);
      pasos(r[k]).forEach((p, i) => L.push(`${i + 1}. ${li(p.t)}: *${p.c}*`));
    }
    L.push('', '📦 *TOTAL PARA EL LOTE*');
    r.totales.forEach(p => L.push(`• ${li(p.nombre)}: *${cantidad(p.total, p.liquido)}*${p.envases ? ` (${envTxt(p)})` : ''}`));
    L.push('', '⚠️ *CONDICIONES*', ...PRACTICAS.map(x => '• ' + x));
    if (S.obs.trim()) L.push('', '📝 *OBSERVACIONES*', li(S.obs.trim()));
    return L.join('\n');
  }

  /* ---------- Dibujo ---------- */
  function tanque(litros, cap, rot) {
    const f = Math.min(1, litros / cap), y = 8 + 56 * (1 - f);
    const id = 'c' + rot.replace(/\W/g, '');
    return `<div class="w-full max-w-[124px]"><svg viewBox="0 0 120 84" class="block w-full">
      <clipPath id="${id}"><rect x="4" y="8" width="112" height="56" rx="24"/></clipPath>
      <rect x="46" y="1" width="28" height="9" rx="3" fill="#94a3b8"/>
      <rect x="4" y="8" width="112" height="56" rx="24" fill="#f8fafc"/>
      <g clip-path="url(#${id})"><rect x="0" y="${y}" width="120" height="60" fill="#c9e265"/><rect x="0" y="50" width="120" height="14" fill="#a5c13c" opacity=".7"/></g>
      <path d="M36 8v56M84 8v56" stroke="#0a2f19" stroke-opacity=".28" stroke-width="3"/>
      <rect x="4" y="8" width="112" height="56" rx="24" fill="none" stroke="#fff" stroke-width="3"/>
      <path d="M20 66h22v14H20zM78 66h22v14H78z" fill="#94a3b8"/></svg>
      <p class="text-center font-bold text-base leading-tight mt-1 whitespace-nowrap">${esc(rot)}</p></div>`;
  }
  const dato = (t, v, s) => `<div><dt class="text-[15px] font-semibold text-agro-100 leading-tight">${t}</dt><dd class="font-tit font-bold text-2xl sm:text-3xl leading-tight">${v}</dd><dd class="text-[15px] font-semibold text-agro-100 leading-tight">${s}</dd></div>`;

  function dibujarCabecera({ d, r }) {
    $('titulo').textContent = S.lote.trim() || 'Lote sin nombre';
    $('resumen').textContent = r ? `${n(d.ha, 2)} ha: ${frase(r)}` : 'Completá los datos para calcular.';
    if (!r) { $('tanques').innerHTML = $('claves').innerHTML = ''; return; }
    const max = r.ultimo ? 3 : 4, dib = Math.min(r.llenos, r.llenos > max ? max - 1 : max);
    let h = '';
    for (let i = 0; i < dib; i++) h += tanque(1, 1, r.llenos > dib && i === dib - 1 ? `y ${n(r.llenos - dib + 1)} más` : `${n(d.cap)} L`).replaceAll('id="c', `id="k${i}`).replaceAll('url(#c', `url(#k${i}`);
    if (r.ultimo) h += tanque(r.ultimo.litros, d.cap, `${n(r.ultimo.litros)} L`).replaceAll('id="c', 'id="ku').replaceAll('url(#c', 'url(#ku');
    $('tanques').innerHTML = h;
    const sw = r.past ? `<span class="inline-block w-5 h-5 rounded-full border-2 border-white align-[-2px]" style="background:${r.past.hex}"></span> ${r.past.cal}` : 'Sin calibre';
    $('claves').innerHTML = dato('Caudal por pico', n(r.cal.cc), 'cc/min') + dato(r.auto ? 'Pastilla sugerida' : 'Pastilla', sw, r.past ? `${r.past.color}, ${n(r.past.bar, 1)} bar` : 'en rango') + dato('Botalón', r.alt > 0 ? n(r.alt) : '-', 'cm sobre el objetivo');
  }

  const bloqueTanque = (r, k) => !r[k] ? '' : `<article class="bloque"><div class="cab"><h2 class="text-2xl leading-tight">${tituloTanque(r, k)}</h2><p class="font-semibold">${n(r[k].litros)} L para ${n(r[k].ha, 2)} ha${k === 'completo' && r.llenos > 1 ? ' cada uno' : ''}</p></div><ol>${pasos(r[k]).map((p, i) => `<li class="paso ${p.agua ? 'agua' : ''}"><span class="paso-n">${i + 1}</span><div class="flex-1"><p class="font-bold text-lg leading-snug" style="overflow-wrap:anywhere">${esc(p.t)}</p>${p.f || p.tip ? `<p class="text-[15px] text-slate-700 leading-snug">${[p.f, p.tip].filter(Boolean).join('. ')}</p>` : ''}</div><p class="shrink-0 font-tit font-bold text-2xl leading-8 whitespace-nowrap">${p.c}</p></li>`).join('')}</ol></article>`;

  function dibujarSalida({ d, r, errores }) {
    let h = '';
    if (errores.length) h += `<div class="error"><p class="font-bold">Falta corregir antes de enviar:</p><ul class="list-disc pl-5">${errores.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>`;
    if (r) {
      if (S.ejemplo) h += '<p class="aviso">Receta de ejemplo: no cargar con estas dosis.</p>';
      if (r.avisos.length) h += `<ul class="aviso grid gap-2">${r.avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>`;
      if (r.totales.length) {
        h += bloqueTanque(r, 'completo') + bloqueTanque(r, 'ultimo');
        h += `<article class="bloque"><div class="cab"><h2 class="text-2xl leading-tight">Insumos para el lote</h2><p class="font-semibold">Total para ${n(d.ha, 2)} ha</p></div><ul>${r.totales.map(p => `<li class="paso"><div class="flex-1"><p class="font-bold text-lg leading-snug" style="overflow-wrap:anywhere">${esc(p.nombre)}</p><p class="text-[15px] text-slate-700">${p.envases ? envTxt(p) + (p.sobra > 0.0005 ? `, sobran ${cantidad(p.sobra, p.liquido)}` : ', justo') : 'Sin tamaño de envase cargado'}</p></div><p class="shrink-0 font-tit font-bold text-2xl leading-8 whitespace-nowrap">${cantidad(p.total, p.liquido)}</p></li>`).join('')}</ul></article>`;
      }
      h += `<article class="bloque"><div class="cab"><h2 class="text-2xl leading-tight">Calibración</h2><p class="font-semibold">${n(r.cal.q, 2, 2)} L/min = ${n(r.cal.cc)} cc en 1 minuto por pico</p></div><div class="p-4 grid gap-3"><p>${TIPOS[S.tipo]}. Picos a ${n(d.cm, 1)} cm, ${n(d.kmh, 1)} km/h, botalón a ${r.alt > 0 ? n(r.alt) : '-'} cm.</p><div><p class="font-bold mb-1">Presión que pide cada calibre</p>${r.cal.opciones.filter(o => o.bar >= 1 && o.bar <= 9).map(o => `<div class="flex items-center gap-2 py-1 ${o.ok ? 'font-bold' : 'text-slate-600'}"><span class="shrink-0 w-5 h-5 rounded-full border-2 border-slate-700" style="background:${o.hex}"></span><span class="w-28">${o.cal} ${o.color}</span><span class="w-20 text-right tabular-nums">${n(o.bar, 1, 1)} bar</span><span class="flex-1 pl-2">${o.ok ? 'En rango' : o.bar < A.PMIN ? 'Baja' : 'Alta'}</span></div>`).join('') || '<p>Ningún calibre de 01 a 08 sirve para este caudal.</p>'}</div></div></article>`;
      if (S.obs.trim()) h += `<article><h2 class="text-2xl">Observaciones</h2><p class="whitespace-pre-wrap" style="overflow-wrap:anywhere">${esc(S.obs.trim())}</p></article>`;
    }
    h += `<article class="rounded-2xl bg-agro-50 p-4"><h2 class="text-2xl mb-2">Antes de aplicar</h2><ul class="list-disc pl-5 grid gap-1">${PRACTICAS.map(x => `<li>${x}</li>`).join('')}</ul><p class="mt-3 text-[15px] text-slate-700">El marbete de cada producto manda sobre el orden, las dosis y las mezclas que muestra esta app.</p></article>`;
    $('salida').innerHTML = h;
  }

  function dibujarProductos() {
    const op = (l, v) => l.map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('');
    $('productos').innerHTML = S.productos.map((p, i) => `<div class="rounded-xl bg-slate-100 p-4 grid gap-3" data-i="${i}">
      <div class="flex items-end gap-3"><div class="flex-1"><label class="lab" for="p${i}n">Producto</label><input class="campo" id="p${i}n" data-k="nombre" maxlength="60" value="${esc(p.nombre)}"></div>
      <button type="button" data-quitar="${i}" class="h-12 px-3 rounded-lg border-2 border-slate-500 bg-white font-bold text-red-800" aria-label="Quitar ${esc(p.nombre || 'producto')}">Quitar</button></div>
      <div class="grid grid-cols-3 gap-3 items-end"><div><label class="lab" for="p${i}d">Dosis</label><input class="campo" id="p${i}d" data-k="dosis" inputmode="decimal" value="${esc(p.dosis)}"></div>
      <div><label class="lab" for="p${i}u">Unidad</label><select class="campo" id="p${i}u" data-k="unidad">${op(UNIDADES.map(u => [u, u]), p.unidad)}</select></div>
      <div><label class="lab" for="p${i}e">Envase (${p.unidad === 'L/ha' || p.unidad === 'cc/ha' ? 'L' : 'kg'})</label><input class="campo" id="p${i}e" data-k="envase" inputmode="decimal" placeholder="Opcional" value="${esc(p.envase)}"></div></div>
      <div><label class="lab" for="p${i}f">Formulación</label><select class="campo" id="p${i}f" data-k="form"><option value="">Elegir</option>${op(Object.entries(A.FORMULACIONES).map(([k, f]) => [k, f.nombre]), p.form)}</select></div></div>`).join('');
  }

  function marcarProductos() {
    S.productos.forEach((p, i) => {
      const e = errProd(p), tocado = p.nombre || p.dosis || p.form;
      for (const [s, k] of [['n', 'nombre'], ['d', 'dosis'], ['f', 'form'], ['e', 'envase']]) $(`p${i}${s}`).setAttribute('aria-invalid', !!(tocado && e[k]));
    });
  }

  /* Recalcula todo sin tocar el campo que se está escribiendo */
  function actualizar() {
    const cm = distancia(), sug = A.alturaSugerida(cm);
    if (!S.alturaManual) { S.altura = sug > 0 ? String(sug) : ''; $('altura').value = S.altura; }
    R = evaluar();
    const { r, d, errores, mal } = R;
    for (const id of ['ha', 'cap', 'tasa', 'muerto', 'picoOtro', 'kmh', 'altura']) $(id).setAttribute('aria-invalid', !!mal[id]);
    document.querySelectorAll('[data-tasa]').forEach(b => b.setAttribute('aria-pressed', d.tasa >= +b.dataset.min && d.tasa <= +b.dataset.max));
    document.querySelectorAll('[data-pico]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pico === S.pico));
    $('otroBox').hidden = S.pico !== 'otro';
    $('alturaTxt').textContent = sug > 0 ? `Sugerida para picos a ${n(cm, 1)} cm: ${sug} cm sobre el objetivo, con pastillas de 110°.` : '';
    $('alturaAuto').hidden = !S.alturaManual;
    $('ejemplo').hidden = !S.ejemplo;
    marcarProductos();

    $('montadaTxt').textContent = r && r.past ? `La ${pastTxt(r)} da el caudal a ${n(r.past.bar, 1)} bar.` : '';
    $('jarraTxt').textContent = r ? `Cada pico tiene que dar ${n(r.cal.cc)} cc en 1 minuto. El equipo recorre 50 m en ${n(r.cal.seg50, 1)} segundos: en ese tiempo son ${n(r.cal.cc * r.cal.seg50 / 60)} cc.` : 'Completá los datos para calcular el caudal.';
    const m = A.num(S.medido, true), res = $('jarraRes');
    if (r && m > 0) {
      const x = (m / r.cal.cc - 1) * 100, ab = Math.abs(x), real = m / 1000 * 600 / (d.cm / 100 * d.kmh);
      res.textContent = `${x >= 0 ? '+' : '-'}${n(ab, 1)}% contra lo calculado. Estarías aplicando ${n(real)} L/ha. ${ab <= 5 ? 'Bien calibrado.' : ab <= 10 ? 'Ajustá la presión.' : 'Más de 10%: ajustá la presión y revisá o cambiá la pastilla.'}`;
      res.className = 'font-bold mt-2 ' + (ab <= 5 ? 'text-agro-700' : 'text-red-800');
    } else res.textContent = S.medido.trim() && !(m > 0) ? 'Escribí un número de cc.' : '';

    const tel = A.telefono(S.tel);
    $('telTxt').textContent = tel === null ? 'Número incompleto. Escribilo con código de área, sin 0 ni 15.' : tel ? `Se abre el chat con +${tel}.` : 'Con código de área, sin 0 ni 15. Si lo dejás vacío, elegís el contacto en WhatsApp.';
    $('tel').setAttribute('aria-invalid', tel === null);

    dibujarCabecera(R); dibujarSalida(R);
    const listo = r && !errores.length;
    const txt = listo ? mensaje(R) : '';
    $('previa').textContent = txt || 'El mensaje aparece cuando los datos están completos.';
    for (const id of ['copiar', 'pdf', 'imprimir']) $(id).disabled = !listo;
    for (const id of ['wa', 'wa2']) {
      $(id).setAttribute('aria-disabled', !listo);
      if (listo) $(id).href = `https://wa.me/${tel || ''}?text=${encodeURIComponent(txt)}`; else $(id).removeAttribute('href');
    }
    document.querySelector('[data-ver=orden]').textContent = errores.length ? 'Ver orden (incompleta)' : 'Ver orden';
    guardar();
  }

  function volcar() {
    CAMPOS.forEach(k => { $(k).value = S[k]; });
    Object.entries(S.sec).forEach(([k, v]) => { if ($(k)) $(k).open = v; });
    dibujarProductos(); actualizar();
  }
  function ver(v, subir = true) {
    vista = document.body.dataset.vista = v;
    // En la barra del celular siempre queda a mano el paso siguiente.
    $('irOrden').hidden = v === 'orden'; $('wa2').hidden = v !== 'orden';
    $('irDatos').hidden = v === 'datos'; $('barra').classList.toggle('grid-cols-2', v === 'orden');
    if (subir) scrollTo(0, 0);
  }
  function aviso(t, deshacer) {
    clearTimeout(reloj);
    const x = $('toast'); x.textContent = t; x.hidden = false;
    if (deshacer) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'underline font-bold min-h-[44px] px-2 text-caldo'; b.textContent = 'Deshacer';
      b.onclick = () => { S = deshacer; volcar(); x.hidden = true; };
      x.append(b);
    }
    reloj = setTimeout(() => { x.hidden = true; }, deshacer ? 8000 : 4000);
  }

  /* ---------- PDF ---------- */
  function cargarPdf() {
    return window.jspdf ? Promise.resolve() : new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = 'jspdf.umd.min.js'; s.onload = ok; s.onerror = no; document.head.append(s);
    });
  }
  function crearPdf({ d, r }) {
    const p = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    const X = 15, W = 180; let y = 0;
    const lugar = h => { if (y + h > 282) { p.addPage(); y = 18; } };
    const fuente = (t, b, c = 20) => { p.setFont('helvetica', b ? 'bold' : 'normal'); p.setFontSize(t); p.setTextColor(c); };
    const titulo = t => { lugar(20); y += 5; p.setFillColor(23, 85, 45); p.rect(X, y, W, 8, 'F'); fuente(12, true, 255); p.text(t, X + 3, y + 5.6); y += 8; };
    const fila = (a, b, nota) => {
      fuente(11, false); const l = p.splitTextToSize(a, 118);
      const h = l.length * 5 + (nota ? 4.5 : 0) + 3; lugar(h);
      p.text(l, X + 3, y + 5.2); fuente(11, true); p.text(b, X + W - 3, y + 5.2, { align: 'right' });
      if (nota) { fuente(9, false, 90); p.text(nota, X + 3, y + l.length * 5 + 4.4); }
      y += h; p.setDrawColor(200); p.line(X, y, X + W, y);
    };
    const parrafo = t => { fuente(10.5, false); for (const l of p.splitTextToSize(t, W - 6)) { lugar(5.5); p.text(l, X + 3, y + 5); y += 5.2; } };
    p.setFillColor(10, 47, 25); p.rect(0, 0, 210, 30, 'F');
    fuente(18, true, 255); p.text('AgroCalibra - Orden de Pulverización', X, 13);
    fuente(12, false, 255); p.text(p.splitTextToSize(S.lote.trim() || 'Lote sin nombre', 140)[0], X, 22); p.text(fecha(), X + W, 22, { align: 'right' });
    y = 32;
    if (S.ejemplo) { fuente(13, true, 170); p.setTextColor(170, 0, 0); p.text('RECETA DE EJEMPLO: NO CARGAR', X, y + 5); y += 7; }
    titulo('Resumen');
    fila('Superficie y tasa', `${n(d.ha, 2)} ha a ${n(d.tasa, 1)} L/ha`);
    fila('Tanques', frase(r), `Tanque de ${n(d.cap)} L, ${n(r.haTanque, 2)} ha por tanque`);
    fila('Pastilla', pastTxt(r) + (r.past ? ` a ${n(r.past.bar, 1)} bar` : ''), TIPOS[S.tipo]);
    fila('Caudal por pico', `${n(r.cal.cc)} cc/min (${n(r.cal.q, 2, 2)} L/min)`);
    fila('Velocidad, picos y botalón', `${n(d.kmh, 1)} km/h, ${n(d.cm, 1)} cm, ${n(r.alt)} cm`);
    for (const k of ['completo', 'ultimo']) if (r[k]) {
      titulo(`${tituloTanque(r, k)}: ${n(r[k].litros)} L para ${n(r[k].ha, 2)} ha`);
      pasos(r[k]).forEach((s, i) => fila(`${i + 1}. ${s.t}${s.f ? ` (${s.f})` : ''}`, s.c));
    }
    titulo('Insumos para el lote');
    r.totales.forEach(t => fila(t.nombre, cantidad(t.total, t.liquido), envTxt(t)));
    if (r.avisos.length) { titulo('Para revisar'); r.avisos.forEach(parrafo); }
    if (S.obs.trim()) { titulo('Observaciones'); parrafo(S.obs.trim()); }
    titulo('Antes de aplicar'); PRACTICAS.forEach(x => parrafo('- ' + x));
    parrafo('El marbete de cada producto manda sobre el orden, las dosis y las mezclas de esta orden.');
    return p.output('blob');
  }
  async function exportarPdf() {
    const actual = R, b = $('pdf'); b.disabled = true;
    try {
      await cargarPdf();
      const data = crearPdf(actual);
      const slug = (S.lote || 'lote').normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'lote';
      const filename = `orden-${slug}.pdf`;
      if (enClaude) {
        const dl = await window.claude.use('downloads');
        if (!dl) { aviso('La descarga no está disponible en esta vista. Usá la app instalada.'); return; }
        await dl.save({ filename, data });
        return;
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      aviso('PDF listo en tus descargas.');
    } catch { aviso('No se guardó el PDF. Probá de nuevo.'); }
    finally { b.disabled = !(R.r && !R.errores.length); }
  }

  async function copiar() {
    const t = mensaje(R);
    try { await navigator.clipboard.writeText(t); aviso('Orden copiada. Pegala en WhatsApp.'); return; } catch { /* plan B */ }
    const x = document.createElement('textarea'); x.value = t; x.style.position = 'fixed'; x.style.opacity = 0;
    document.body.append(x); x.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* nada */ } x.remove();
    aviso(ok ? 'Orden copiada. Pegala en WhatsApp.' : 'No se pudo copiar. Abrí el mensaje de abajo y copialo a mano.');
  }

  /* ---------- Eventos ---------- */
  $('tipo').innerHTML = Object.entries(TIPOS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
  $('montada').innerHTML = '<option value="auto">Que lo sugiera la app</option>' + A.PASTILLAS.map(p => `<option value="${p.cal}">${p.cal} ${p.color}</option>`).join('');

  $('datos').addEventListener('submit', e => e.preventDefault());
  $('datos').addEventListener('input', e => {
    const t = e.target, card = t.closest('[data-i]');
    $('toast').hidden = true;
    if (card) {
      const p = S.productos[+card.dataset.i]; p[t.dataset.k] = t.value; S.ejemplo = false;
      if (t.dataset.k === 'unidad') card.querySelector('label[for$=e]').textContent = `Envase (${t.value === 'L/ha' || t.value === 'cc/ha' ? 'L' : 'kg'})`;
    } else if (CAMPOS.includes(t.id)) {
      S[t.id] = t.value;
      if (t.id === 'altura') S.alturaManual = true;
    } else return;
    actualizar();
  });
  $('datos').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tasa) { S.tasa = $('tasa').value = b.dataset.tasa; actualizar(); }
    else if (b.dataset.pico) { S.pico = b.dataset.pico; actualizar(); if (S.pico === 'otro') $('picoOtro').focus(); }
    else if (b.dataset.quitar) {
      const antes = copia(S), [q] = S.productos.splice(+b.dataset.quitar, 1);
      dibujarProductos(); actualizar(); aviso(`${q.nombre || 'Producto'} quitado.`, antes);
    }
  });
  $('alturaAuto').onclick = () => { S.alturaManual = false; actualizar(); };
  $('agregar').onclick = () => { S.productos.push(vacio()); dibujarProductos(); actualizar(); $(`p${S.productos.length - 1}n`).focus(); };
  $('vaciar').onclick = () => { const antes = copia(S); S.productos = [vacio()]; S.ejemplo = false; dibujarProductos(); actualizar(); aviso('Receta vacía.', antes); };
  $('nueva').onclick = () => {
    const antes = copia(S);
    // Se conservan el equipo y el contratista; cambia el lote.
    S = { ...S, lote: '', ha: '', medido: '', obs: '', ejemplo: false, productos: [vacio()], sec: { ...S.sec, sA: true, sC: true } };
    volcar(); ver('datos'); aviso('Orden nueva. Se mantuvo tu equipo.', antes);
  };
  document.querySelectorAll('.sec').forEach(s => s.addEventListener('toggle', () => { S.sec[s.id] = s.open; guardar(); }));
  $('barra').addEventListener('click', e => { const b = e.target.closest('[data-ver]'); if (b) ver(b.dataset.ver); });
  $('copiar').onclick = copiar; $('pdf').onclick = exportarPdf;
  $('imprimir').onclick = () => window.print(); $('imprimir').hidden = enClaude;

  const hot = window.claude && window.claude.hot;
  function iniciar(d) { S = normalizar((d && d.S) || leer()); volcar(); ver((d && d.vista) || 'datos', false); }
  iniciar(null);
  if (hot) {
    if (hot.snapshot) hot.snapshot(() => ({ S, vista }));
    if (hot.ready) hot.ready(d => { if (d && d.S) iniciar(d); }); else if (hot.data) iniciar(hot.data);
  }
  if (!enClaude && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
}
