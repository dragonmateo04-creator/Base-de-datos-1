/* ============================================================
   vista.js - Todo el renderizado de la interfaz (sin lógica de datos)
   ============================================================ */
const Vista = {
  $: (id) => document.getElementById(id),

  esc(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },

  moneda(n) { return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0); },

  fecha(v) {
    const d = new Date(String(v).replace(' ', 'T'));
    return isNaN(d) ? this.esc(v) : d.toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
  },

  formatear(valor, tipo) {
    if (valor === null || valor === undefined || valor === '') return '<span class="vacio">—</span>';
    if (tipo === 'moneda') return this.moneda(valor);
    if (tipo === 'fecha') return this.fecha(valor);
    if (tipo === 'stock') {
      const n = Number(valor);
      const clase = n === 0 ? 'etiqueta-peligro' : n <= 5 ? 'etiqueta-aviso' : 'etiqueta-ok';
      return `<span class="etiqueta ${clase}">${n}</span>`;
    }
    return this.esc(valor);
  },

  /* ---------- Menú ---------- */
  pintarMenu(elementos, activo) {
    this.$('menu').innerHTML = elementos.map((e) =>
      `<button class="menu-item ${e.id === activo ? 'activo' : ''}" data-accion="navegar" data-vista="${e.id}">
         <span class="menu-icono">${e.icono}</span><span>${this.esc(e.texto)}</span>
       </button>`).join('');
  },

  titulo(texto) { this.$('titulo-pagina').textContent = texto; },
  estado(texto) { this.$('estado-bd').textContent = texto; },

  alternarMenu(forzar) {
    const abierto = this.$('lateral').classList.toggle('abierto', forzar);
    this.$('velo').classList.toggle('visible', abierto);
  },

  /* ---------- Panel de estadísticas ---------- */
  pintarPanel(s) {
    const tarjeta = (icono, texto, valor, clase, vista) =>
      `<button class="tarjeta-estadistica ${clase}" data-accion="navegar" data-vista="${vista}">
         <span class="estadistica-icono">${icono}</span>
         <span><span class="estadistica-valor">${valor}</span><span class="estadistica-texto">${texto}</span></span>
       </button>`;
    const maxUnidades = Math.max(1, ...s.topProductos.map((p) => p.unidades));

    this.$('contenido').innerHTML = `
      <div class="cabecera-seccion"><div><h2>Resumen del negocio</h2><p class="sub">Datos actuales de tu base de datos.</p></div></div>
      <div class="rejilla-estadisticas">
        ${tarjeta('👥', 'Clientes', s.clientes, 'c-azul', 'clientes')}
        ${tarjeta('🚚', 'Proveedores', s.proveedores, 'c-violeta', 'proveedores')}
        ${tarjeta('📦', 'Productos', s.productos, 'c-teal', 'productos')}
        ${tarjeta('🛒', 'Ventas', s.ventas, 'c-ambar', 'ventas')}
        ${tarjeta('💶', 'Ingresos totales', this.moneda(s.ingresos), 'c-verde', 'ventas')}
        ${tarjeta('🏷️', 'Valor del inventario', this.moneda(s.inventario), 'c-rosa', 'productos')}
      </div>
      <div class="rejilla-paneles">
        <section class="tarjeta">
          <h3>Últimas ventas</h3>
          ${s.ultimasVentas.length ? `<ul class="lista">${s.ultimasVentas.map((v) =>
            `<li><span><strong>${this.esc(v.producto)}</strong><small>${this.esc(v.cliente)} · ${this.fecha(v.fecha_venta)}</small></span><b>${this.moneda(v.total)}</b></li>`).join('')}</ul>`
            : '<p class="vacio-panel">Aún no hay ventas. Registra la primera desde la sección Ventas.</p>'}
        </section>
        <section class="tarjeta">
          <h3>Productos más vendidos</h3>
          ${s.topProductos.length ? `<ul class="barras">${s.topProductos.map((p) =>
            `<li><span class="barra-nombre">${this.esc(p.nombre)}</span>
               <span class="barra-pista"><span class="barra-relleno" style="width:${Math.round((p.unidades / maxUnidades) * 100)}%"></span></span>
               <b>${p.unidades}</b></li>`).join('')}</ul>`
            : '<p class="vacio-panel">Todavía no hay datos de ventas.</p>'}
        </section>
        <section class="tarjeta">
          <h3>Stock bajo (5 unidades o menos)</h3>
          ${s.stockBajo.length ? `<ul class="lista">${s.stockBajo.map((p) =>
            `<li><span><strong>${this.esc(p.nombre)}</strong></span>${this.formatear(p.unidades_disponibles, 'stock')}</li>`).join('')}</ul>`
            : '<p class="vacio-panel">Todos los productos tienen stock suficiente.</p>'}
        </section>
      </div>`;
  },

  /* ---------- Tabla de una entidad ---------- */
  pintarTabla(entidad, filas, busqueda) {
    const E = ENTIDADES[entidad];
    this.$('contenido').innerHTML = `
      <div class="cabecera-seccion">
        <div><h2>${E.plural}</h2><p class="sub">${E.descripcion}</p></div>
        <button class="btn btn-primario" data-accion="nuevo">＋ ${E.articulo} ${E.singular}</button>
      </div>
      <section class="tarjeta">
        <div class="barra-herramientas">
          <label class="buscador"><span>🔍</span>
            <input id="buscador" type="search" autocomplete="off" placeholder="Buscar en ${E.plural.toLowerCase()}…" value="${this.esc(busqueda)}">
          </label>
          <span class="contador" id="contador"></span>
        </div>
        <div class="tabla-contenedor">
          <table class="tabla">
            <thead><tr>${E.columnas.map((c) => `<th>${c.l}</th>`).join('')}<th class="col-acciones">Acciones</th></tr></thead>
            <tbody id="cuerpo-tabla"></tbody>
          </table>
        </div>
      </section>`;
    this.actualizarFilas(entidad, filas, busqueda);
  },

  actualizarFilas(entidad, filas, busqueda) {
    const E = ENTIDADES[entidad];
    const cuerpo = this.$('cuerpo-tabla');
    if (!filas.length) {
      cuerpo.innerHTML = `<tr><td colspan="${E.columnas.length + 1}" class="tabla-vacia">
        ${busqueda ? 'Ningún resultado coincide con tu búsqueda.' : `Aún no hay ${E.plural.toLowerCase()}. Pulsa «${E.articulo} ${E.singular}» para añadir el primero.`}</td></tr>`;
    } else {
      cuerpo.innerHTML = filas.map((f) => `<tr>
        ${E.columnas.map((c) => `<td data-etiqueta="${c.l}">${this.formatear(f[c.k], c.f)}</td>`).join('')}
        <td class="col-acciones">
          <button class="btn-icono" title="Editar" aria-label="Editar" data-accion="editar" data-id="${f.id}">✏️</button>
          <button class="btn-icono peligro" title="Eliminar" aria-label="Eliminar" data-accion="eliminar" data-id="${f.id}">🗑️</button>
        </td></tr>`).join('');
    }
    this.$('contador').textContent = `${filas.length} ${filas.length === 1 ? 'registro' : 'registros'}`;
  },

  /* ---------- Formulario (modal) ---------- */
  abrirFormulario(entidad, opciones, valores, id) {
    const E = ENTIDADES[entidad];
    const titulo = id === null ? `${E.articulo} ${E.singular}` : `Editar ${E.singular} n.º ${id}`;
    const campo = (c) => {
      const v = valores[c.n] ?? '';
      let control;
      if (c.t === 'select') {
        control = `<select name="${c.n}" id="f-${c.n}"><option value="">Selecciona…</option>${(opciones[c.n] || []).map((o) =>
          `<option value="${o.id}" ${String(o.id) === String(v) ? 'selected' : ''} ${o.precio !== undefined ? `data-precio="${o.precio}" data-stock="${o.stock}"` : ''}>${this.esc(o.texto)}</option>`).join('')}</select>`;
      } else if (c.t === 'datetime') {
        control = `<input type="datetime-local" name="${c.n}" id="f-${c.n}" value="${this.esc(v)}">`;
      } else if (c.t === 'number') {
        control = `<input type="number" name="${c.n}" id="f-${c.n}" value="${this.esc(v)}" min="${c.min ?? ''}" step="${c.step || 'any'}" inputmode="decimal">`;
      } else {
        control = `<input type="${c.t}" name="${c.n}" id="f-${c.n}" value="${this.esc(v)}" maxlength="${c.max || 200}" autocomplete="off">`;
      }
      return `<div class="campo"><label for="f-${c.n}">${c.l}${c.req ? ' <span class="oblig">*</span>' : ''}</label>${control}
        <small class="error" data-error="${c.n}"></small></div>`;
    };
    const extra = entidad === 'ventas'
      ? '<p class="nota" id="nota-venta"></p><p class="nota">El stock del producto se descuenta al guardar la venta y se devuelve si la editas o eliminas.</p>' : '';
    const m = this.$('modal');
    m.innerHTML = `
      <div class="modal-caja" role="dialog" aria-modal="true" aria-labelledby="modal-titulo">
        <div class="modal-cabecera"><h3 id="modal-titulo">${titulo}</h3>
          <button class="btn-icono" data-accion="cerrar" aria-label="Cerrar">✕</button></div>
        <form id="form-entidad" novalidate>
          <div class="modal-cuerpo">
            <div class="alerta-error" id="error-general" hidden></div>
            <div class="rejilla-formulario">${E.campos.map(campo).join('')}</div>
            ${extra}
          </div>
          <div class="modal-pie">
            <button type="button" class="btn btn-secundario" data-accion="cerrar">Cancelar</button>
            <button type="submit" class="btn btn-primario">${id === null ? `Crear ${E.singular}` : 'Guardar cambios'}</button>
          </div>
        </form>
      </div>`;
    m.hidden = false;
    const primero = m.querySelector('input, select');
    if (primero) primero.focus();
  },

  cerrarFormulario() { this.$('modal').hidden = true; this.$('modal').innerHTML = ''; },

  leerFormulario(entidad) {
    const datos = {};
    ENTIDADES[entidad].campos.forEach((c) => { datos[c.n] = this.$('form-entidad').elements[c.n].value; });
    return datos;
  },

  mostrarErrores(errores, general) {
    document.querySelectorAll('[data-error]').forEach((el) => { el.textContent = ''; });
    document.querySelectorAll('.campo.con-error').forEach((el) => el.classList.remove('con-error'));
    Object.entries(errores).forEach(([nombre, mensaje]) => {
      const el = document.querySelector(`[data-error="${nombre}"]`);
      if (el) { el.textContent = mensaje; el.closest('.campo').classList.add('con-error'); }
    });
    const caja = this.$('error-general');
    if (caja) { caja.hidden = !general; caja.textContent = general || ''; }
    const primero = document.querySelector('.campo.con-error input, .campo.con-error select');
    if (primero) primero.focus();
  },

  notaVenta(texto) { const n = this.$('nota-venta'); if (n) n.textContent = texto; },

  /* ---------- Confirmación de eliminación ---------- */
  confirmar(titulo, mensaje) {
    return new Promise((resolver) => {
      const c = this.$('confirmacion');
      c.innerHTML = `
        <div class="modal-caja pequena" role="alertdialog" aria-modal="true">
          <div class="modal-cabecera"><h3>${this.esc(titulo)}</h3></div>
          <div class="modal-cuerpo"><p>${this.esc(mensaje)}</p></div>
          <div class="modal-pie">
            <button class="btn btn-secundario" id="conf-no">Cancelar</button>
            <button class="btn btn-peligro" id="conf-si">Eliminar</button>
          </div>
        </div>`;
      c.hidden = false;
      const cerrar = (r) => { c.hidden = true; c.innerHTML = ''; document.removeEventListener('keydown', tecla); resolver(r); };
      const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); cerrar(false); } };
      document.addEventListener('keydown', tecla, true);
      this.$('conf-si').onclick = () => cerrar(true);
      this.$('conf-no').onclick = () => cerrar(false);
      this.$('conf-no').focus();
    });
  },

  /* ---------- Avisos ---------- */
  aviso(texto, tipo = 'ok') {
    const el = document.createElement('div');
    el.className = `aviso aviso-${tipo}`;
    el.textContent = texto;
    this.$('avisos').appendChild(el);
    setTimeout(() => { el.classList.add('saliendo'); setTimeout(() => el.remove(), 300); }, tipo === 'error' ? 6000 : 3000);
  },

  errorCritico(mensaje) {
    this.$('contenido').innerHTML = `<div class="alerta-error grande"><h2>No se pudo iniciar la aplicación</h2><p>${this.esc(mensaje)}</p></div>`;
    this.estado('Error');
  }
};
