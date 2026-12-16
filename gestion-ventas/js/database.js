/* ============================================================
   database.js - Acceso a SQLite (sql.js) y persistencia en IndexedDB
   ============================================================ */
const BaseDatos = (() => {
  const VERSION_SQLJS = '1.8.0';
  const CDN = `https://cdnjs.cloudflare.com/ajax/libs/sql.js/${VERSION_SQLJS}/`;
  const IDB_NOMBRE = 'gestion_ventas_idb';
  const IDB_ALMACEN = 'sqlite';
  const IDB_CLAVE = 'base_de_datos';

  const ESQUEMA = `
    CREATE TABLE IF NOT EXISTS clientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      correo_electronico TEXT UNIQUE,
      telefono TEXT
    );
    CREATE TABLE IF NOT EXISTS proveedores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      telefono TEXT
    );
    CREATE TABLE IF NOT EXISTS productos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      precio NUMERIC NOT NULL CHECK (precio >= 0),
      unidades_disponibles INTEGER NOT NULL CHECK (unidades_disponibles >= 0),
      proveedor_id INTEGER NOT NULL,
      FOREIGN KEY (proveedor_id) REFERENCES proveedores (id) ON DELETE RESTRICT
    );
    CREATE TABLE IF NOT EXISTS ventas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha_venta TEXT NOT NULL,
      cliente_id INTEGER NOT NULL,
      producto_id INTEGER NOT NULL,
      cantidad INTEGER NOT NULL CHECK (cantidad > 0),
      precio_unitario NUMERIC NOT NULL CHECK (precio_unitario >= 0),
      FOREIGN KEY (cliente_id) REFERENCES clientes (id) ON DELETE RESTRICT,
      FOREIGN KEY (producto_id) REFERENCES productos (id) ON DELETE RESTRICT
    );
  `;

  let SQL = null;
  let db = null;

  /* ---------- IndexedDB ---------- */
  function abrirIDB() {
    return new Promise((resolver, rechazar) => {
      const peticion = indexedDB.open(IDB_NOMBRE, 1);
      peticion.onupgradeneeded = () => peticion.result.createObjectStore(IDB_ALMACEN);
      peticion.onsuccess = () => resolver(peticion.result);
      peticion.onerror = () => rechazar(peticion.error);
    });
  }

  async function leerIDB() {
    const idb = await abrirIDB();
    return new Promise((resolver, rechazar) => {
      const peticion = idb.transaction(IDB_ALMACEN, 'readonly').objectStore(IDB_ALMACEN).get(IDB_CLAVE);
      peticion.onsuccess = () => { idb.close(); resolver(peticion.result || null); };
      peticion.onerror = () => { idb.close(); rechazar(peticion.error); };
    });
  }

  async function escribirIDB(bytes) {
    const idb = await abrirIDB();
    return new Promise((resolver, rechazar) => {
      const tx = idb.transaction(IDB_ALMACEN, 'readwrite');
      tx.objectStore(IDB_ALMACEN).put(bytes, IDB_CLAVE);
      tx.oncomplete = () => { idb.close(); resolver(); };
      tx.onerror = () => { idb.close(); rechazar(tx.error); };
    });
  }

  /* ---------- API pública ---------- */
  async function iniciar() {
    if (typeof initSqlJs !== 'function') {
      throw new Error('No se pudo cargar sql.js desde la CDN. Comprueba tu conexión a Internet.');
    }
    SQL = await initSqlJs({ locateFile: (archivo) => CDN + archivo });
    const guardada = await leerIDB();
    db = guardada ? new SQL.Database(new Uint8Array(guardada)) : new SQL.Database();
    db.run('PRAGMA foreign_keys = ON;');   // Se activa en cada conexión
    db.run(ESQUEMA);
    await persistir();
  }

  async function persistir() {
    await escribirIDB(db.export());
    // db.export() puede reiniciar los PRAGMA de la conexión: se reactiva por seguridad
    db.run('PRAGMA foreign_keys = ON;');
  }

  function consultar(sql, parametros = []) {
    const sentencia = db.prepare(sql);
    const filas = [];
    try {
      sentencia.bind(parametros);
      while (sentencia.step()) filas.push(sentencia.getAsObject());
    } finally {
      sentencia.free();
    }
    return filas;
  }

  function consultarUno(sql, parametros = []) {
    return consultar(sql, parametros)[0] || null;
  }

  function ejecutar(sql, parametros = []) {
    db.run(sql, parametros);
  }

  /* Ejecuta varias operaciones de forma atómica y persiste al terminar */
  async function transaccion(operaciones) {
    db.run('BEGIN TRANSACTION;');
    try {
      const resultado = operaciones();
      db.run('COMMIT;');
      await persistir();
      return resultado;
    } catch (error) {
      try { db.run('ROLLBACK;'); } catch (e) { /* sin transacción activa */ }
      throw error;
    }
  }

  function exportarArchivo() {
    const blob = new Blob([db.export()], { type: 'application/x-sqlite3' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'gestion_ventas.sqlite';
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    db.run('PRAGMA foreign_keys = ON;');
  }

  return { iniciar, consultar, consultarUno, ejecutar, transaccion, exportarArchivo };
})();
