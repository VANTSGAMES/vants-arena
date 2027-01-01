// El estadio de la portada, vivo: la misma imagen (venue.webp) pintada con WebGL. Las nubes corren, la ciudad parpadea, los focos
// barren el cielo y apuntan adonde mira el puntero, y lo de cerca se mueve más que lo de lejos.
// Es un añadido: debajo sigue la imagen, y sin WebGL de verdad, con «reducir movimiento», bajo consumo o ahorro de datos se queda ella.
const VERTICES = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
const COLOR = `precision highp float;
varying vec2 v;uniform sampler2D img;uniform vec4 marco;uniform vec2 raton;uniform float t,baja,entra;
float azar(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ruido(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(azar(i),azar(i+vec2(1,0)),f.x),mix(azar(i+vec2(0,1)),azar(i+vec2(1,1)),f.x),f.y);}
// La silueta del Ávila y, a la derecha, la cubierta del estadio: por encima está el cielo.
float silueta(float x){return .215-.07*exp(-pow((x-.585)/.055,2.))+.13*smoothstep(.70,.76,x)-.045*smoothstep(.83,.90,x)+.05*smoothstep(.93,.98,x);}
float elipse(vec2 u,vec2 c,vec2 r,float b){return 1.-smoothstep(1.-b,1.+b,length((u-c)/r));}
float cerca(vec2 u){return max(max(.12*smoothstep(.12,.3,u.y),.95*smoothstep(.35,1.05,u.y)),.62*elipse(u,vec2(.785,.56),vec2(.2,.27),.35));}
float haz(vec2 u,vec2 o,vec2 a,float ancho){vec2 d=(u-o)*vec2(3.,1.),n=normalize((a-o)*vec2(3.,1.));
  float l=dot(d,n),w=ancho*(.35+l*1.5);return l<0.?0.:exp(-pow(dot(d,vec2(-n.y,n.x))/w,2.))*exp(-l*1.25)*smoothstep(0.,.06,l);}
vec2 blanco(vec2 o,float fase){vec2 solo=o+vec2(sin(t*.23+fase)*.13,-.4);return mix(solo,vec2(raton.x,min(raton.y,o.y-.12)),.55);}
void main(){
  vec2 u=marco.xy+v*marco.zw,foco=vec2(.785,.5);
  u=foco+(u-foco)*(.975-.1*baja);
  vec2 m=raton-vec2(.75,.45);
  u+=m*vec2(.02,.028)*(cerca(u)-.35);
  float cielo=1.-smoothstep(-.03,.02,u.y-silueta(u.x));
  vec2 viento=vec2(.018,-.003)*cielo*(.4+ruido(u*vec2(9.,5.)));
  float a=fract(t*.05),b=fract(t*.05+.5);
  vec3 c=mix(texture2D(img,u+viento*(a-.5)).rgb,texture2D(img,u+viento*(b-.5)).rgb,abs(a*2.-1.));
  float luz=dot(c,vec3(.4,.4,.2));
  // Ciudad y autopista: las luces que ya están en la imagen laten y corren.
  float ciudad=smoothstep(.36,.42,u.y)*(1.-smoothstep(.56,.64,u.x));
  c*=1.+ciudad*smoothstep(.12,.4,luz)*(ruido(floor(u*vec2(420.,150.))+floor(t*1.4))-.35)*1.3;
  float via=smoothstep(.62,.7,u.y)*smoothstep(.16,.4,luz);
  c*=1.+via*.9*(ruido(vec2(u.x*46.-t*2.6,u.y*30.-t*.9))-.4);
  // La grada: destellos de cámara.
  vec2 g=floor(u*vec2(620.,210.));float turno=floor(t*5.);
  c+=vec3(1.,.93,.93)*step(.9972,azar(g+turno*.37))*elipse(u,vec2(.785,.455),vec2(.165,.055),.12)*(1.-fract(t*5.))*.9;
  // La V: un brillo que la recorre.
  float v1=smoothstep(.705,.712,u.x)*(1.-smoothstep(.826,.832,u.x))*smoothstep(.525,.535,u.y)*(1.-smoothstep(.775,.785,u.y));
  float paso=fract(t*.14)*2.6-.5;
  c+=c*v1*smoothstep(.2,.42,luz)*(.12+1.1*exp(-pow(((u.x-.705)*3.+(u.y-.53)-paso*.6)/.05,2.)));
  // Focos: por delante del cielo y del Ávila, nunca por delante del estadio.
  float aire=1.-smoothstep(.33,.4,u.y);
  float polvo=.55+.75*ruido(u*vec2(24.,11.)+vec2(-t*.35,t*.16));
  vec2 o1=vec2(.742,.375),o2=vec2(.818,.36);
  c+=aire*polvo*(haz(u,o1,blanco(o1,0.),.05)*vec3(.92,.86,.88)*.62+haz(u,o2,blanco(o2,2.4),.055)*vec3(1.,.06,.14)*.95);
  // Donde mira el puntero, algo más de luz.
  c*=1.+.75*exp(-dot((u-raton)*vec2(3.,1.),(u-raton)*vec2(3.,1.))*16.);
  // Pavesas.
  for(int i=0;i<3;i++){float k=float(i);vec2 q=u*vec2(3.,1.)*(5.+k*3.)+vec2(sin(t*.3+k)*.3,t*(.22+k*.09));vec2 id=floor(q),r=vec2(azar(id+k),azar(id+k+7.));
    float d=length((fract(q)-.2-.6*r)*vec2(1.,.55));c+=vec3(1.,.32,.16)*step(.86,azar(id+k*3.1))*smoothstep(.035,0.,d)*(.5+.5*sin(t*3.+r.x*40.));}
  gl_FragColor=vec4(c*1.08*mix(1.7,1.,entra),1.);
}`;

export const quieto = () =>
  document.documentElement.classList.contains('va-lite') || matchMedia('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData;

// Qué trozo de la imagen se ve: lo mismo que object-fit: cover con su object-position. [x, y, ancho, alto], de 0 a 1.
export function encuadre(caja, imagen, [px, py]) {
  const r = (caja.ancho / caja.alto) / (imagen.ancho / imagen.alto);
  const [w, h] = r < 1 ? [r, 1] : [1, 1 / r];
  return [px * (1 - w), py * (1 - h), w, h];
}

function programa(gl) {
  const p = gl.createProgram();
  for (const [tipo, texto] of [[gl.VERTEX_SHADER, VERTICES], [gl.FRAGMENT_SHADER, COLOR]]) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, texto);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
}

export async function estadio(heroe, signal) {
  const foto = heroe.querySelector('.va-in-cielo');
  if (quieto()) return;
  const lienzo = document.createElement('canvas');
  lienzo.className = 'va-in-vivo';
  lienzo.setAttribute('aria-hidden', 'true');
  const gl = lienzo.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  if (!gl) return;
  // Sin tarjeta gráfica lo pintaría el procesador: mejor la imagen.
  const datos = gl.getExtension('WEBGL_debug_renderer_info');
  if (/swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(datos ? datos.UNMASKED_RENDERER_WEBGL : gl.RENDERER))) return;
  await foto.decode().catch(() => {});
  const p = !signal.aborted && foto.naturalWidth && programa(gl);
  if (!p) return;

  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(p, 'p'));
  gl.vertexAttribPointer(gl.getAttribLocation(p, 'p'), 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, foto);
  for (const [k, valor] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) {
    gl.texParameteri(gl.TEXTURE_2D, k, valor);
  }
  const u = Object.fromEntries(['marco', 'raton', 't', 'baja', 'entra'].map((n) => [n, gl.getUniformLocation(p, n)]));

  let nitidez = Math.min(devicePixelRatio || 1, 1.5);
  let marco = [0, 0, 1, 1];
  let cuadro = 0;
  let inicio = 0;
  let antes = 0;
  let lentos = 0;
  let aLaVista = true;
  const mira = { x: 0.82, y: 0.12 };
  const luz = { ...mira };
  function medir() {
    const { width, height } = lienzo.getBoundingClientRect();
    if (!width || !height) return;
    lienzo.width = Math.round(width * nitidez);
    lienzo.height = Math.round(height * nitidez);
    gl.viewport(0, 0, lienzo.width, lienzo.height);
    const donde = getComputedStyle(foto).objectPosition.split(' ').map((n) => parseFloat(n) / 100);
    marco = encuadre({ ancho: width, alto: height }, { ancho: foto.naturalWidth, alto: foto.naturalHeight }, donde);
  }
  function pintar(ahora) {
    cuadro = requestAnimationFrame(pintar);
    // 40 fotogramas lentos: primero menos nitidez; si aun así no llega, vuelve la imagen.
    lentos = antes && ahora - antes > 34 ? lentos + 1 : Math.max(0, lentos - 1);
    antes = ahora;
    if (lentos > 40) {
      lentos = 0;
      if (nitidez <= 0.75) return parar();
      nitidez = 0.75;
      medir();
    }
    inicio ||= ahora;
    const t = (ahora - inicio) / 1000;
    luz.x += (mira.x - luz.x) * 0.045;
    luz.y += (mira.y - luz.y) * 0.045;
    gl.uniform4fv(u.marco, marco);
    gl.uniform2f(u.raton, luz.x, luz.y);
    gl.uniform1f(u.t, t);
    gl.uniform1f(u.baja, Math.min(1, Math.max(0, -heroe.getBoundingClientRect().top / heroe.offsetHeight)));
    gl.uniform1f(u.entra, 1 - Math.exp(-t * 2.4));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function seguir() {
    const debe = aLaVista && !document.hidden && !signal.aborted;
    if (debe && !cuadro) {
      antes = 0;
      cuadro = requestAnimationFrame(pintar);
    } else if (!debe && cuadro) {
      cancelAnimationFrame(cuadro);
      cuadro = 0;
    }
  }
  const ojo = new IntersectionObserver(([e]) => { aLaVista = e.isIntersecting; seguir(); });
  const regla = new ResizeObserver(medir);
  function parar() {
    cancelAnimationFrame(cuadro);
    cuadro = 0;
    aLaVista = false;
    ojo.disconnect();
    regla.disconnect();
    lienzo.remove();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  lienzo.addEventListener('webglcontextlost', parar, { once: true });
  signal.addEventListener('abort', parar, { once: true });
  document.addEventListener('visibilitychange', seguir, { signal });
  heroe.addEventListener('pointermove', (e) => {
    const r = lienzo.getBoundingClientRect();
    mira.x = marco[0] + ((e.clientX - r.left) / r.width) * marco[2];
    mira.y = marco[1] + ((e.clientY - r.top) / r.height) * marco[3];
  }, { signal, passive: true });
  heroe.addEventListener('pointerleave', () => Object.assign(mira, { x: 0.82, y: 0.12 }), { signal });

  foto.after(lienzo);
  medir();
  ojo.observe(heroe);
  regla.observe(lienzo);
}
