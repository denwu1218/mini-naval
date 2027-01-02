/* ships-art.js — 艦艇 SVG 造型（shipArt / shipSVG） */

/* =========================================================
   Realistic top-down ship art (bow points right; rotated for vertical)
   ========================================================= */
function shipArt(key, size, enemy) {
  const W = size * 100, p = enemy ? 'e' : 'p';
  const hullTop = enemy ? '#8a8078' : '#8d9aa6', hullBot = enemy ? '#4b423d' : '#4c5763';
  const defs = `<defs>
    <linearGradient id="${p}${key}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hullTop}"/><stop offset=".55" stop-color="${hullBot}"/><stop offset="1" stop-color="#2a3138"/></linearGradient>
    <linearGradient id="${p}${key}d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a636c"/><stop offset="1" stop-color="#3a4148"/></linearGradient>
    <linearGradient id="${p}${key}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a6936f"/><stop offset="1" stop-color="#7d6c4f"/></linearGradient>
    <radialGradient id="${p}${key}s" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#4a5560"/><stop offset="1" stop-color="#14191e"/></radialGradient>
  </defs>`;
  const wake = `<path d="M14,42 Q4,40 -6,37 M14,58 Q4,60 -6,63" stroke="rgba(220,240,255,.28)" stroke-width="2.5" fill="none"/>`;
  let body = '';
  if (key === 'carrier') {
    const jet = (x, y, a) => `<g transform="translate(${x},${y}) rotate(${a}) scale(1.15)"><path d="M11,0 L3,-2 L-1,-10 L-4,-10 L-3,-2 L-8,-2 L-10,-5 L-12,-5 L-11,0 L-12,5 L-10,5 L-8,2 L-3,2 L-4,10 L-1,10 L3,2 Z" fill="#b9c3cc" stroke="#5d6973" stroke-width=".6"/></g>`;
    body = `
      <path d="M14,32 L320,27 Q378,33 397,50 Q378,67 320,73 L14,68 Z" fill="rgba(0,0,0,.35)" transform="translate(4,5)"/>
      <path d="M14,32 L320,27 Q378,33 397,50 Q378,67 320,73 L14,68 Z" fill="url(#${p}${key}h)"/>
      <path d="M8,20 L300,18 L352,26 L372,44 L366,58 L340,78 L8,80 Z" fill="url(#${p}${key}d)" stroke="#262c32" stroke-width="1.2"/>
      <path d="M20,72 L250,26" stroke="#e8edf0" stroke-width="1.6" stroke-dasharray="10 7"/>
      <path d="M14,78 L256,30 M26,80 L262,34" stroke="#e1c45a" stroke-width="1" opacity=".8"/>
      <path d="M200,50 L362,50" stroke="#e8edf0" stroke-width="1.4" stroke-dasharray="12 8"/>
      <rect x="300" y="30" width="44" height="3" fill="#e1c45a" opacity=".7"/>
      <rect x="300" y="67" width="44" height="3" fill="#e1c45a" opacity=".7"/>
      <g><rect x="248" y="74" width="58" height="13" rx="2" fill="#7b8792" stroke="#2c333a"/>
         <rect x="262" y="76" width="18" height="9" fill="#525d68"/><circle cx="292" cy="80.5" r="3.5" fill="#363e46"/>
         <path d="M270,74 L270,66" stroke="#9aa6b0" stroke-width="1.5"/></g>
      ${jet(70, 36, 0)}${jet(100, 36, 0)}${jet(130, 36, 0)}${jet(300, 42, 0)}${jet(170, 66, -20)}${jet(205, 64, -20)}
      <circle cx="40" cy="50" r="6" fill="none" stroke="#e1c45a" stroke-width="1.2"/>`;
  } else if (key === 'battleship') {
    const barrel = (x, dir) => [-7, 0, 7].map(o => `<path d="M${x},${50 + o} L${x + dir * 38},${50 + o}" stroke="#20262b" stroke-width="3.4" stroke-linecap="round"/><path d="M${x + dir * 38},${50 + o} l${dir * 4},0" stroke="#59636c" stroke-width="3.4" stroke-linecap="round"/>`).join('');
    const turret = (x, dir) => `<g>
        <circle cx="${x}" cy="50" r="16" fill="#3b444c" stroke="#171c20" stroke-width="1.2"/>
        ${barrel(x, dir)}
        <path d="M${x - dir * 15},38 L${x + dir * 9},37 Q${x + dir * 17},50 ${x + dir * 9},63 L${x - dir * 15},62 Q${x - dir * 19},50 ${x - dir * 15},38 Z" fill="#76828d" stroke="#1f262c" stroke-width="1.2"/>
        <path d="M${x - dir * 12},41 L${x + dir * 8},40.5 Q${x + dir * 13},50 ${x + dir * 8},59.5 L${x - dir * 12},59" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="1.2"/>
        <rect x="${x - dir * 4 - 4}" y="45" width="8" height="10" rx="2" fill="#5b6670" stroke="#20262c" stroke-width=".8"/>
        <circle cx="${x - dir * 9}" cy="43" r="1.8" fill="#2e353b"/><circle cx="${x - dir * 9}" cy="57" r="1.8" fill="#2e353b"/></g>`;
    const dp = (x, y, dir) => `<g><circle cx="${x}" cy="${y}" r="4.6" fill="#6a757f" stroke="#222a30" stroke-width=".9"/><path d="M${x},${y - 1.6} L${x},${y + dir * 9} M${x + 2.2},${y - 1.6} L${x + 2.2},${y + dir * 9}" stroke="#262d33" stroke-width="1.4" stroke-linecap="round"/></g>`;
    const lifeboat = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="2.4" fill="#d9dde0" stroke="#59626a" stroke-width=".8"/><path d="M${x - 4},${y} H${x + 4}" stroke="#c0392b" stroke-width="1"/>`;
    let planks = '';
    for (let i = 0; i < 9; i++) planks += `<path d="M26,${37.5 + i * 3} L${236},${35 + i * 3.8}" stroke="rgba(70,48,22,.3)" stroke-width=".7"/>`;
    let rail = '';
    body = `
      <path d="M6,40 Q6,33 22,31 L200,26 Q266,30 297,50 Q266,70 200,74 L22,69 Q6,67 6,60 Z" fill="rgba(0,0,0,.38)" transform="translate(4,5)"/>
      <path d="M6,40 Q6,33 22,31 L200,26 Q266,30 297,50 Q266,70 200,74 L22,69 Q6,67 6,60 Z" fill="url(#${p}${key}h)" stroke="#1d2328" stroke-width="1.3"/>
      <path d="M12,41 Q12,36 24,35 L198,31 Q254,35 285,50 Q254,65 198,69 L24,65 Q12,64 12,59 Z" fill="url(#${p}${key}t)" stroke="#2c241a" stroke-width="1"/>
      ${planks}
      <path d="M230,34.5 Q262,40 285,50 Q262,60 230,65.5 Z" fill="#69737c" stroke="#242b31" stroke-width="1"/>
      <path d="M236,50 H281" stroke="rgba(255,255,255,.25)" stroke-width="1"/>
      <circle cx="256" cy="42" r="3.2" fill="#3a434b"/><circle cx="256" cy="58" r="3.2" fill="#3a434b"/><rect x="262" y="46" width="7" height="8" rx="2" fill="#4a545d"/>
      <path d="M12,41 Q12,36 24,35 L198,31 Q254,35 285,50" fill="none" stroke="#e7ecef" stroke-width=".9" stroke-dasharray="2 2.6" opacity=".7"/>
      <path d="M12,59 Q12,64 24,65 L198,69 Q254,65 285,50" fill="none" stroke="#e7ecef" stroke-width=".9" stroke-dasharray="2 2.6" opacity=".7"/>
      <g><circle cx="22" cy="50" r="11" fill="#5d6870" stroke="#e8edf0" stroke-width="1.4"/><path d="M17,45 V55 M27,45 V55 M17,50 H27" stroke="#e8edf0" stroke-width="2"/></g>
      ${turret(222, 1)}${turret(184, 1)}${turret(70, -1)}
      <g>
        <rect x="102" y="38" width="62" height="24" rx="5" fill="#8793a0" stroke="#2a3238" stroke-width="1.1"/>
        <rect x="108" y="41" width="50" height="18" rx="3" fill="#a1acb7" stroke="#3a434b" stroke-width=".9"/>
        <rect x="124" y="43.5" width="26" height="13" rx="3" fill="#b8c2cb" stroke="#3a434b" stroke-width=".9"/>
        <path d="M128,46 H146 M128,50 H146 M128,54 H146" stroke="#44505a" stroke-width="1.4" stroke-dasharray="2.5 1.5"/>
        <circle cx="137" cy="50" r="5.5" fill="#6c7782" stroke="#2a3238" stroke-width="1"/>
        <circle cx="137" cy="50" r="2" fill="#1b2025"/>
        <ellipse cx="116" cy="50" rx="7" ry="4.2" fill="#9eaab5" stroke="#2f383f" stroke-width=".8"/><path d="M110,50 H122 M116,46 V54" stroke="#44505a" stroke-width=".8"/>
        <path d="M137,50 L137,30 M137,50 L120,33 M137,50 L154,33" stroke="#3d464e" stroke-width="1" opacity=".75"/>
        <ellipse cx="137" cy="50" rx="13" ry="2.6" fill="none" stroke="#2a3238" stroke-width="1.2"/>
      </g>
      <g>
        <ellipse cx="94" cy="50" rx="11" ry="9" fill="#4c555d" stroke="#1d2328" stroke-width="1.2"/><ellipse cx="94" cy="50" rx="7.5" ry="5.8" fill="#14181b"/><ellipse cx="91.5" cy="48" rx="3" ry="1.6" fill="rgba(255,255,255,.18)"/>
        <ellipse cx="80" cy="50" rx="10" ry="8.5" fill="#4c555d" stroke="#1d2328" stroke-width="1.2"/><ellipse cx="80" cy="50" rx="6.8" ry="5.2" fill="#14181b"/><ellipse cx="77.5" cy="48" rx="2.6" ry="1.4" fill="rgba(255,255,255,.18)"/>
      </g>
      ${dp(100, 38.5, -1)}${dp(118, 36.5, -1)}${dp(142, 36.5, -1)}${dp(166, 37, -1)}${dp(100, 61.5, 1)}${dp(118, 63.5, 1)}${dp(142, 63.5, 1)}${dp(166, 63, 1)}
      ${lifeboat(52, 36.5)}${lifeboat(52, 63.5)}${lifeboat(172, 34.5)}${lifeboat(172, 65.5)}
      <g stroke="#3b444c" stroke-width="1.2" fill="none"><path d="M40,44 L52,50 M40,56 L52,50"/><circle cx="52" cy="50" r="1.5" fill="#3b444c"/></g>
      <path d="M297,50 Q284,38 262,32 M297,50 Q284,62 262,68" stroke="rgba(235,245,255,.55)" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M6,50 L1,50" stroke="#c0392b" stroke-width="3"/>`;
  } else if (key === 'interceptor') {
    body = `
      <path d="M8,50 Q20,35 48,35 L152,36 Q196,42 196,50 Q196,58 152,64 L48,65 Q20,65 8,50 Z" fill="rgba(0,0,0,.3)" transform="translate(3,4)"/>
      <path d="M8,50 Q20,35 48,35 L152,36 Q196,42 196,50 Q196,58 152,64 L48,65 Q20,65 8,50 Z" fill="url(#${p}${key}h)" stroke="#0c1013" stroke-width="1.2"/>
      <path d="M18,50 L186,50" stroke="rgba(255,255,255,.1)" stroke-width="5"/>
      <path d="M26,41 L176,42 M26,59 L176,58" stroke="rgba(255,255,255,.13)" stroke-width="1"/>
      <circle cx="34" cy="50" r="12" fill="none" stroke="#e8e8e8" stroke-width="1.5"/><circle cx="34" cy="50" r="8" fill="#38414a"/><text x="34" y="54" font-size="10" font-weight="700" text-anchor="middle" fill="#e8e8e8" font-family="sans-serif">H</text>
      <rect x="54" y="41" width="30" height="18" rx="3" fill="url(#${p}${key}d)" stroke="#1b2126"/>
      <path d="M58,46 H80 M58,50 H80 M58,54 H80" stroke="#6e7a85" stroke-width="1"/>
      <g>
        <rect x="90" y="38" width="42" height="24" rx="5" fill="#b9c3cc" stroke="#3a434b" stroke-width="1"/>
        <path d="M95,43 H127 M95,50 H127 M95,57 H127" stroke="#5d6973" stroke-width="1" stroke-dasharray="3 2"/>
        <circle cx="111" cy="50" r="16" fill="#eef2f5" stroke="#46525c" stroke-width="1.3"/>
        <circle cx="111" cy="50" r="16" fill="url(#${p}${key}r)"/>
        <path d="M99,44 Q111,36 123,44 M97,50 H125 M99,56 Q111,64 123,56" stroke="#9aa6b0" stroke-width=".8" fill="none"/>
        <ellipse cx="105" cy="43" rx="6" ry="3.2" fill="#fff" opacity=".7"/>
      </g>
      <g fill="#1d2329" stroke="#566370" stroke-width=".6"><rect x="140" y="42" width="5" height="5"/><rect x="147" y="42" width="5" height="5"/><rect x="140" y="53" width="5" height="5"/><rect x="147" y="53" width="5" height="5"/></g>
      <path d="M136,50 L168,50 M150,38 L150,62" stroke="#3d464e" stroke-width="1" opacity=".6"/>
      <circle cx="172" cy="50" r="5.5" fill="#4a545e" stroke="#1b2126"/><path d="M172,50 L190,50" stroke="#1b2126" stroke-width="2.4" stroke-linecap="round"/>
      <defs><radialGradient id="${p}${key}r" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".6" stop-color="#cdd6dd" stop-opacity=".4"/><stop offset="1" stop-color="#6d7a85" stop-opacity=".55"/></radialGradient></defs>`;
  } else if (key === 'repair') {
    body = `
      <path d="M8,50 Q20,34 48,34 L150,35 Q190,40 190,50 Q190,60 150,65 L48,66 Q20,66 8,50 Z" fill="rgba(0,0,0,.3)" transform="translate(3,4)"/>
      <path d="M8,50 Q20,34 48,34 L150,35 Q190,40 190,50 Q190,60 150,65 L48,66 Q20,66 8,50 Z" fill="#dfe6e3" stroke="#2b3a36" stroke-width="1.3"/>
      <path d="M14,44 L180,44 M14,56 L180,56" stroke="#3f9b6c" stroke-width="3"/>
      <rect x="110" y="38" width="44" height="24" rx="4" fill="#f4f7f5" stroke="#36423f"/>
      <path d="M124,44 h16 v12 h-16 z" fill="#c0392b"/><path d="M129,46 h6 v8 h-6 z M127,48 h10 v4 h-10 z" fill="#fff"/>
      <path d="M52,50 L84,24 L92,24" stroke="#59646b" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M52,50 L84,26" stroke="#e1c45a" stroke-width="1.2"/><circle cx="52" cy="50" r="6" fill="#4c555d" stroke="#1d2328"/>
      <circle cx="28" cy="50" r="6" fill="#e8e8e8" stroke="#3f9b6c" stroke-width="1.6"/>`;
  } else if (key === 'scout') {
    body = `
      <path d="M8,50 Q22,37 50,37 L150,38 Q190,42 190,50 Q190,58 150,62 L50,63 Q22,63 8,50 Z" fill="rgba(0,0,0,.3)" transform="translate(3,4)"/>
      <path d="M8,50 Q22,37 50,37 L150,38 Q190,42 190,50 Q190,58 150,62 L50,63 Q22,63 8,50 Z" fill="url(#${p}${key}h)" stroke="#0c1013" stroke-width="1.2"/>
      <path d="M24,50 L176,50" stroke="rgba(255,255,255,.12)" stroke-width="4"/>
      <rect x="64" y="42" width="30" height="16" rx="3" fill="url(#${p}${key}d)" stroke="#1b2126"/>
      <circle cx="120" cy="50" r="13" fill="#2a3239" stroke="#566370"/>
      <path d="M108,50 Q120,30 132,50" stroke="#9fd6ff" stroke-width="2" fill="none"/><path d="M111,50 Q120,37 129,50" stroke="#9fd6ff" stroke-width="1.5" fill="none" opacity=".8"/><circle cx="120" cy="50" r="2.4" fill="#9fd6ff"/>
      <path d="M150,50 L150,30 M143,34 L157,34 M146,40 L154,40" stroke="#b9c3cc" stroke-width="1.6"/>
      <circle cx="176" cy="50" r="3" fill="#4a545e" stroke="#1b2126"/>`;
  } else if (key === 'hunter') {
    body = `
      <path d="M10,50 Q14,38 40,37 L250,38 Q296,42 296,50 Q296,58 250,62 L40,63 Q14,62 10,50 Z" fill="rgba(0,0,0,.3)" transform="translate(3,5)"/>
      <path d="M26,44 L8,34 L8,44 Z M26,56 L8,66 L8,56 Z" fill="#22292f" stroke="#0c1013" stroke-width="1"/>
      <path d="M22,50 L6,50" stroke="#2a3138" stroke-width="3"/>
      <path d="M16,41 L24,59 M24,41 L16,59" stroke="#5a646d" stroke-width="2"/>
      <path d="M10,50 Q14,38 40,37 L250,38 Q296,42 296,50 Q296,58 250,62 L40,63 Q14,62 10,50 Z" fill="url(#${p}${key}h)" stroke="#0c1013" stroke-width="1.3"/>
      <path d="M40,42 L260,43" stroke="rgba(255,255,255,.18)" stroke-width="2"/>
      <path d="M260,44 Q290,45 294,50 Q290,55 260,56 Z" fill="#b7352a" stroke="#4b120d" stroke-width="1"/>
      <path d="M252,38 L252,62 M246,38 L246,62" stroke="#161c20" stroke-width="1.4"/>
      <circle cx="274" cy="50" r="3.2" fill="#f2f2f2" opacity=".85"/>
      <path d="M60,38 L60,62 M100,38 L100,62 M200,38 L200,62" stroke="rgba(0,0,0,.35)" stroke-width="1"/>
      <path d="M150,50 L8,50" stroke="rgba(0,0,0,0)" />
      <path d="M118,42 Q122,38 134,38 L158,38 Q166,40 168,45 L168,55 Q166,60 158,62 L134,62 Q122,62 118,58 Z" fill="url(#${p}${key}d)" stroke="#1b2126" stroke-width="1.1"/>
      <ellipse cx="144" cy="50" rx="11" ry="8" fill="#2a3239" stroke="#566370"/><circle cx="144" cy="50" r="5" fill="#161b20" stroke="#8a97a3" stroke-width="1"/>
      <path d="M144,50 L144,30 M144,31 L152,31" stroke="#c0c8d0" stroke-width="1.5"/>
      <g stroke="#8a97a3" stroke-width="1" opacity=".8"><path d="M180,40 L180,60 M186,40 L186,60"/></g>
      <circle cx="72" cy="50" r="6" fill="#e8e8e8" stroke="#8a1c14" stroke-width="1.2"/><circle cx="72" cy="50" r="3.4" fill="#c4271c"/>
      <path d="M300,50 L296,50" stroke="#c0c8d0"/>`;
  } else {
    body = `
      <path d="M8,50 Q22,33 62,33 L160,35 Q197,40 197,50 Q197,60 160,65 L62,67 Q22,67 8,50 Z" fill="rgba(0,0,0,.3)" transform="translate(3,4)"/>
      <path d="M2,50 L14,38 L20,50 L14,62 Z M4,50 L12,42 L12,58 Z" fill="#20262b"/>
      <path d="M8,50 Q22,33 62,33 L160,35 Q197,40 197,50 Q197,60 160,65 L62,67 Q22,67 8,50 Z" fill="url(#${p}${key}s)" stroke="#0c1013" stroke-width="1.2"/>
      <path d="M30,50 L185,50" stroke="rgba(255,255,255,.08)" stroke-width="6"/>
      <path d="M40,44 L176,46" stroke="rgba(255,255,255,.1)" stroke-width="1"/>
      <rect x="110" y="43" width="34" height="14" rx="7" fill="#1b2126" stroke="#3b454e"/>
      <path d="M122,43 L122,34 L132,34 L132,43 M122,57 L122,66 L132,66 L132,57" fill="#1b2126" stroke="#3b454e"/>
      <rect x="60" y="46" width="40" height="8" rx="2" fill="#262d33"/>
      <path d="M64,46 L64,54 M72,46 L72,54 M80,46 L80,54 M88,46 L88,54 M96,46 L96,54" stroke="#3d4750" stroke-width="1"/>
      <circle cx="170" cy="50" r="2" fill="#4b5660"/>`;
  }
  return { W, html: defs + `<g>${wake}${body}</g>` };
}
function shipSVG(ship, enemy) {
  const { W, html } = shipArt(ship.key, ship.size, enemy);
  if (ship.h) return `<svg viewBox="0 0 ${W} 100" preserveAspectRatio="none" aria-hidden="true">${html}</svg>`;
  return `<svg viewBox="0 0 100 ${W}" preserveAspectRatio="none" aria-hidden="true"><g transform="translate(100,0) rotate(90)">${html}</g></svg>`;
}
