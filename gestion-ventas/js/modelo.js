/* ============================================================
   modelo.js - Definición de entidades, validación y operaciones CRUD
   ============================================================ */
const ENTIDADES = {
  clientes: {
    singular: 'cliente', plural: 'Clientes', articulo: 'Nuevo', icono: '👥',
    descripcion: 'Personas que realizan compras.',
    campos: [
      { n: 'nombre', l: 'Nombre', t: 'text', req: true, max: 120 },
      { n: 'correo_electronico', l: 'Correo electrónico', t: 'email', max: 160 },
      { n: 'telefono', l: 'Teléfono', t: 'tel', max: 30 }
    ],
    columnas: [
      { k: 'id', l: 'ID' }, { k: 'nombre', l: 'Nombre' },
      { k: 'correo_electronico', l: 'Correo electrónico' }, { k: 'telefono', l: 'Teléfono' }
    ],
    select: 'SELECT c.* FROM clientes c',
    buscar: ['CAST(c.id AS TEXT)', 'c.nombre', 'c.correo_electronico', 'c.telefono'],
    orden: 'c.id DESC', alias: 'c'
  },
  proveedores: {
    singular: 'proveedor', plural: 'Proveedores', articulo: 'Nuevo', icono: '🚚',
    descripcion: 'Empresas que suministran los productos.',
    campos: [
      { n: 'nombre', l: 'Nombre', t: 'text', req: true, max: 120 },
      { n: 'telefono', l: 'Teléfono', t: 'tel', max: 30 }
    ],
    columnas: [{ k: 'id', l: 'ID' }, { k: 'nombre', l: 'Nombre' }, { k: 'telefono', l: 'Teléfono' }],
    select: 'SELECT p.* FROM proveedores p',
    buscar: ['CAST(p.id AS TEXT)', 'p.nombre', 'p.telefono'],
    orden: 'p.id DESC', alias: 'p'
  },
  productos: {
    singular: 'producto', plural: 'Productos', articulo: 'Nuevo', icono: '📦',
    descripcion: 'Artículos a la venta y su stock.',
    campos: [
      { n: 'nombre', l: 'Nombre', t: 'text', req: true, max: 160 },
      { n: 'precio', l: 'Precio (€)', t: 'number', req: true, min: 0, step: '0.01' },
      { n: 'unidades_disponibles', l: 'Unidades disponibles', t: 'number', req: true, min: 0, entero: true, step: '1' },
      { n: 'proveedor_id', l: 'Proveedor', t: 'select', req: true, fuente: 'proveedores' }
    ],
    columnas: [
      { k: 'id', l: 'ID' }, { k: 'nombre', l: 'Nombre' }, { k: 'precio', l: 'Precio', f: 'moneda' },
      { k: 'unidades_disponibles', l: 'Unidades', f: 'stock' }, { k: 'proveedor', l: 'Proveedor' }
    ],
    select: 'SELECT p.*, pr.nombre AS proveedor FROM productos p JOIN proveedores pr ON pr.id = p.proveedor_id',
    buscar: ['CAST(p.id AS TEXT)', 'p.nombre', 'pr.nombre', 'CAST(p.precio AS TEXT)'],
    orden: 'p.id DESC', alias: 'p'
  },
  ventas: {
    singular: 'venta', plural: 'Ventas', articulo: 'Nueva', icono: '🛒',
    descripcion: 'Registro de ventas realizadas.',
    campos: [
      { n: 'fecha_venta', l: 'Fecha y hora de la venta', t: 'datetime', req: true },
      { n: 'cliente_id', l: 'Cliente', t: 'select', req: true, fuente: 'clientes' },
      { n: 'producto_id', l: 'Producto', t: 'select', req: true, fuente: 'productos' },
      { n: 'cantidad', l: 'Cantidad', t: 'number', req: true, min: 1, entero: true, step: '1' },
      { n: 'precio_unitario', l: 'Precio unitario (€)', t: 'number', req: true, min: 0, step: '0.01' }
    ],
    columnas: [
      { k: 'id', l: 'ID' }, { k: 'fecha_venta', l: 'Fecha', f: 'fecha' }, { k: 'cliente', l: 'Cliente' },
      { k: 'producto', l: 'Producto' }, { k: 'cantidad', l: 'Cantidad' },
      { k: 'precio_unitario', l: 'Precio unitario', f: 'moneda' }, { k: 'total', l: 'Total', f: 'moneda' }
    ],
    select: `SELECT v.*, c.nombre AS cliente, p.nombre AS producto, v.cantidad * v.precio_unitario AS total
             FROM ventas v JOIN clientes c ON c.id = v.cliente_id JOIN productos p ON p.id = v.producto_id`,
    buscar: ['CAST(v.id AS TEXT)', 'c.nombre', 'p.nombre', 'v.fecha_venta'],
    orden: 'v.fecha_venta DESC, v.id DESC', alias: 'v'
  }
};

const Modelo = {
  /* ---------- Utilidades de fecha ---------- */
  ahoraParaInput() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  },
  fechaDesdeInput(valor) { return valor.replace('T', ' ') + ':00'; },
  fechaHaciaInput(valor) { return String(valor).replace(' ', 'T').slice(0, 16); },

  /* ---------- Opciones para campos <select> ---------- */
  opciones(fuente) {
    if (fuente === 'proveedores') return BaseDatos.consultar('SELECT id, nombre AS texto FROM proveedores ORDER BY nombre');
    if (fuente === 'clientes') return BaseDatos.consultar('SELECT id, nombre AS texto FROM clientes ORDER BY nombre');
    if (fuente === 'productos') {
      return BaseDatos.consultar(
        `SELECT id, nombre || ' (' || unidades_disponibles || ' uds.)' AS texto, precio, unidades_disponibles AS stock
         FROM productos ORDER BY nombre`);
    }
    return [];
  },

  /* ---------- Validación ---------- */
  validar(entidad, datos) {
    const errores = {};
    for (const c of ENTIDADES[entidad].campos) {
      const bruto = datos[c.n];
      const valor = bruto === undefined || bruto === null ? '' : String(bruto).trim();
      if (valor === '') {
        if (c.req) errores[c.n] = c.t === 'select' ? 'Selecciona una opción.' : 'Este campo es obligatorio.';
        continue;
      }
      if (c.max && valor.length > c.max) errores[c.n] = `Máximo ${c.max} caracteres.`;
      if (c.t === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(valor)) errores[c.n] = 'Introduce un correo electrónico válido.';
      if (c.t === 'tel' && !/^[0-9+()\-\s.]{6,30}$/.test(valor)) errores[c.n] = 'Introduce un teléfono válido (solo números, espacios, +, -, paréntesis).';
      if (c.t === 'number') {
        const n = Number(valor);
        if (!Number.isFinite(n)) errores[c.n] = 'Introduce un número válido.';
        else if (c.min !== undefined && n < c.min) errores[c.n] = `El valor mínimo es ${c.min}.`;
        else if (c.entero && !Number.isInteger(n)) errores[c.n] = 'Debe ser un número entero.';
        else if (!c.entero && Math.round(n * 100) !== n * 100 && Math.abs(Math.round(n * 100) - n * 100) > 1e-6) errores[c.n] = 'Máximo 2 decimales.';
        else if (!c.entero && n >= 100000000) errores[c.n] = 'El valor es demasiado grande.';
      }
      if (c.t === 'datetime' && isNaN(Date.parse(valor))) errores[c.n] = 'Introduce una fecha válida.';
    }
    return errores;
  },

  /* Convierte los datos del formulario a los tipos de la base de datos */
  normalizar(entidad, datos) {
    const salida = {};
    for (const c of ENTIDADES[entidad].campos) {
      const valor = String(datos[c.n] ?? '').trim();
      if (valor === '') salida[c.n] = null;
      else if (c.t === 'number') salida[c.n] = c.entero ? parseInt(valor, 10) : Math.round(Number(valor) * 100) / 100;
      else if (c.t === 'select') salida[c.n] = parseInt(valor, 10);
      else if (c.t === 'datetime') salida[c.n] = this.fechaDesdeInput(valor);
      else salida[c.n] = valor;
    }
    return salida;
  },

  /* ---------- Traducción de errores de SQLite ---------- */
  traducirError(error, contexto) {
    const m = String(error && error.message ? error.message : error);
    if (error && error.esNegocio) return m;
    if (m.includes('UNIQUE constraint failed')) return 'Ya existe un registro con ese correo electrónico.';
    if (m.includes('FOREIGN KEY constraint failed')) {
      return contexto === 'eliminar'
        ? 'No se puede eliminar: hay otros registros que dependen de este (por ejemplo, productos o ventas asociados).'
        : 'La referencia seleccionada ya no existe. Actualiza la lista e inténtalo de nuevo.';
    }
    if (m.includes('CHECK constraint failed')) return 'Algún valor no cumple las restricciones (precio, unidades o cantidad no válidos).';
    if (m.includes('NOT NULL constraint failed')) return 'Falta un campo obligatorio.';
    return 'Error de base de datos: ' + m;
  },

  /* ---------- Consultas ---------- */
  listar(entidad, busqueda = '') {
    const E = ENTIDADES[entidad];
    const texto = busqueda.trim();
    let sql = E.select;
    const parametros = [];
    if (texto) {
      sql += ' WHERE ' + E.buscar.map((e) => `${e} LIKE ?`).join(' OR ');
      E.buscar.forEach(() => parametros.push(`%${texto}%`));
    }
    sql += ' ORDER BY ' + E.orden;
    return BaseDatos.consultar(sql, parametros);
  },

  obtener(entidad, id) {
    const tabla = entidad;
    return BaseDatos.consultarUno(`SELECT * FROM ${tabla} WHERE id = ?`, [id]);
  },

  /* ---------- CRUD ---------- */
  async crear(entidad, datos) {
    const d = this.normalizar(entidad, datos);
    if (entidad === 'ventas') return this._guardarVenta(null, d);
    const nombres = ENTIDADES[entidad].campos.map((c) => c.n);
    await BaseDatos.transaccion(() => {
      BaseDatos.ejecutar(
        `INSERT INTO ${entidad} (${nombres.join(', ')}) VALUES (${nombres.map(() => '?').join(', ')})`,
        nombres.map((n) => d[n]));
    });
  },

  async actualizar(entidad, id, datos) {
    const d = this.normalizar(entidad, datos);
    if (entidad === 'ventas') return this._guardarVenta(id, d);
    const nombres = ENTIDADES[entidad].campos.map((c) => c.n);
    await BaseDatos.transaccion(() => {
      BaseDatos.ejecutar(
        `UPDATE ${entidad} SET ${nombres.map((n) => n + ' = ?').join(', ')} WHERE id = ?`,
        [...nombres.map((n) => d[n]), id]);
    });
  },

  async eliminar(entidad, id) {
    await BaseDatos.transaccion(() => {
      if (entidad === 'ventas') {
        const v = BaseDatos.consultarUno('SELECT producto_id, cantidad FROM ventas WHERE id = ?', [id]);
        if (v) BaseDatos.ejecutar('UPDATE productos SET unidades_disponibles = unidades_disponibles + ? WHERE id = ?', [v.cantidad, v.producto_id]);
      }
      BaseDatos.ejecutar(`DELETE FROM ${entidad} WHERE id = ?`, [id]);
    });
  },

  /* Las ventas descuentan stock; al editar o borrar, el stock se devuelve */
  async _guardarVenta(id, d) {
    await BaseDatos.transaccion(() => {
      if (id !== null) {
        const antigua = BaseDatos.consultarUno('SELECT producto_id, cantidad FROM ventas WHERE id = ?', [id]);
        if (antigua) BaseDatos.ejecutar('UPDATE productos SET unidades_disponibles = unidades_disponibles + ? WHERE id = ?', [antigua.cantidad, antigua.producto_id]);
      }
      const prod = BaseDatos.consultarUno('SELECT nombre, unidades_disponibles FROM productos WHERE id = ?', [d.producto_id]);
      if (!prod) throw Object.assign(new Error('El producto seleccionado no existe.'), { esNegocio: true });
      if (d.cantidad > prod.unidades_disponibles) {
        throw Object.assign(new Error(`Stock insuficiente: solo quedan ${prod.unidades_disponibles} unidades de «${prod.nombre}».`), { esNegocio: true });
      }
      if (id === null) {
        BaseDatos.ejecutar(
          'INSERT INTO ventas (fecha_venta, cliente_id, producto_id, cantidad, precio_unitario) VALUES (?, ?, ?, ?, ?)',
          [d.fecha_venta, d.cliente_id, d.producto_id, d.cantidad, d.precio_unitario]);
      } else {
        BaseDatos.ejecutar(
          'UPDATE ventas SET fecha_venta = ?, cliente_id = ?, producto_id = ?, cantidad = ?, precio_unitario = ? WHERE id = ?',
          [d.fecha_venta, d.cliente_id, d.producto_id, d.cantidad, d.precio_unitario, id]);
      }
      BaseDatos.ejecutar('UPDATE productos SET unidades_disponibles = unidades_disponibles - ? WHERE id = ?', [d.cantidad, d.producto_id]);
    });
  },

  /* ---------- Estadísticas del panel ---------- */
  estadisticas() {
    const cuenta = (t) => BaseDatos.consultarUno(`SELECT COUNT(*) AS n FROM ${t}`).n;
    const ingresos = BaseDatos.consultarUno('SELECT COALESCE(SUM(cantidad * precio_unitario), 0) AS t FROM ventas').t;
    const inventario = BaseDatos.consultarUno('SELECT COALESCE(SUM(precio * unidades_disponibles), 0) AS t FROM productos').t;
    return {
      clientes: cuenta('clientes'),
      proveedores: cuenta('proveedores'),
      productos: cuenta('productos'),
      ventas: cuenta('ventas'),
      ingresos,
      inventario,
      stockBajo: BaseDatos.consultar('SELECT id, nombre, unidades_disponibles FROM productos WHERE unidades_disponibles <= 5 ORDER BY unidades_disponibles, nombre LIMIT 6'),
      ultimasVentas: BaseDatos.consultar(
        `SELECT v.id, v.fecha_venta, c.nombre AS cliente, p.nombre AS producto, v.cantidad * v.precio_unitario AS total
         FROM ventas v JOIN clientes c ON c.id = v.cliente_id JOIN productos p ON p.id = v.producto_id
         ORDER BY v.fecha_venta DESC, v.id DESC LIMIT 5`),
      topProductos: BaseDatos.consultar(
        `SELECT p.nombre, SUM(v.cantidad) AS unidades FROM ventas v JOIN productos p ON p.id = v.producto_id
         GROUP BY p.id ORDER BY unidades DESC LIMIT 5`)
    };
  }
};
