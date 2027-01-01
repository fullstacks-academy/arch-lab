// Orthographic projection. Keep the traces and pins on the same board grid.
function processorGraphic() {
  const point = (x, y, z = 0) => `${x - y},${(x + y) * 0.52 - z}`;
  function path(d, fill, stroke = 'none', width = 1) {
    return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
  }
  function block(x, y, z, w, h, depth, top, left, right, outline = '#171717', pen = .8) {
    const a = point(x, y, z), b = point(x + w, y, z);
    const c = point(x + w, y + h, z), d = point(x, y + h, z);
    const bottom = point(x + w, y + h, z - depth);
    return path(`M${d}L${c} ${bottom} ${point(x,y+h,z-depth)}Z`, left, outline, pen) +
      path(`M${b}L${c} ${bottom} ${point(x+w,y,z-depth)}Z`, right, outline, pen) +
      path(`M${a}L${b} ${c} ${d}Z`, top, outline, pen);
  }
  function plate(r, z, depth, top, left, right, outline, pen) {
    return block(-r, -r, z, 2*r, 2*r, depth, top, left, right, outline, pen);
  }

  let tracks = '', pins = '', contacts = '';
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      tracks += `<g transform="scale(${x} ${y})">`;
      // Parallel copper runs with staggered bends and circular vias.
      for (let n = -7; n <= 7; n++) {
        const offset = n * 6.15;
        const t = (n + 7) * 5 + (x === y ? 0 : 1);
        const start = point(49, offset);
        const bend = 69 + (t % 4) * 7;
        const turn = point(bend, offset);
        const detour = (n < 0 ? -1 : 1) * (8 + (t % 3) * 5);
        const elbow = point(bend + Math.abs(detour), offset + detour);
        const reach = 128 + (t % 5) * 13 + (n % 3) * 9;
        const end = n % 3 === 0 ? turn : point(reach, offset + detour);
        const d = `M${start}L${turn}` + (end === turn ? '' : ` ${elbow} ${end}`);
        const [cx, cy] = end.split(',');
        tracks += path(d, 'none', '#acacac', .9);
        tracks += `<circle cx="${cx}" cy="${cy}" r="2" fill="#fafafa" stroke="#828282" stroke-width="1"/>`;
        if (n === 4 || n === -2 || n === 1) {
          tracks += `<path class="pulse" d="${d}" pathLength="100" fill="none" stroke="#111" stroke-width="1.8"/>`;
        }
      }
      tracks += '</g>';
    }
  }
  for (let i = -48; i <= 48; i += 4) {
    pins += block(i-1, 49, 7, 2.2, 8, 5, '#fff', '#555', '#222');
    pins += block(49, i-1, 7, 8, 2.2, 5, '#eee', '#555', '#222');
    pins += block(i-1, -57, 7, 2.2, 8, 5, '#fff', '#555', '#222');
    pins += block(-57, i-1, 7, 8, 2.2, 5, '#eee', '#555', '#222');
    for (let side of [-1,1]) {
      const p = side * 46 - 1.6;
      contacts += block(i-1, p, 16, 1.8, 3.2, 1.2, '#fff', '#555', '#222', '#777', .4);
      contacts += block(p, i-1, 16, 3.2, 1.8, 1.2, '#fff', '#555', '#222', '#777', .4);
    }
  }
  return `<svg viewBox="-210 -121 420 242" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" stroke-linejoin="round">
    <defs>
      <linearGradient id="lid" x1="0" x2="0.8" y1="0" y2="1">
        <stop stop-color="#fff"/><stop offset=".48" stop-color="#f8f8f8"/><stop offset="1" stop-color="#ddd"/>
      </linearGradient>
      <pattern id="hatch" width="3" height="3" patternUnits="userSpaceOnUse">
        <path d="M1 0v3" stroke="#444" stroke-width=".8"/>
      </pattern>
      <filter id="shade" x="-40%" y="-50%" width="180%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>
    </defs>
    <g transform="translate(0 18)">
      ${tracks}
      <path d="M-112 6 0 -43 112 6 0 69Z" opacity=".23" filter="url(#shade)"/>
      ${pins}
      ${plate(52, 13, 7, '#ededed', '#222', '#111', '#111', 1.4)}
      ${plate(52, 12, 4, 'none', 'url(#hatch)', 'url(#hatch)')}
      ${plate(51, 15, 2, '#383838', '#eee', '#aaa')}
      ${contacts}
      ${plate(43, 19, 4, '#161616', '#777', '#555')}
      ${plate(41, 22, 3, '#fafafa', '#161616', '#111')}
      ${plate(40, 30, 8, '#b8b8b8', '#c4c4c4', '#858585', '#161616', 1.3)}
      ${plate(40, 29, 6, 'none', 'url(#hatch)', 'url(#hatch)', '#333', .6)}
      ${plate(40, 32, 2, '#fafafa', '#eee', '#999')}
      ${plate(37.5, 33, 1, 'url(#lid)', '#aaa', '#aaa', '#969696', .8)}
      <g transform="translate(-22 -46) scale(1.22 .72)">
        <path fill="#191919" d="M18 1 35 10 18 19 1 10ZM1 18l5.2-2.8L18 21.5l11.8-6.3L35 18l-17 9ZM1 26l5.2-2.8L18 29.5l11.8-6.3L35 26l-17 9Z"/>
      </g>
    </g>
  </svg>`;
}
