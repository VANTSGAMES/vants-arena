// Tope de vants-integraciones para una imagen, en caracteres de base64 (con margen para la cabecera).
const MAXIMO = 390_000;

async function abrirImagen(archivo) {
  try {
    return await createImageBitmap(archivo);
  } catch {
    throw Object.assign(new Error('imagen'), { codigo: 'imagen_invalida' });
  }
}
function lienzoDe(ancho, alto) {
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  return lienzo;
}

// La imagen entera, sin recortar, con el lado mayor de `lado` píxeles como mucho y en un texto de `maximo` caracteres. Al
// volver a dibujarla se quedan fuera los datos de la foto (dónde y con qué se hizo).
export async function reducir(archivo, lado, maximo) {
  const imagen = await abrirImagen(archivo);
  for (const tope of [lado, lado * 0.7, lado * 0.45]) {
    const escala = Math.min(1, tope / Math.max(imagen.width, imagen.height));
    const lienzo = lienzoDe(Math.max(1, Math.round(imagen.width * escala)), Math.max(1, Math.round(imagen.height * escala)));
    const ctx = lienzo.getContext('2d');
    for (const [tipo, calidad] of [['image/webp', 0.82], ['image/webp', 0.6], ['image/jpeg', 0.7]]) {
      if (tipo === 'image/jpeg') {
        ctx.fillStyle = '#fff'; // el JPEG no tiene transparencia
        ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      }
      ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
      const datos = lienzo.toDataURL(tipo, calidad);
      if (datos.startsWith('data:' + tipo) && datos.length <= maximo) {
        imagen.close();
        return datos;
      }
    }
  }
  throw Object.assign(new Error('imagen'), { codigo: 'imagen_grande' });
}

// Recorte centrado de la imagen elegida, a `ancho` × `alto` píxeles y como texto (data:image/...): es lo único que sale
// del dispositivo. Si no se puede leer lanza un error con codigo 'imagen_invalida'.
export async function recortarA(archivo, ancho, alto) {
  const imagen = await abrirImagen(archivo);
  const lienzo = lienzoDe(ancho, alto);
  const escala = Math.min(imagen.width / ancho, imagen.height / alto);
  const [w, h] = [ancho * escala, alto * escala];
  lienzo.getContext('2d').drawImage(imagen, (imagen.width - w) / 2, (imagen.height - h) / 2, w, h, 0, 0, ancho, alto);
  imagen.close();
  // Una foto grande puede no caber a la primera: se baja la calidad hasta que quepa.
  for (const calidad of [0.88, 0.7, 0.5]) {
    const webp = lienzo.toDataURL('image/webp', calidad);
    if (!webp.startsWith('data:image/webp')) break;
    if (webp.length <= MAXIMO) return webp;
  }
  // Safari no escribe WebP. El PNG conserva la transparencia de un logo, pero una foto pesaría demasiado.
  const png = lienzo.toDataURL('image/png');
  if (png.length <= MAXIMO) return png;
  const jpg = lienzo.toDataURL('image/jpeg', 0.88);
  return jpg.length <= MAXIMO ? jpg : lienzo.toDataURL('image/jpeg', 0.6);
}
export const recortar = (archivo, lado) => recortarA(archivo, lado, lado);
