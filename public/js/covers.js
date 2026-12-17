/**
 * Bespoke Webtoon-style illustrated SVG cover art generator.
 * Ensures crisp artwork at any resolution, even offline.
 */
window.WebbookCovers = (() => {
  const THEMES = {
    emerald: {
      bg1: '#052E16',
      bg2: '#00DC64',
      accent: '#A7F3D0',
      glow: '#34D399',
      motif: 'tower',
    },
    rose: {
      bg1: '#4C0519',
      bg2: '#FB7185',
      accent: '#FFE4E6',
      glow: '#FDA4AF',
      motif: 'heart',
    },
    cobalt: {
      bg1: '#0F172A',
      bg2: '#2563EB',
      accent: '#BFDBFE',
      glow: '#60A5FA',
      motif: 'code',
    },
    obsidian: {
      bg1: '#09090B',
      bg2: '#3F3F46',
      accent: '#FCA5A5',
      glow: '#EF4444',
      motif: 'moon',
    },
    amber: {
      bg1: '#451A03',
      bg2: '#F59E0B',
      accent: '#FEF3C7',
      glow: '#FBBF24',
      motif: 'spark',
    },
    violet: {
      bg1: '#2E1065',
      bg2: '#7C3AED',
      accent: '#DDD6FE',
      glow: '#A78BFA',
      motif: 'cubes',
    },
    teal: {
      bg1: '#042F2E',
      bg2: '#0D9488',
      accent: '#99F6E4',
      glow: '#2DD4BF',
      motif: 'crown',
    },
    sunset: {
      bg1: '#431407',
      bg2: '#EA580C',
      accent: '#FFEDD5',
      glow: '#FB923C',
      motif: 'cup',
    },
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function motifSvg(motif, t) {
    switch (motif) {
      case 'tower':
        return `
          <polygon points="150,48 188,125 112,125" fill="${t.accent}" opacity="0.22"/>
          <rect x="126" y="125" width="48" height="115" rx="4" fill="${t.accent}" opacity="0.2"/>
          <circle cx="150" cy="96" r="14" fill="${t.accent}" opacity="0.85"/>
          <path d="M90 220 Q150 185 210 220" stroke="${t.accent}" stroke-width="3" fill="none" opacity="0.5"/>
        `;
      case 'heart':
        return `
          <circle cx="150" cy="128" r="60" fill="${t.accent}" opacity="0.16"/>
          <path d="M150 170 C115 145 96 122 108 100 C118 82 140 86 150 102 C160 86 182 82 192 100 C204 122 185 145 150 170 Z"
            fill="${t.accent}" opacity="0.82"/>
        `;
      case 'code':
        return `
          <rect x="65" y="70" width="170" height="125" rx="14" fill="${t.accent}" opacity="0.14" stroke="${t.accent}" stroke-opacity="0.35"/>
          <path d="M118 118 L94 134 L118 150" stroke="${t.accent}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
          <path d="M182 118 L206 134 L182 150" stroke="${t.accent}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
          <path d="M160 110 L140 158" stroke="${t.glow}" stroke-width="6" stroke-linecap="round"/>
        `;
      case 'moon':
        return `
          <circle cx="165" cy="108" r="46" fill="${t.accent}" opacity="0.85"/>
          <circle cx="185" cy="98" r="40" fill="${t.bg1}"/>
          <line x1="60" y1="200" x2="240" y2="200" stroke="${t.glow}" stroke-width="2" opacity="0.6"/>
          <polygon points="85,200 115,150 145,200" fill="${t.bg1}" opacity="0.7"/>
        `;
      case 'spark':
        return `
          <circle cx="150" cy="128" r="56" fill="${t.accent}" opacity="0.16"/>
          <path d="M150 66 L165 112 L212 128 L165 144 L150 190 L135 144 L88 128 L135 112 Z" fill="${t.accent}" opacity="0.86"/>
        `;
      case 'cubes':
        return `
          <polygon points="150,70 198,98 150,126 102,98" fill="${t.accent}" opacity="0.82"/>
          <polygon points="102,98 150,126 150,180 102,152" fill="${t.accent}" opacity="0.45"/>
          <polygon points="198,98 150,126 150,180 198,152" fill="${t.glow}" opacity="0.58"/>
        `;
      case 'crown':
        return `
          <circle cx="150" cy="130" r="56" fill="${t.accent}" opacity="0.15"/>
          <path d="M96 164 L108 106 L134 134 L150 92 L166 134 L192 106 L204 164 Z" fill="${t.accent}" opacity="0.86"/>
          <rect x="96" y="170" width="108" height="10" rx="5" fill="${t.accent}" opacity="0.65"/>
        `;
      case 'cup':
      default:
        return `
          <path d="M126 96 Q134 78 126 64 M152 94 Q160 76 152 62 M176 96 Q184 78 176 64"
            stroke="${t.accent}" stroke-width="4" stroke-linecap="round" fill="none" opacity="0.7"/>
          <rect x="104" y="112" width="90" height="68" rx="14" fill="${t.accent}" opacity="0.85"/>
          <path d="M194 124 C216 124 216 162 194 162" stroke="${t.accent}" stroke-width="8" fill="none" opacity="0.85"/>
          <rect x="92" y="186" width="116" height="8" rx="4" fill="${t.accent}" opacity="0.55"/>
        `;
    }
  }

  function renderCoverArt(book, size = 'card') {
    const themeKey = THEMES[book.cover_theme] ? book.cover_theme : 'emerald';
    const t = THEMES[themeKey];
    const uid = `g_${themeKey}_${book.book_id || 'preview'}_${size}`;
    const title = escapeHtml(book.title || 'ชื่อหนังสือ');
    const author = escapeHtml(book.author || 'ผู้แต่ง');
    const category = escapeHtml(book.category || 'หมวดหมู่');

    return `
      <svg class="wt-cover-svg" viewBox="0 0 300 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${title}">
        <defs>
          <linearGradient id="${uid}" x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stop-color="${t.bg1}" />
            <stop offset="100%" stop-color="${t.bg2}" />
          </linearGradient>
          <linearGradient id="${uid}_fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="45%" stop-color="#000000" stop-opacity="0" />
            <stop offset="100%" stop-color="#000000" stop-opacity="0.78" />
          </linearGradient>
        </defs>
        <rect width="300" height="400" fill="url(#${uid})" />
        <circle cx="255" cy="52" r="95" fill="${t.glow}" opacity="0.16" />
        <circle cx="38" cy="315" r="85" fill="${t.accent}" opacity="0.1" />
        ${motifSvg(t.motif, t)}
        <rect width="300" height="400" fill="url(#${uid}_fade)" />
        <text x="20" y="302" fill="${t.accent}" font-size="14" font-weight="700" font-family="Noto Sans Thai, sans-serif" opacity="0.95">${category}</text>
        <foreignObject x="20" y="310" width="260" height="58">
          <div xmlns="http://www.w3.org/1999/xhtml" style="color:#ffffff;font-family:'Noto Sans Thai',sans-serif;font-weight:800;font-size:19px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">
            ${title}
          </div>
        </foreignObject>
        <text x="20" y="382" fill="#E5E7EB" font-size="13" font-weight="500" font-family="Noto Sans Thai, sans-serif">${author}</text>
      </svg>
    `;
  }

  return {
    THEMES,
    renderCoverArt,
  };
})();
