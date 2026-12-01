// ============================================================
//  MiniGolf - Nivel 1 (Espacio)
//  Coordenadas en píxeles del canvas (1152 x 720).
//
//  ÍNDICE
//   1. Canvas e imágenes
//   2. Configuración (números que puedes ajustar)
//   3. Elementos del nivel
//   4. Estado del juego
//   5. Entrada (ratón / táctil)
//   6. Lógica: movimiento, fuerzas y colisiones
//   7. Dibujo
//   8. Bucle principal
// ============================================================


// ============================================================
// 1. CANVAS E IMÁGENES
// ============================================================
const canvas = document.getElementById('juego');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

// Ruta imagenes

const IMG_AGUJERO_NEGRO = cargarImagen('../../Assets/Agujero_negro.png');
const IMG_ALIEN         = cargarImagen('../../Assets/Alien.png');

function cargarImagen(src) {
  const img = new Image();
  img.listo = false;
  img.onload = () => { img.listo = true; };
  img.src = src;
  return img;
}


// ============================================================
// 2. CONFIGURACIÓN
// ============================================================

// --- Bola y golpe ---
const BOLA_R       = 8;     // Radio Bola
const INICIO       = { x: 75, y: 560 }; // Posicion inicio
const FUERZA_MAX   = 16;    // velocidad máxima de un golpe
const ARRASTRE_MAX = 160;   // px de arrastre para dar la fuerza máxima

// --- Física general ---
const ROZAMIENTO   = 0.993; // cuanto más cerca de 1, menos frena
const REBOTE       = 0.8;   // 1 = rebote perfecto, 0 = sin rebote
const SUBPASOS     = 4;     // más subpasos = colisiones más precisas

// --- Zonas de flechas ---
const ACEL_ARRIBA  = 0.05;  // empuje suave hacia arriba
const ACEL_ABAJO   = 0.30;  // gravedad fuerte hacia abajo

// --- Hoyo ---
const VEL_MAX_HOYO = 8;     // si la bola va más rápido, no entra


// ============================================================
// 3. ELEMENTOS DEL NIVEL
// ============================================================

// --- Zonas que empujan la bola (rectángulos redondeados) ---
const ZONA_ARRIBA = { x: 292, y: 4,   w: 870, h: 90, ay: -ACEL_ARRIBA, color: '#59e0ff', dir: -1 };
const ZONA_ABAJO  = { x: 348, y: 356, w: 322, h: 215, ay:  ACEL_ABAJO,  color: '#ff9a4d', dir:  1 };
const ZONAS = [ZONA_ARRIBA, ZONA_ABAJO];

// --- Agujero negro (arriba a la izquierda) ---
const AGUJERO_NEGRO = {
  x: 145, y: 148,     // Posicion
  rMuerte: 28,        // si la bola entra aquí, vuelve a la salida
  rAtraccion: 120,    // Zona de gravedad
  fuerza: 0.04,       // Fuerza De Gravedad
  rDibujo: 70,        // tamaño con el que se dibuja
};

// --- Alien: se mueve de lado a lado ---
const ALIEN = {
  x: 900, y: 470, w: 60, h: 120, // posicion inicial
  centroX: 900,       // punto medio del recorrido
  amplitud: 190,      // cuánto se aleja a cada lado
  vel: 0.012,         // rapidez
};
const rectAlien = () => ({ x: ALIEN.x - ALIEN.w / 2, y: ALIEN.y, w: ALIEN.w, h: ALIEN.h });

// --- Asteroide del hoyo: sube y baja ---
const ASTEROIDE_HOYO = { x: 1038, y: 270, rx: 72, ry: 30, baseY: 270, amplitud: 50, vel: 0.02 };

// --- Hoyo: va pegado al asteroide anterior ---
const HOYO = { x: 1052, y: 236, r: 15 };
const HOYO_DESFASE_Y = -34; // distancia (en y) entre el centro del asteroide y el hoyo

// --- Planetas del suelo y asteroides ---
const PLANETAS = [
  { x: 230, y: 640, rx: 230, ry: 82 }, // x,y = Posicion, rx,ry = Radio x y, son elipses
  { x: 520, y: 635, rx: 150, ry: 70 },
  { x: 880, y: 612, rx: 275, ry: 58 },
];
const ASTEROIDES = [
  { x: 380,  y: 210, rx: 65, ry: 35 },
  { x: 548,  y: 238, rx: 80, ry: 45 },
  { x: 795,  y: 180, rx: 90, ry: 55 },
  { x: 440,  y: 343, rx: 58, ry: 33 },
  { x: 770,  y: 342, rx: 78, ry: 52 },
  { x: 1045, y: 382, rx: 55, ry: 35 },
  ASTEROIDE_HOYO,
];
const ELIPSES_SOLIDAS = [...PLANETAS, ...ASTEROIDES];

// --- Nave (rectángulos sólidos) ---
const NAVE = [
  { x: 110, y: 458, w: 210, h: 107 },
  { x: 137, y: 400, w: 74,  h: 56 },
];

// --- Estrellas de fondo (posiciones fijas) ---
const ESTRELLAS = Array.from({ length: 140 }, (_, i) => ({
  x: (i * 197) % W,
  y: (i * 313 + (i % 7) * 41) % H,
  r: 0.5 + (i % 3) * 0.5,
}));


// ============================================================
// 4. ESTADO DEL JUEGO
// ============================================================
const bola = { x: INICIO.x, y: INICIO.y, vx: 0, vy: 0 };
let golpes = 0;
let terminado = false;
let arrastre = null;     // posición del puntero mientras se arrastra, o null
let tiempo = 0;          // frames transcurridos (mueve alien y asteroide)
let mensaje = '';        // texto temporal en pantalla
let mensajeFrames = 0;

const elGolpes = document.getElementById('golpes');
const elVictoria = document.getElementById('victoria');
const elVictoriaTexto = document.getElementById('victoria-texto');

const bolaParada = () => Math.hypot(bola.vx, bola.vy) < 0.05;
const velocidadBola = () => Math.hypot(bola.vx, bola.vy);

function colocarBolaEnInicio() {
  Object.assign(bola, { x: INICIO.x, y: INICIO.y, vx: 0, vy: 0 });
}

function mostrarMensaje(texto) {
  mensaje = texto;
  mensajeFrames = 180;  // Tiempo en pantalla del mensaje
}

function reiniciar() {
  colocarBolaEnInicio();
  golpes = 0;
  terminado = false;
  arrastre = null;
  tiempo = 0;
  mensajeFrames = 0;
  elVictoria.hidden = true;
  elGolpes.textContent = 'Golpes: 0';
}

function ganar() {
  Object.assign(bola, { x: HOYO.x, y: HOYO.y, vx: 0, vy: 0 });
  terminado = true;
  elVictoriaTexto.textContent = `¡Hoyo completado en ${golpes} golpe${golpes === 1 ? '' : 's'}!`;
  elVictoria.hidden = false;
}

document.getElementById('reiniciar').addEventListener('click', reiniciar); // Boton reiniciar
document.getElementById('jugar-otra-vez').addEventListener('click', reiniciar); // Boton Jugar Otra vez


// ============================================================
// 5. ENTRADA (RATÓN / TÁCTIL)
// ============================================================

// Convierte la posición del puntero a coordenadas del canvas
// (el canvas puede estar escalado por CSS).
function posicionPuntero(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

function golpear() {
  const dx = bola.x - arrastre.x;
  const dy = bola.y - arrastre.y;
  const dist = Math.min(Math.hypot(dx, dy), ARRASTRE_MAX);
  if (dist <= 6) return; // arrastre demasiado corto: no cuenta

  const fuerza = (dist / ARRASTRE_MAX) * FUERZA_MAX;
  const ang = Math.atan2(dy, dx);
  bola.vx = Math.cos(ang) * fuerza;
  bola.vy = Math.sin(ang) * fuerza;
  golpes++;
  elGolpes.textContent = `Golpes: ${golpes}`;
}

canvas.addEventListener('pointerdown', (e) => {
  if (terminado || !bolaParada()) return;
  const p = posicionPuntero(e);
  if (Math.hypot(p.x - bola.x, p.y - bola.y) <= 40) {
    arrastre = p;
    canvas.setPointerCapture(e.pointerId);
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (arrastre) arrastre = posicionPuntero(e);
});

canvas.addEventListener('pointerup', () => {
  if (!arrastre) return;
  golpear();
  arrastre = null;
});


// ============================================================
// 6. LÓGICA: MOVIMIENTO, FUERZAS Y COLISIONES
// ============================================================

// ---------- 6.1 Objetos que se mueven solos ----------
function moverObjetosDelNivel() {
  ALIEN.x = ALIEN.centroX + Math.sin(tiempo * ALIEN.vel) * ALIEN.amplitud;
  ASTEROIDE_HOYO.y = ASTEROIDE_HOYO.baseY + Math.sin(tiempo * ASTEROIDE_HOYO.vel) * ASTEROIDE_HOYO.amplitud;
  HOYO.y = ASTEROIDE_HOYO.y + HOYO_DESFASE_Y;
}

// ---------- 6.2 Fuerzas ----------
function estaDentro(b, z) {
  return b.x > z.x && b.x < z.x + z.w && b.y > z.y && b.y < z.y + z.h;
}

function aplicarZonasDeEmpuje() {
  ZONAS.forEach((z) => {
    if (estaDentro(bola, z)) bola.vy += z.ay / SUBPASOS;
  });
}

// Atrae la bola hacia el agujero negro. Devuelve true si la ha tragado.
function aplicarAgujeroNegro() {
  const an = AGUJERO_NEGRO;
  const dx = an.x - bola.x;
  const dy = an.y - bola.y;
  const dist = Math.hypot(dx, dy);

  if (dist < an.rMuerte) {
    colocarBolaEnInicio();
    mostrarMensaje('¡El agujero negro te ha tragado!');
    return true;
  }
  if (dist < an.rAtraccion) {
    const a = (an.fuerza * (1 - dist / an.rAtraccion)) / SUBPASOS;
    bola.vx += (dx / dist) * a;
    bola.vy += (dy / dist) * a;
  }
  return false;
}

function aplicarRozamiento() {
  bola.vx *= ROZAMIENTO;
  bola.vy *= ROZAMIENTO;

  // Para del todo la bola, salvo que una zona de empuje siga moviéndola
  const enZona = ZONAS.some((z) => estaDentro(bola, z));
  if (velocidadBola() < 0.05 && !enZona) {
    bola.vx = 0;
    bola.vy = 0;
  }
}

// ---------- 6.3 Colisiones ----------
function rebotarEnBordes() {
  if (bola.x < BOLA_R)     { bola.x = BOLA_R;     bola.vx =  Math.abs(bola.vx) * REBOTE; }
  if (bola.x > W - BOLA_R) { bola.x = W - BOLA_R; bola.vx = -Math.abs(bola.vx) * REBOTE; }
  if (bola.y < BOLA_R)     { bola.y = BOLA_R;     bola.vy =  Math.abs(bola.vy) * REBOTE; }
  if (bola.y > H - BOLA_R) { bola.y = H - BOLA_R; bola.vy = -Math.abs(bola.vy) * REBOTE; }
}

// Quita la parte de la velocidad que va contra la superficie (nx, ny = normal)
function rebotarContraNormal(nx, ny) {
  const vn = bola.vx * nx + bola.vy * ny;
  if (vn < 0) {
    bola.vx -= (1 + REBOTE) * vn * nx;
    bola.vy -= (1 + REBOTE) * vn * ny;
  }
}

function colisionConElipse(e) {
  const rx = e.rx + BOLA_R;
  const ry = e.ry + BOLA_R;
  const dx = bola.x - e.x;
  const dy = bola.y - e.y;
  const f = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
  if (f >= 1 || f === 0) return; // fuera de la elipse (o justo en el centro)

  // Normal de la elipse en el punto de contacto
  let nx = dx / (rx * rx);
  let ny = dy / (ry * ry);
  const len = Math.hypot(nx, ny) || 1;
  nx /= len;
  ny /= len;

  // Saca la bola hasta el borde y rebota
  const s = 1 / Math.sqrt(f);
  bola.x = e.x + dx * s;
  bola.y = e.y + dy * s;
  rebotarContraNormal(nx, ny);
}

function colisionConRect(r) {
  const cx = Math.max(r.x, Math.min(bola.x, r.x + r.w)); // punto del rectángulo más cercano
  const cy = Math.max(r.y, Math.min(bola.y, r.y + r.h));
  const dx = bola.x - cx;
  const dy = bola.y - cy;
  const dist = Math.hypot(dx, dy);
  if (dist >= BOLA_R || dist === 0) return;

  const nx = dx / dist;
  const ny = dy / dist;
  bola.x = cx + nx * BOLA_R;
  bola.y = cy + ny * BOLA_R;
  rebotarContraNormal(nx, ny);
}

function resolverColisiones() {
  rebotarEnBordes();
  ELIPSES_SOLIDAS.forEach(colisionConElipse);
  NAVE.forEach(colisionConRect);
  colisionConRect(rectAlien()); // quita esta línea si quieres el alien solo de decoración
}

// ---------- 6.4 Hoyo ----------
function comprobarHoyo() {
  const dist = Math.hypot(bola.x - HOYO.x, bola.y - HOYO.y);
  if (dist < HOYO.r && velocidadBola() < VEL_MAX_HOYO) ganar();
}

// ---------- 6.5 Un frame de juego ----------
function paso() {
  tiempo++;
  moverObjetosDelNivel();

  for (let i = 0; i < SUBPASOS; i++) {
    aplicarZonasDeEmpuje();
    if (aplicarAgujeroNegro()) return;

    bola.x += bola.vx / SUBPASOS;
    bola.y += bola.vy / SUBPASOS;

    resolverColisiones();
  }

  aplicarRozamiento();
  comprobarHoyo();
}


// ============================================================
// 7. DIBUJO
// ============================================================

// ---------- 7.1 Utilidades ----------
function rectRedondeado(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function dibujarElipse(e, colorArriba, colorAbajo) {
  const g = ctx.createLinearGradient(0, e.y - e.ry, 0, e.y + e.ry);
  g.addColorStop(0, colorArriba);
  g.addColorStop(1, colorAbajo);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

// dir = -1 flecha hacia arriba, 1 hacia abajo
function dibujarFlecha(cx, cy, tam, dir) {
  const grosor = tam * 0.45;
  ctx.beginPath();
  ctx.moveTo(cx, cy + dir * tam);
  ctx.lineTo(cx - tam * 0.7, cy);
  ctx.lineTo(cx - grosor / 2, cy);
  ctx.lineTo(cx - grosor / 2, cy - dir * tam);
  ctx.lineTo(cx + grosor / 2, cy - dir * tam);
  ctx.lineTo(cx + grosor / 2, cy);
  ctx.lineTo(cx + tam * 0.7, cy);
  ctx.closePath();
  ctx.fill();
}

function dibujarPlaceholder(x, y, w, h, texto, color) {
  ctx.fillStyle = color + '55';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);
  ctx.fillStyle = '#fff';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(texto, x + w / 2, y + h / 2 + 4);
}

// ---------- 7.2 Elementos ----------
function dibujarFondo() {
  const fondo = ctx.createLinearGradient(0, 0, 0, H);
  fondo.addColorStop(0, '#05060f');
  fondo.addColorStop(1, '#1a1440');
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#ffffff';
  ESTRELLAS.forEach((s) => {
    ctx.globalAlpha = 0.4 + s.r * 0.4;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function dibujarZonas() {
  ZONAS.forEach((z) => {
    ctx.fillStyle = z.color + '22';
    rectRedondeado(z.x, z.y, z.w, z.h, 40);
    ctx.fill();
    ctx.strokeStyle = z.color + '99';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = z.color + '66';
    for (let x = z.x + 55; x < z.x + z.w - 30; x += 90) {
      for (let y = z.y + 55; y < z.y + z.h - 30; y += 90) {
        dibujarFlecha(x, y, 22, z.dir);
      }
    }
  });
}

function dibujarAgujeroNegro() {
  const an = AGUJERO_NEGRO;
  if (IMG_AGUJERO_NEGRO.listo) {
    ctx.drawImage(IMG_AGUJERO_NEGRO, an.x - an.rDibujo, an.y - an.rDibujo, an.rDibujo * 2, an.rDibujo * 2);
    return;
  }
  // Placeholder
  const g = ctx.createRadialGradient(an.x, an.y, 3, an.x, an.y, an.rDibujo);
  g.addColorStop(0, '#000');
  g.addColorStop(0.5, '#000');
  g.addColorStop(1, 'rgba(120,100,200,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(an.x, an.y, an.rDibujo, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AGUJERO NEGRO', an.x, an.y + 4);
}

function dibujarTerreno() {
  PLANETAS.forEach((p) => dibujarElipse(p, '#6b5bd6', '#2b2268'));
  ASTEROIDES.forEach((a) => dibujarElipse(a, '#8a8fa8', '#4a4d63'));
}

function dibujarNave() {
  ctx.fillStyle = '#c9cde0';
  NAVE.forEach((r) => {
    rectRedondeado(r.x, r.y, r.w, r.h, 14);
    ctx.fill();
  });
}

function dibujarBanderaSalida() {
  ctx.strokeStyle = '#ddd';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(45, 470);
  ctx.lineTo(40, 615);
  ctx.stroke();
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(10, 470, 36, 28);
}

function dibujarAlien() {
  const r = rectAlien();
  if (IMG_ALIEN.listo) {
    ctx.drawImage(IMG_ALIEN, r.x, r.y, r.w, r.h);
  } else {
    dibujarPlaceholder(r.x, r.y, r.w, r.h, 'ALIEN', '#c58bff');
  }
}

function dibujarHoyo() {
  // Agujero
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(HOYO.x, HOYO.y + 4, HOYO.r, HOYO.r * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Palo
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(HOYO.x + 4, HOYO.y);
  ctx.lineTo(HOYO.x + 4, HOYO.y - 55);
  ctx.stroke();

  // Bandera
  ctx.fillStyle = '#ff4d6d';
  ctx.beginPath();
  ctx.moveTo(HOYO.x + 4, HOYO.y - 55);
  ctx.lineTo(HOYO.x + 34, HOYO.y - 45);
  ctx.lineTo(HOYO.x + 4, HOYO.y - 35);
  ctx.closePath();
  ctx.fill();
}

function dibujarPunteria() {
  if (!arrastre) return;
  const dx = bola.x - arrastre.x;
  const dy = bola.y - arrastre.y;
  const dist = Math.min(Math.hypot(dx, dy), ARRASTRE_MAX);
  const ang = Math.atan2(dy, dx);
  const largo = dist * 1.5;

  ctx.strokeStyle = `hsl(${120 - (dist / ARRASTRE_MAX) * 120}, 90%, 60%)`; // verde -> rojo
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.moveTo(bola.x, bola.y);
  ctx.lineTo(bola.x + Math.cos(ang) * largo, bola.y + Math.sin(ang) * largo);
  ctx.stroke();
  ctx.setLineDash([]);
}

function dibujarBola() {
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(bola.x, bola.y, BOLA_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#999';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function dibujarMensaje() {
  if (mensajeFrames <= 0) return;
  ctx.globalAlpha = Math.min(1, mensajeFrames / 30);
  ctx.fillStyle = '#ff4d6d';
  ctx.font = 'bold 36px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(mensaje, W / 2, H / 2);
  ctx.globalAlpha = 1;
}

// ---------- 7.3 Orden de dibujo (lo último queda encima) ----------
function dibujar() {
  dibujarFondo();
  dibujarZonas();
  dibujarAgujeroNegro();
  dibujarTerreno();
  dibujarNave();
  dibujarBanderaSalida();
  dibujarAlien();
  dibujarHoyo();
  dibujarPunteria();
  dibujarBola();
  dibujarMensaje();
}


// ============================================================
// 8. BUCLE PRINCIPAL
// ============================================================
function bucle() {
  if (!terminado) paso();
  if (mensajeFrames > 0) mensajeFrames--;
  dibujar();
  requestAnimationFrame(bucle);
}
bucle();