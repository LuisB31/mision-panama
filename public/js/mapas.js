/* ============================================================
   MAPAS INTERACTIVOS DE PANAMÁ (3.º, 4.º y 5.º grado)
   El mapa se dibuja aquí mismo (no necesita internet).
   Los lugares se escriben con su longitud y latitud reales.
   ============================================================ */
(function () {
  const W = 620, H = 300, LON0 = -83.2, LAT0 = 9.9;      // 1 grado = 100 unidades
  const P = ([lon, lat]) => [((lon - LON0) * 100).toFixed(1), ((LAT0 - lat) * 100).toFixed(1)];
  const pct = ([lon, lat]) => [+((lon - LON0) * 100 / W * 100).toFixed(1), +((LAT0 - lat) * 100 / H * 100).toFixed(1)];
  const poly = pts => 'M' + pts.map(p => P(p).join(' ')).join(' L') + ' Z';

  // Contorno aproximado de Panamá (de Costa Rica por el Caribe, Colombia y de vuelta por el Pacífico)
  const PANAMA = [
    [-82.56, 9.56], [-82.35, 9.42], [-82.25, 9.30], [-82.05, 9.15], [-81.80, 9.05], [-81.55, 8.90], [-81.20, 8.80],
    [-80.85, 8.88], [-80.45, 9.05], [-80.10, 9.20], [-79.90, 9.36], [-79.65, 9.55], [-79.40, 9.57], [-79.05, 9.52],
    [-78.70, 9.42], [-78.30, 9.27], [-77.95, 9.05], [-77.70, 8.85], [-77.37, 8.67],
    [-77.25, 8.30], [-77.17, 7.95], [-77.40, 7.65], [-77.75, 7.40], [-77.89, 7.22],
    [-78.15, 7.45], [-78.35, 7.85], [-78.20, 8.10], [-78.45, 8.35], [-78.75, 8.70], [-79.10, 8.95], [-79.52, 8.95],
    [-79.80, 8.80], [-80.05, 8.55], [-80.40, 8.25], [-80.45, 8.00], [-80.30, 7.85], [-80.05, 7.55], [-80.30, 7.35],
    [-80.60, 7.25], [-80.90, 7.35], [-80.95, 7.70], [-81.10, 7.90], [-81.25, 7.75], [-81.55, 7.95], [-81.80, 8.15],
    [-82.20, 8.20], [-82.60, 8.10], [-82.90, 8.03], [-82.95, 8.30], [-82.85, 8.60], [-82.95, 9.00], [-82.85, 9.40]
  ];
  const COSTA_RICA = [[-83.2, 9.75], [-82.56, 9.56], [-82.85, 9.40], [-82.95, 9.00], [-82.85, 8.60], [-82.95, 8.30], [-82.90, 8.03], [-83.2, 8.25]];
  const COLOMBIA = [[-77.37, 8.67], [-77.25, 8.30], [-77.17, 7.95], [-77.40, 7.65], [-77.75, 7.40], [-77.89, 7.22], [-77.75, 6.9], [-77.0, 6.9], [-77.0, 8.95]];
  const [cx, cy] = P([-81.78, 7.47]), [gx, gy] = P([-79.90, 9.18]);
  const perlas = [[-78.97, 8.45], [-78.90, 8.36], [-79.04, 8.38]].map(p => { const [x, y] = P(p); return `<circle cx="${x}" cy="${y}" r="4" fill="#9bd77a" stroke="#4d8f3a"/>`; }).join('');
  const [a1, b1] = P([-79.92, 9.37]), [a2, b2] = P([-79.55, 8.95]);
  const [crx, cry] = P([-83.08, 8.9]), [cox, coy] = P([-77.12, 7.55]);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">` +
    `<rect width="${W}" height="${H}" fill="#7cc8f0"/>` +
    `<path d="${poly(COSTA_RICA)}" fill="#d9dee8" stroke="#a7afbf"/><path d="${poly(COLOMBIA)}" fill="#d9dee8" stroke="#a7afbf"/>` +
    `<path d="${poly(PANAMA)}" fill="#9bd77a" stroke="#4d8f3a" stroke-width="2" stroke-linejoin="round"/>` +
    `<ellipse cx="${cx}" cy="${cy}" rx="11" ry="15" fill="#9bd77a" stroke="#4d8f3a"/>${perlas}` +
    `<ellipse cx="${gx}" cy="${gy}" rx="9" ry="6" fill="#7cc8f0" stroke="#3a8fc4"/>` +
    `<line x1="${a1}" y1="${b1}" x2="${a2}" y2="${b2}" stroke="#2f6bff" stroke-width="3" stroke-dasharray="6 4"/>` +
    `<text x="${crx}" y="${cry}" font-family="sans-serif" font-size="11" fill="#6b7385" transform="rotate(-90 ${crx} ${cry})" text-anchor="middle">COSTA RICA</text>` +
    `<text x="${cox}" y="${coy}" font-family="sans-serif" font-size="11" fill="#6b7385" transform="rotate(-90 ${cox} ${coy})" text-anchor="middle">COLOMBIA</text>` +
    `</svg>`;
  const BG = `url('data:image/svg+xml,${encodeURIComponent(svg)}') center/100% 100% no-repeat, #7cc8f0`;

  const LUGARES = {
    'Ciudad de Panamá': [-79.52, 8.98], 'Colón': [-79.90, 9.36], 'David': [-82.43, 8.43], 'Santiago': [-80.98, 8.10],
    'Penonomé': [-80.36, 8.52], 'Chitré': [-80.43, 7.96], 'Las Tablas': [-80.27, 7.77], 'La Chorrera': [-79.78, 8.88],
    'Mar Caribe': [-80.60, 9.65], 'Océano Pacífico': [-79.60, 7.60],
    'Provincia de Chiriquí': [-82.43, 8.43], 'Provincia de Darién': [-77.85, 8.10],
    'Volcán Barú': [-82.54, 8.81], 'Bocas del Toro': [-82.25, 9.34], 'Isla Coiba': [-81.78, 7.47],
    'Península de Azuero': [-80.62, 7.58], 'Lago Gatún': [-79.90, 9.18], 'Archipiélago de Las Perlas': [-78.97, 8.40]
  };
  const spots = nombres => nombres.map(n => [n, '📍', ...pct(LUGARES[n])]);
  const mapa = (q, nombres) => ({ type: 'scene', q, bg: BG, map: true, spots: spots(nombres) });
  const elegir = (q, opts, why) => ({ type: 'choice', q, opts: opts.map((o, i) => [o, '', i === 0 ? 1 : 0]), multi: false, why });
  const mision = (title, desc, lesson, points, games) =>
    ({ title, emoji: '🗺️', tema: title, juego: 'Mapa interactivo', act: true, mapa: true, imgs: ['mapa de Panamá', 'mapa físico de Panamá'], questions: [], games, desc, lesson, points, reflect: [] });

  const MAPAS = {
    3: mision('Explora el mapa de Panamá', 'Ubica en el mapa la capital, los mares y algunas provincias.',
      'Panamá es un istmo largo y angosto. Al norte tiene el mar Caribe y al sur el océano Pacífico. Al oeste limita con Costa Rica y al este con Colombia.',
      ['Al norte está el mar Caribe y al sur el océano Pacífico.', 'Al oeste limita con Costa Rica y al este con Colombia.', 'La Ciudad de Panamá es la capital del país.', 'Chiriquí está en el oeste, junto a Costa Rica, y Darién en el este, junto a Colombia.'],
      [mapa('Mira el mapa y toca cada lugar que se te pide.', ['Ciudad de Panamá', 'Mar Caribe', 'Océano Pacífico', 'Provincia de Chiriquí', 'Provincia de Darién']),
       elegir('¿Con qué país limita Panamá al este?', ['Colombia', 'Costa Rica', 'Nicaragua'], 'Al este limita con Colombia y al oeste con Costa Rica.')]),
    4: mision('Mapa del relieve, islas y costas', 'Ubica montañas, islas, penínsulas y lagos de Panamá.',
      'En el mapa de Panamá podemos ubicar montañas, penínsulas, islas y lagos. Cada uno tiene su lugar en nuestro territorio.',
      ['El volcán Barú está en Chiriquí, cerca de Costa Rica.', 'La península de Azuero entra en el océano Pacífico.', 'Coiba y Las Perlas son islas del Pacífico; Bocas del Toro está en el Caribe.', 'El lago Gatún forma parte del Canal de Panamá.'],
      [mapa('Mira el mapa y toca cada lugar que se te pide.', ['Volcán Barú', 'Bocas del Toro', 'Isla Coiba', 'Península de Azuero', 'Lago Gatún', 'Archipiélago de Las Perlas']),
       elegir('¿En qué océano está la isla Coiba?', ['Océano Pacífico', 'Mar Caribe', 'Océano Índico'], 'Coiba es la isla más grande de Panamá y está en el océano Pacífico.')]),
    5: mision('Mapa de las capitales de provincia', 'Ubica en el mapa las capitales de varias provincias.',
      'Cada provincia tiene una ciudad capital. Ubicarlas en el mapa nos ayuda a conocer mejor nuestro país.',
      ['David es la capital de Chiriquí y Santiago la de Veraguas.', 'Penonomé es la capital de Coclé.', 'Chitré es la capital de Herrera y Las Tablas la de Los Santos, en la península de Azuero.', 'La Chorrera es la capital de Panamá Oeste.', 'Colón es la capital de la provincia de Colón, en el Caribe.'],
      [mapa('Mira el mapa y toca la capital que se te pide.', ['David', 'Santiago', 'Penonomé', 'Chitré', 'La Chorrera', 'Colón']),
       elegir('¿Cuál es la capital de la provincia de Herrera?', ['Chitré', 'David', 'Colón'], 'Chitré es la capital de Herrera.')])
  };
  // Se agregan al final de Geografía para no cambiar el avance ya guardado
  for (const g in MAPAS) WORD[g]['Geografía'].push(MAPAS[g]);
})();
