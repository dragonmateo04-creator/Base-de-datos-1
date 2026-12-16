/* ============================================================
   app.js - Punto de entrada
   ============================================================ */
document.addEventListener('DOMContentLoaded', async () => {
  try {
    await Controlador.iniciar();
  } catch (error) {
    console.error(error);
    Vista.errorCritico(error.message || String(error));
  }
});
