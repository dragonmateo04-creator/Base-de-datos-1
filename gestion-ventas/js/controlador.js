/* ============================================================
   controlador.js - Une el modelo con la vista y gestiona los eventos
   ============================================================ */
const Controlador = {
  vistaActual: 'panel',
  busqueda: '',
  editandoId: null,
  temporizador: null,

  MENU: [
    { id: 'panel', texto: 'Panel', icono: '📊' },
    { id: 'clientes', texto: 'Clientes', icono: '👥' },
    { id: 'proveedores', texto: 'Proveedores', icono: '🚚' },
    { id: 'productos', texto: 'Productos', icono: '📦' },
    { id: 'ventas', texto: 'Ventas', icono: '🛒' }
  ],

  async iniciar() {
    await BaseDatos.iniciar();
    this.enlazarEventos();
    Vista.estado('Guardado en este navegador');
    this.navegar('panel');
  },

  navegar(id) {
    this.vistaActual = id;
    this.busqueda = '';
    Vista.pintarMenu(this.MENU, id);
    Vista.alternarMenu(false);
    this.refrescar();
  },

  refrescar() {
    const id = this.vistaActual;
    const item = this.MENU.find((m) => m.id === id);
    Vista.titulo(item.texto);
    if (id === 'panel') Vista.pintarPanel(Modelo.estadisticas());
    else Vista.pintarTabla(id, Modelo.listar(id, this.busqueda), this.busqueda);
  },

  /* ---------- Formularios ---------- */
  abrirFormulario(id = null) {
    const entidad = this.vistaActual;
    const E = ENTIDADES[entidad];
    const opciones = {};
    E.campos.filter((c) => c.t === 'select').forEach((c) => { opciones[c.n] = Modelo.opciones(c.fuente); });

    if (entidad === 'productos' && !opciones.proveedor_id.length) return Vista.aviso('Primero crea al menos un proveedor.', 'error');
    if (entidad === 'ventas' && (!opciones.cliente_id.length || !opciones.producto_id.length)) {
      return Vista.aviso('Para registrar una venta necesitas al menos un cliente y un producto.', 'error');
    }

    let valores = {};
    if (id !== null) {
      valores = { ...Modelo.obtener(entidad, id) };
      if (entidad === 'ventas') valores.fecha_venta = Modelo.fechaHaciaInput(valores.fecha_venta);
    } else if (entidad === 'ventas') {
      valores.fecha_venta = Modelo.ahoraParaInput();
    }
    this.editandoId = id;
    Vista.abrirFormulario(entidad, opciones, valores, id);
    if (entidad === 'ventas') this.actualizarNotaVenta(id === null);
  },

  /* Al elegir producto en una venta: sugiere el precio y muestra el stock */
  actualizarNotaVenta(sugerirPrecio) {
    const sel = document.getElementById('f-producto_id');
    if (!sel) return;
    const op = sel.selectedOptions[0];
    if (!op || !op.dataset.precio) return Vista.notaVenta('');
    if (sugerirPrecio) document.getElementById('f-precio_unitario').value = Number(op.dataset.precio).toFixed(2);
    let stock = Number(op.dataset.stock);
    if (this.editandoId !== null) {
      const v = Modelo.obtener('ventas', this.editandoId);
      if (v && String(v.producto_id) === sel.value) stock += v.cantidad;
    }
    Vista.notaVenta(`Unidades disponibles para esta venta: ${stock}.`);
  },

  async guardar() {
    const entidad = this.vistaActual;
    const datos = Vista.leerFormulario(entidad);
    const errores = Modelo.validar(entidad, datos);
    if (Object.keys(errores).length) return Vista.mostrarErrores(errores, 'Revisa los campos marcados.');
    try {
      if (this.editandoId === null) await Modelo.crear(entidad, datos);
      else await Modelo.actualizar(entidad, this.editandoId, datos);
      const E = ENTIDADES[entidad];
      Vista.cerrarFormulario();
      this.refrescar();
      Vista.aviso(this.editandoId === null ? `${E.singular[0].toUpperCase() + E.singular.slice(1)} creado correctamente.` : 'Cambios guardados correctamente.');
    } catch (error) {
      Vista.mostrarErrores({}, Modelo.traducirError(error, 'guardar'));
    }
  },

  async eliminar(id) {
    const entidad = this.vistaActual;
    const E = ENTIDADES[entidad];
    const ok = await Vista.confirmar(`Eliminar ${E.singular}`, `¿Seguro que quieres eliminar el ${E.singular} n.º ${id}? Esta acción no se puede deshacer.`);
    if (!ok) return;
    try {
      await Modelo.eliminar(entidad, id);
      this.refrescar();
      Vista.aviso('Registro eliminado.');
    } catch (error) {
      Vista.aviso(Modelo.traducirError(error, 'eliminar'), 'error');
    }
  },

  /* ---------- Eventos ---------- */
  enlazarEventos() {
    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('modal') && e.target.id === 'modal') return Vista.cerrarFormulario();
      const el = e.target.closest('[data-accion]');
      if (!el) return;
      const id = el.dataset.id ? Number(el.dataset.id) : null;
      switch (el.dataset.accion) {
        case 'navegar': this.navegar(el.dataset.vista); break;
        case 'nuevo': this.abrirFormulario(); break;
        case 'editar': this.abrirFormulario(id); break;
        case 'eliminar': this.eliminar(id); break;
        case 'cerrar': Vista.cerrarFormulario(); break;
        case 'menu': Vista.alternarMenu(); break;
        case 'exportar': BaseDatos.exportarArchivo(); Vista.aviso('Base de datos exportada.'); break;
      }
    });

    document.addEventListener('submit', (e) => {
      if (e.target.id === 'form-entidad') { e.preventDefault(); this.guardar(); }
    });

    document.addEventListener('input', (e) => {
      if (e.target.id !== 'buscador') return;
      clearTimeout(this.temporizador);
      this.temporizador = setTimeout(() => {
        this.busqueda = e.target.value;
        Vista.actualizarFilas(this.vistaActual, Modelo.listar(this.vistaActual, this.busqueda), this.busqueda);
      }, 150);
    });

    document.addEventListener('change', (e) => {
      if (e.target.id === 'f-producto_id') this.actualizarNotaVenta(true);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !document.getElementById('modal').hidden) Vista.cerrarFormulario();
    });
  }
};
