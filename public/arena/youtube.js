// Vuelta de conectar YouTube: /youtube?estado=conectado|cancelado|error&motivo=… Si se empezó en Conexiones
// (conexiones.js deja la marca en esta pestaña) se vuelve allí con el resultado; si no, se empezó en VANTS PC.
const consulta = new URLSearchParams(location.search);
if (sessionStorage.getItem('vants:youtube')) {
  sessionStorage.removeItem('vants:youtube');
  const motivo = { estado: 'state_invalido', permiso: 'youtube_permiso' }[consulta.get('motivo')] ?? 'youtube';
  const resultado = { conectado: 'linked=youtube', cancelado: 'linkerr=cancelado' }[consulta.get('estado')] ?? 'linkerr=' + motivo;
  location.replace('/#configuracion/conexiones?' + resultado);
} else contar();

function contar() {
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
}
