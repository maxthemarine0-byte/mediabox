/* Utilidades compartidas */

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

// Regla: si hay contenido pero no llega a 1 GB, se cobra como 1 GB
function getBillableGB(rawGB) {
  const g = Number(rawGB) || 0;
  if (g <= 0) return 0;
  return Math.max(1, Math.floor(g));
}

function formatGBFloor(gb) {
  const g = Number(gb) || 0;
  if (g <= 0) return '0 GB';
  return getBillableGB(g) + ' GB';
}

function formatBillableInfo(rawGB) {
  const g = Number(rawGB) || 0;
  if (g <= 0) return '0 GB';
  const billable = getBillableGB(g);
  const isMin = g < 1;
  return billable + ' GB' + (isMin ? ' (mín.)' : '');
}

function priceCUP(gb) {
  const g = Number(gb) || 0;
  if (g <= 0) return 0;
  return getBillableGB(g) * CUP_PER_GB;
}

// ------------------ Series y episodios ------------------

function getTotalEpisodes(item) {
  if (item.files && Array.isArray(item.files) && item.files.length > 0) {
    return item.files.length;
  }
  if (item.seasonsData && Array.isArray(item.seasonsData) && item.seasonsData.length > 0) {
    return item.seasonsData.reduce((s, x) => s + (Number(x.episodes) || 0), 0);
  }
  return Number(item.episodes) || 0;
}

function getSeasonsData(item) {
  if (item.files && Array.isArray(item.files) && item.files.length > 0) {
    const bySe = {};
    item.files.forEach(f => {
      const s = f.season || 1;
      if (!bySe[s]) bySe[s] = { number: s, episodes: 0, episodeNumbers: [] };
      bySe[s].episodes += 1;
      if (f.episode != null) bySe[s].episodeNumbers.push(f.episode);
    });
    Object.values(bySe).forEach(s => {
      s.episodeNumbers.sort((a, b) => a - b);
      if (s.episodeNumbers.length === 0) delete s.episodeNumbers;
    });
    return Object.values(bySe).sort((a, b) => a.number - b.number);
  }
  if (item.seasonsData && Array.isArray(item.seasonsData) && item.seasonsData.length > 0) {
    return item.seasonsData;
  }
  const seasons = Number(item.seasons) || 0;
  const totalEpisodes = Number(item.episodes) || 0;
  if (seasons === 0 || totalEpisodes === 0) return [];
  const base = Math.floor(totalEpisodes / seasons);
  const rem = totalEpisodes % seasons;
  const result = [];
  for (let i = 1; i <= seasons; i++) {
    result.push({ number: i, episodes: base + (i <= rem ? 1 : 0) });
  }
  return result;
}

function getEpisodeSize(item) {
  if (item.files && item.files.length > 0) {
    const total = item.files.reduce((s, f) => s + (Number(f.sizeGB) || 0), 0);
    return total / item.files.length;
  }
  const total = getTotalEpisodes(item);
  if (total === 0) return 0;
  return (Number(item.sizeGB) || 0) / total;
}

function getRealEpisodeSize(item, season, episode) {
  if (item.files) {
    const f = item.files.find(x => x.season === season && x.episode === episode);
    if (f) return Number(f.sizeGB) || 0;
  }
  return getEpisodeSize(item);
}

function getSelectionSize(item, selection) {
  if (!selection) return 0;

  if (item.files && item.files.length > 0) {
    let total = 0;
    Object.entries(selection).forEach(([seasonStr, eps]) => {
      const season = Number(seasonStr);
      (eps || []).forEach(ep => {
        const file = item.files.find(f =>
          (f.season === season && f.episode === ep) || (f.part === ep)
        );
        if (file) total += Number(file.sizeGB) || 0;
      });
    });
    return total;
  }

  const epSize = getEpisodeSize(item);
  let count = 0;
  Object.values(selection).forEach(arr => { count += (arr || []).length; });
  return count * epSize;
}

// ------------------ Películas multiparte ------------------

function isMultiPartItem(item) {
  if (item.multipart === true) return true;
  return item.category === 'peliculas' && item.files && item.files.length > 1;
}

function isSingleMovie(item) {
  return item.category === 'peliculas' && !isMultiPartItem(item);
}

function isEpisodeItem(item) {
  if (isMultiPartItem(item)) return false;
  if (!['series', 'novelas', 'shows'].includes(item.category)) return false;
  return getTotalEpisodes(item) > 0;
}

function getPartsData(item) {
  if (!item.files || item.files.length === 0) return [];
  return item.files
    .map((f, idx) => ({
      index: f.episode != null ? f.episode : (f.part != null ? f.part : idx + 1),
      name: f.name || '',
      sizeGB: Number(f.sizeGB) || 0,
    }))
    .sort((a, b) => a.index - b.index);
}

function getAvgPartSize(item) {
  const parts = getPartsData(item);
  if (parts.length === 0) return 0;
  const total = parts.reduce((s, p) => s + p.sizeGB, 0);
  return total / parts.length;
}

// ------------------ Formato de selección ------------------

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

function formatSelectionForItem(item, selection) {
  if (!selection) return '';
  if (isMultiPartItem(item)) {
    const parts = Object.values(selection).flat().sort((a, b) => a - b);
    if (parts.length === 0) return '';
    if (parts.length === 1) return `Part. ${parts[0]}`;
    const contiguous = parts.every((v, i) => i === 0 || v === parts[i - 1] + 1);
    if (contiguous) return `Parts. ${parts[0]}-${parts[parts.length - 1]}`;
    return `Parts. ${parts.join(', ')}`;
  }
  return formatSelection(selection);
}

// ------------------ Carrito ------------------

function getCartItemSize(cartItem) {
  if (cartItem._cartSizeGB != null) return Number(cartItem._cartSizeGB) || 0;
  return Number(cartItem.sizeGB) || 0;
}

const COVER_FALLBACK = 'https://placehold.co/400x600/171717/525252?text=Sin+Portada';
