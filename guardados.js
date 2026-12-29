/* Historial de órdenes, productos y contratistas guardados en este teléfono. Usa window.AgroApp, que arma app.js. */
{
  const P = window.AgroApp, A = window.Agro, $ = id => document.getElementById(id), { esc } = P;
  const K = { h: 'agrocalibra.historial', p: 'agrocalibra.productos', c: 'agrocalibra.contratistas' };
  const leer = k => { try { const x = JSON.parse(localStorage.getItem(K[k])); return Array.isArray(x) ? x : []; } catch { return []; } };
  const grabar = (k, v) => { try { localStorage.setItem(K[k], JSON.stringify(v)); return true; } catch { return false; } };
  const copia = o => JSON.parse(JSON.stringify(o));
  const igual = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const firma = s => JSON.stringify([s.equipo, s.faja, s.nPicos, s.lote, s.ha, s.cap, s.tasa, s.muerto, s.pico, s.picoOtro, s.kmh, s.altura, s.tipo, s.montada, s.obs, s.contratista, s.tel, s.productos]);
  const ficha = ({ nombre, dosis, unidad, form, envase, activo }) => ({ nombre: nombre.trim(), dosis, unidad, form, envase, activo: activo || '' });
  const MAX = 200;

  function guardarProducto(p) { return grabar('p', [ficha(p), ...leer('p').filter(x => !igual(x.nombre, p.nombre))].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))); }
  function guardarContratista() {
    const s = P.estado(), nombre = s.contratista.trim();
    if (!nombre || !A.telefono(s.tel)) return false;
    return grabar('c', [{ nombre, tel: s.tel.trim() }, ...leer('c').filter(x => !igual(x.nombre, nombre))].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
  }
  /* Se llama al enviar, copiar, exportar o imprimir. Las recetas de ejemplo no se guardan. */
  function guardarOrden(manual) {
    const s = P.estado(), r = P.resultado();
    if (!r.r || r.errores.length) { if (manual) P.aviso('Completá la orden antes de guardarla.'); return; }
    if (s.ejemplo) { if (manual) P.aviso('Es la receta de ejemplo. Cargá la tuya para guardarla.'); return; }
    const h = leer('h'), f = firma(s);
    if (h[0] && firma(h[0].s) === f) { if (manual) P.aviso('Esta orden ya está guardada.'); return; }
    const ok = grabar('h', [{ id: Date.now(), s: copia(s), t: P.frase(r.r) }, ...h].slice(0, MAX));
    s.productos.forEach(guardarProducto); guardarContratista(); dibujar();
    if (manual || !ok) P.aviso(ok ? 'Orden guardada en el historial.' : 'No hay espacio para guardar en este teléfono.');
  }

  const chip = (k, i, x, sub) => `<span class="inline-flex rounded-lg border-2 border-slate-400 bg-white overflow-hidden"><button type="button" data-${k}="${i}" class="min-h-[48px] px-3 text-left font-semibold leading-tight" style="overflow-wrap:anywhere">${esc(x.nombre)}<span class="block text-[15px] text-slate-600">${esc(sub)}</span></button><button type="button" data-borrar-${k}="${i}" class="min-w-[44px] border-l-2 border-slate-300 font-bold text-red-800" aria-label="Borrar ${esc(x.nombre)} de la lista">×</button></span>`;
  function dibujar() {
    const p = leer('p'), c = leer('c'), h = leer('h');
    $('misProductos').hidden = !p.length;
    $('listaProductos').innerHTML = p.map((x, i) => chip('mp', i, x, `${x.dosis} ${x.unidad}`)).join('');
    $('misContratistas').hidden = !c.length;
    $('listaContratistas').innerHTML = c.map((x, i) => chip('mc', i, x, x.tel)).join('');
    const q = $('buscarHist').value.trim().toLowerCase();
    const l = h.filter(o => !q || `${o.s.lote} ${o.s.contratista || ''} ${o.s.productos.map(x => x.nombre).join(' ')}`.toLowerCase().includes(q));
    $('buscarHist').parentElement.hidden = h.length < 4;
    $('listaHist').innerHTML = l.map(o => `<li class="bloque p-4"><p class="font-bold text-lg leading-snug" style="overflow-wrap:anywhere">${esc(o.s.lote.trim() || 'Lote sin nombre')}</p>
      <p class="text-[15px] text-slate-700">${new Date(o.id).toLocaleDateString('es-AR')}, ${esc(o.s.ha)} ha. ${esc(o.t)}${o.s.contratista ? `. ${esc(o.s.contratista)}` : ''}</p>
      <p class="text-[15px] text-slate-700" style="overflow-wrap:anywhere">${esc(o.s.productos.map(x => x.nombre).join(', '))}</p>
      <div class="grid grid-cols-3 gap-2 mt-3"><button type="button" class="chip" data-abrir="${o.id}">Abrir</button><button type="button" class="chip" data-duplicar="${o.id}">Duplicar</button><button type="button" class="chip text-red-800" data-borrar="${o.id}">Borrar</button></div></li>`).join('')
      || `<li class="text-slate-700">${h.length ? 'Ninguna orden coincide.' : 'Todavía no hay órdenes. Se guardan solas al enviar, copiar, exportar o imprimir.'}</li>`;
  }
  const cerrar = () => { if ($('historial').open) $('historial').close(); };

  $('verHistorial').onclick = () => { dibujar(); $('historial').showModal(); };
  $('cerrarHist').onclick = cerrar;
  $('buscarHist').oninput = dibujar;
  $('guardarOrden').onclick = () => guardarOrden(true);
  $('historial').addEventListener('click', e => {
    if (e.target === $('historial')) { cerrar(); return; }
    const b = e.target.closest('button'); if (!b) return;
    const id = +(b.dataset.abrir || b.dataset.duplicar || b.dataset.borrar), h = leer('h'), o = h.find(x => x.id === id);
    if (!o) return;
    if (b.dataset.borrar) {
      if (b.dataset.seguro) { grabar('h', h.filter(x => x.id !== id)); dibujar(); }
      else { b.dataset.seguro = 1; b.textContent = '¿Seguro?'; }
      return;
    }
    const s = copia(o.s); cerrar();
    if (b.dataset.duplicar) { Object.assign(s, { lote: '', ha: '', medido: '', obs: '' }); P.cargar(s, 'datos', 'Orden duplicada. Completá lote y superficie.'); $('lote').focus(); }
    else P.cargar(s, 'orden', 'Orden abierta.');
  });
  $('datos').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset, s = P.estado();
    if (d.mp) {
      const x = leer('p')[+d.mp]; if (!x) return;
      const n = copia(s); n.productos = n.productos.filter(p => p.nombre || p.dosis || p.form);
      if (n.ejemplo) n.productos = [];
      if (n.productos.some(p => igual(p.nombre, x.nombre))) { P.aviso(`${x.nombre} ya está en la receta.`); return; }
      n.productos.push(x); n.ejemplo = false; P.cargar(n, null, `${x.nombre} agregado.`);
    } else if (d.mc) {
      const x = leer('c')[+d.mc]; if (x) P.cargar({ ...copia(s), contratista: x.nombre, tel: x.tel }, null, `Contratista: ${x.nombre}.`);
    } else if (d.borrarMp) { grabar('p', leer('p').filter((x, i) => i !== +d.borrarMp)); dibujar(); }
    else if (d.borrarMc) { grabar('c', leer('c').filter((x, i) => i !== +d.borrarMc)); dibujar(); }
    else if (d.guardarProducto) {
      const p = s.productos[+d.guardarProducto];
      if (!p.nombre.trim() || !p.form || !(A.num(p.dosis) > 0)) { P.aviso('Completá nombre, dosis y formulación.'); return; }
      const ok = guardarProducto(p); dibujar(); P.aviso(ok ? `${p.nombre.trim()} guardado en tus productos.` : 'No se pudo guardar en este teléfono.');
    } else if (b.id === 'guardarContratista') { const ok = guardarContratista(); dibujar(); P.aviso(ok ? 'Contratista guardado.' : 'Completá el nombre y un número válido.'); }
  });
  for (const id of ['wa', 'wa2']) $(id).addEventListener('click', () => { if ($(id).href) guardarOrden(false); });
  for (const id of ['copiar', 'pdf', 'imprimir']) $(id).addEventListener('click', () => guardarOrden(false));
  dibujar();
}
