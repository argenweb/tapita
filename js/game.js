/* =========================================================
   JUEGO DE LAS TAPAS
   Configuración y lógica principal del juego.

   Para personalizar:
   1. Cambiá la ruta de la tapa en lidImage.
   2. Editá los premios de cada agujero en holes.
   3. Ajustá duración, frecuencia y tiempo visible en settings.
   ========================================================= */

"use strict";

/* ------------------------- CONFIGURACIÓN ------------------------- */

const GAME_CONFIG = {
  // Imagen que cubre cada agujero. Debe estar dentro de /images.
  lidImage: "images/tapa.png",

  // Duración total de la partida, en segundos.
  durationSeconds: 60,

  // Cada cuánto tiempo se intenta mostrar un premio (milisegundos).
  // El valor real varía aleatoriamente entre min y max.
  spawnInterval: {
    min: 450,
    max: 950
  },

  // Cuánto tiempo permanece visible cada premio.
  visibleDuration: {
    min: 650,
    max: 1300
  },

  // Configuración individual de los nueve agujeros.
  // Podés repetir imágenes y valores en distintos agujeros.
  // El valor de points puede ser positivo o negativo.
  holes: [
    { images: [
      { src: "images/imagen-01.png", points: 10 },
      { src: "images/imagen-02.png", points: 20 }
    ]},
    { images: [
      { src: "images/imagen-03.png", points: 50 },
      { src: "images/imagen-04.png", points: -10 }
    ]},
    { images: [
      { src: "images/imagen-05.png", points: 10 },
      { src: "images/imagen-06.png", points: -30 }
    ]},
    { images: [
      { src: "images/imagen-07.png", points: 20 },
      { src: "images/imagen-08.png", points: 50 }
    ]},
    { images: [
      { src: "images/imagen-09.png", points: -10 },
      { src: "images/imagen-10.png", points: 10 }
    ]},
    { images: [
      { src: "images/imagen-11.png", points: 20 },
      { src: "images/imagen-12.png", points: -30 }
    ]},
    { images: [
      { src: "images/imagen-13.png", points: 50 },
      { src: "images/imagen-14.png", points: 10 }
    ]},
    { images: [
      { src: "images/imagen-15.png", points: -10 },
      { src: "images/imagen-16.png", points: 20 }
    ]},
    { images: [
      { src: "images/imagen-17.png", points: -30 },
      { src: "images/imagen-18.png", points: 50 }
    ]}
  ]
};

/* --------------------------- ELEMENTOS --------------------------- */

const board = document.getElementById("board");
const timerDisplay = document.getElementById("timer");
const scoreDisplay = document.getElementById("score");
const startScreen = document.getElementById("start-screen");
const endScreen = document.getElementById("end-screen");
const startButton = document.getElementById("start-button");
const restartButton = document.getElementById("restart-button");
const finalScoreDisplay = document.getElementById("final-score");

/* ------------------------- ESTADO DEL JUEGO ---------------------- */

let score = 0;
let timeLeft = GAME_CONFIG.durationSeconds;
let isPlaying = false;
let timerInterval = null;
let spawnTimeout = null;
let holeElements = [];

/* -------------------------- UTILIDADES --------------------------- */

// Devuelve un entero aleatorio entre min y max, ambos incluidos.
function randomBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Elige un elemento aleatorio de una lista no vacía.
function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

// Convierte segundos a formato MM:SS.
function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

// Precarga las imágenes para reducir demoras durante la partida.
function preloadImages() {
  const imagePaths = new Set([GAME_CONFIG.lidImage]);

  GAME_CONFIG.holes.forEach((hole) => {
    hole.images.forEach((item) => imagePaths.add(item.src));
  });

  imagePaths.forEach((src) => {
    const image = new Image();
    image.src = src;
  });
}

/* --------------------------- TABLERO ----------------------------- */

// Crea los nueve agujeros y sus imágenes.
function createBoard() {
  board.innerHTML = "";
  holeElements = [];

  GAME_CONFIG.holes.forEach((holeConfig, index) => {
    const hole = document.createElement("div");
    hole.className = "hole";
    hole.dataset.index = String(index);

    const prize = document.createElement("img");
    prize.className = "hole__prize";
    prize.alt = "Premio";
    prize.draggable = false;
    prize.setAttribute("role", "button");
    prize.setAttribute("tabindex", "0");
    prize.setAttribute("aria-label", "Tocar para sumar o restar puntos");

    // La puntuación se guarda en el elemento para identificar el premio activo.
    prize.addEventListener("click", () => collectPrize(hole));
    prize.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        collectPrize(hole);
      }
    });

    const lid = document.createElement("img");
    lid.className = "hole__lid";
    lid.src = GAME_CONFIG.lidImage;
    lid.alt = "";
    lid.draggable = false;

    // Si todavía no se cargó una tapa, se muestra una tapa dibujada en CSS.
    lid.addEventListener("error", () => {
      lid.remove();
      if (!hole.querySelector(".hole__fallback-lid")) {
        const fallback = document.createElement("div");
        fallback.className = "hole__fallback-lid";
        fallback.textContent = "✦";
        hole.appendChild(fallback);
      }
    }, { once: true });

    hole.append(prize, lid);
    board.appendChild(hole);

    holeElements.push({
      element: hole,
      prizeElement: prize,
      config: holeConfig,
      timeoutId: null,
      active: false,
      collected: false
    });
  });
}

/* ------------------------- APARICIÓN DE PREMIOS ------------------ */

// Busca agujeros cerrados. Así no se reemplaza un premio que todavía está visible.
function getAvailableHoles() {
  return holeElements.filter((hole) => !hole.active);
}

// Abre un agujero y muestra una imagen elegida de su propia lista.
function showPrize(holeData) {
  if (!isPlaying || holeData.active || holeData.config.images.length === 0) return;

  const prize = randomItem(holeData.config.images);

  holeData.active = true;
  holeData.collected = false;
  holeData.prizeElement.src = prize.src;
  holeData.prizeElement.dataset.points = String(prize.points);
  holeData.prizeElement.alt = `Premio de ${prize.points > 0 ? "+" : ""}${prize.points} puntos`;
  holeData.prizeElement.setAttribute(
    "aria-label",
    `Premio de ${prize.points > 0 ? "más " : "menos "}${Math.abs(prize.points)} puntos. Tocar para recoger`
  );

  holeData.element.classList.add("is-open");

  // Cada agujero se cierra automáticamente después de un tiempo aleatorio.
  const visibleTime = randomBetween(
    GAME_CONFIG.visibleDuration.min,
    GAME_CONFIG.visibleDuration.max
  );

  holeData.timeoutId = window.setTimeout(() => {
    closeHole(holeData);
  }, visibleTime);
}

// Programa la próxima aparición. La frecuencia cambia aleatoriamente.
function scheduleNextPrize() {
  if (!isPlaying) return;

  const delay = randomBetween(
    GAME_CONFIG.spawnInterval.min,
    GAME_CONFIG.spawnInterval.max
  );

  spawnTimeout = window.setTimeout(() => {
    const availableHoles = getAvailableHoles();

    if (availableHoles.length > 0) {
      showPrize(randomItem(availableHoles));
    }

    scheduleNextPrize();
  }, delay);
}

// Cierra un agujero y limpia su estado.
function closeHole(holeData) {
  if (holeData.timeoutId !== null) {
    window.clearTimeout(holeData.timeoutId);
    holeData.timeoutId = null;
  }

  holeData.active = false;
  holeData.collected = false;
  holeData.element.classList.remove("is-open");
  holeData.prizeElement.removeAttribute("data-points");
  holeData.prizeElement.src = "";
}

/* ------------------------- PUNTUACIÓN ---------------------------- */

// Registra un premio una sola vez y cierra inmediatamente ese agujero.
function collectPrize(holeElement) {
  if (!isPlaying) return;

  const holeData = holeElements.find((item) => item.element === holeElement);
  if (!holeData || !holeData.active || holeData.collected) return;

  holeData.collected = true;
  const points = Number(holeData.prizeElement.dataset.points);

  if (!Number.isFinite(points)) return;

  score += points;
  scoreDisplay.textContent = score > 0 ? `+${score}` : String(score);

  closeHole(holeData);
}

/* ------------------------- CRONÓMETRO ---------------------------- */

function startTimer() {
  timerDisplay.textContent = formatTime(timeLeft);

  timerInterval = window.setInterval(() => {
    timeLeft -= 1;
    timerDisplay.textContent = formatTime(timeLeft);

    if (timeLeft <= 0) {
      endGame();
    }
  }, 1000);
}

/* ------------------------- INICIO / FIN -------------------------- */

function resetGame() {
  // Limpia intervalos y temporizadores anteriores.
  window.clearInterval(timerInterval);
  window.clearTimeout(spawnTimeout);

  holeElements.forEach((hole) => closeHole(hole));

  score = 0;
  timeLeft = GAME_CONFIG.durationSeconds;
  isPlaying = false;

  scoreDisplay.textContent = "0";
  timerDisplay.textContent = formatTime(timeLeft);
}

function startGame() {
  resetGame();
  isPlaying = true;

  startScreen.hidden = true;
  endScreen.hidden = true;

  startTimer();
  scheduleNextPrize();
}

function endGame() {
  if (!isPlaying) return;

  isPlaying = false;
  window.clearInterval(timerInterval);
  window.clearTimeout(spawnTimeout);

  // Cierra todos los agujeros y evita nuevas interacciones.
  holeElements.forEach((hole) => closeHole(hole));

  finalScoreDisplay.textContent = score > 0 ? `+${score}` : String(score);
  endScreen.hidden = false;
}

/* ----------------------------- INICIO ---------------------------- */

function initializeGame() {
  createBoard();
  preloadImages();
  resetGame();

  startButton.addEventListener("click", startGame);
  restartButton.addEventListener("click", startGame);
}

initializeGame();
