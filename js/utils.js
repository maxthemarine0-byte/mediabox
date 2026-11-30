/* Utilidades compartidas entre todas las páginas */

// Precio por GB en CUP (el redondeo se hace hacia abajo al total)
const CUP_PER_GB = 10;

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function formatGB(gb) {
  const n = Number(gb) || 0;
  if (n === Math.floor(n)) return n + ' GB';
  return n.toFixed(2) + ' GB';
}

function formatGBFloor(gb) {
  return Math.floor(Number(gb) || 0) + ' GB';
}

// Precio según regla: floor(GB) * 5 CUP
function priceCUP(gb) {
  return Math.floor(Number(gb) || 0) * CUP_PER_GB;
}

// Cantidad total de episodios (usa seasonsData si está; si no, 'episodes')
function getTotalEpisodes(item) {
  if (item.seasonsData && Array.isArray(item.seasonsData) && item.seasonsData.length > 0) {
    return item.seasonsData.reduce((s, x) => s + (Number(x.episodes) || 0), 0);
  }
  return Number(item.episodes) || 0;
}

// Distribución de episodios por temporada
// Si el item trae seasonsData, la usa. Si no, reparte los episodios
// equitativamente entre las temporadas (las primeras reciben el sobrante).
function getSeasonsData(item) {
  if (item.seasonsData && Array.isArray(item.seasonsData) && item.seasonsData.length > 0) {
    return item.seasonsData;
  }
  const seasons = Number(item.seasons) || 0;
  const totalEpisodes = Number(item.episodes) || 0;
  if (seasons === 0 || totalEpisodes === 0) return [];

  const base = Math.floor(totalEpisodes / seasons);
  const remainder = totalEpisodes % seasons;
  const result = [];
  for (let i = 1; i <= seasons; i++) {
    result.push({ number: i, episodes: base + (i <= remainder ? 1 : 0) });
  }
  return result;
}

// Tamaño uniforme por capítulo (sizeGB total / total episodios)
function getEpisodeSize(item) {
  const total = getTotalEpisodes(item);
  if (total === 0) return 0;
  return (Number(item.sizeGB) || 0) / total;
}

// Tamaño de una selección { "1": [1,2,3], "2": [1,2] }
function getSelectionSize(item, selection) {
  const epSize = getEpisodeSize(item);
  let count = 0;
  Object.values(selection || {}).forEach(arr => { count += (arr || []).length; });
  return count * epSize;
}

// Tamaño en la cesta: si es parcial, usa _cartSizeGB; si no, sizeGB
function getCartItemSize(cartItem) {
  if (cartItem._cartSizeGB != null) return Number(cartItem._cartSizeGB) || 0;
  return Number(cartItem.sizeGB) || 0;
}

// Formato compacto de selección: "T1: E1-3 · T2: E1,3"
function formatSelection(selection) {
  if (!selection) return '';
  return Object.entries(selection)
    .filter(([, eps]) => eps && eps.length > 0)
    .map(([season, eps]) => {
      const sorted = [...eps].sort((a, b) => a - b);
      if (sorted.length === 1) return `T${season}: E${sorted[0]}`;
      const contiguous = sorted.every((v, i) => i === 0 || v === sorted[i - 1] + 1);
      if (contiguous) return `T${season}: E${sorted[0]}-${sorted[sorted.length - 1]}`;
      return `T${season}: E${sorted.join(',')}`;
    })
    .join(' · ');
}

// Fallback de imagen
const COVER_FALLBACK = 'https://placehold.co/400x600/171717/525252?text=Sin+Portada';
