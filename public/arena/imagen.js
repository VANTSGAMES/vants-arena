// Tope de vants-integraciones para una imagen, en caracteres de base64 (con margen para la cabecera).
const MAXIMO = 390_000;

// Recorte centrado de la imagen elegida, a `ancho` × `alto` píxeles y como texto (data:image/...): es lo único que sale
// del dispositivo. Si no se puede leer lanza un error con codigo 'imagen_invalida'.
export async function recortarA(archivo, ancho, alto) {
  let imagen;
  try {
    imagen = await createImageBitmap(archivo);
  } catch {
    throw Object.assign(new Error('imagen'), { codigo: 'imagen_invalida' });
  }
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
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
