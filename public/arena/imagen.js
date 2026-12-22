// Tope de vants-integraciones para una imagen, en caracteres de base64 (con margen para la cabecera).
const MAXIMO = 390_000;

// Recorte cuadrado y centrado de la imagen elegida, a `lado` píxeles y como texto (data:image/...): es lo único
// que sale del dispositivo. Si no se puede leer lanza un error con codigo 'imagen_invalida'.
export async function recortar(archivo, lado) {
  let imagen;
  try {
    imagen = await createImageBitmap(archivo);
  } catch {
    throw Object.assign(new Error('imagen'), { codigo: 'imagen_invalida' });
  }
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = lado;
  const corte = Math.min(imagen.width, imagen.height);
  lienzo.getContext('2d').drawImage(imagen, (imagen.width - corte) / 2, (imagen.height - corte) / 2, corte, corte, 0, 0, lado, lado);
  imagen.close();
  const webp = lienzo.toDataURL('image/webp', 0.88);
  if (webp.startsWith('data:image/webp')) return webp;
  // Safari no escribe WebP. El PNG conserva la transparencia de un logo, pero una foto pesaría demasiado.
  const png = lienzo.toDataURL('image/png');
  return png.length <= MAXIMO ? png : lienzo.toDataURL('image/jpeg', 0.88);
}
