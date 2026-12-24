// Vuelta de conectar YouTube desde VANTS PC: /youtube?estado=conectado|cancelado|error&motivo=…
const consulta = new URLSearchParams(location.search);
const MOTIVOS = {
  sin_canal: 'Esa cuenta de Google no tiene canal de YouTube. Crea uno o elige otra cuenta en VANTS PC.',
  permiso: 'Falta el permiso para subir vídeos. Vuelve a intentarlo en VANTS PC y marca esa casilla.',
};
const [titulo, texto] = {
  conectado: ['YouTube conectado', 'Ya puedes cerrar esta pestaña y volver a VANTS PC.'],
  cancelado: ['No se ha conectado YouTube', 'Has cancelado la conexión. Puedes intentarlo otra vez desde VANTS PC.'],
}[consulta.get('estado')] ?? ['No se ha conectado YouTube', MOTIVOS[consulta.get('motivo')] ?? 'Vuelve a intentarlo desde VANTS PC. Si sigue fallando, escríbenos a Soporte.'];
document.getElementById('yt-titulo').textContent = titulo;
document.getElementById('yt-texto').textContent = texto;
