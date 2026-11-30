/* Panel de administración — Flask (local) y GitHub Pages (estático) */
const ADMIN_PASSWORD = 'b0n14t0'; // ⚠️ CAMBIA ESTA CONTRASEÑA
const KEY = 'mediabox_catalog_v1';

let items = [];
let editingId = null;
let serverMode = false;

async function checkServerMode() {
  try {
    const res = await fetch('api/ping');
    if (res.ok) {
      const data = await res.json();
      serverMode = data.mode === 'flask';
    } else serverMode = false;
  } catch { serverMode = false; }
  updateModeBadge();
  return serverMode;
}

function updateModeBadge() {
  const badge = document.getElementById('mode-badge');
  const hint = document.getElementById('upload-hint');
  if (!badge) return;
  if (serverMode) {
    badge.textContent = '🔌 Modo servidor: guardado directo y subida de imágenes';
    badge.className = 'mode-badge server';
    if (hint) hint.textContent = 'Formatos: JPG, PNG, WEBP, GIF. Máx 4 MB. Se guardan en images/.';
  } else {
    badge.textContent = '📥 Modo estático: descarga catalog.json y súbelo a GitHub';
    badge.className = 'mode-badge static';
    if (hint) hint.textContent = 'Formatos: JPG, PNG, WEBP, GIF. En modo estático se guardan como base64 dentro de catalog.json.';
  }
}

async function loadCatalog() {
  const local = localStorage.getItem(KEY);
  if (local) {
    try { items = JSON.parse(local); return; } catch {}
  }
  try {
    const res = await fetch('catalog.json');
    const data = await res.json();
    items = data.items || [];
  } catch { items = []; }
}

async function persistToServer() {
  if (!serverMode) return false;
  try {
    const res = await fetch('api/save-catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items })
    });
    return res.ok;
  } catch { return false; }
}

function setSaveStatus(message, type) {
  const el = document.getElementById('save-status');
  if (!el) return;
  el.textContent = message;
  el.className = 'save-status show ' + (type || '');
}

async function saveCatalog() {
  localStorage.setItem(KEY, JSON.stringify(items));
  renderList();
  const ok = await persistToServer();
  if (ok) setSaveStatus('✅ Guardado en catalog.json.', 'ok');
  else if (serverMode) setSaveStatus('⚠️ Guardado localmente, pero no se pudo escribir en catalog.json.', 'error');
  else setSaveStatus('💾 Guardado en este navegador. Usa "Descargar catalog.json".', 'local');
}

function renderList() {
  const list = document.getElementById('admin-list');
  if (!list) return;
  document.getElementById('admin-count').textContent = items.length;
  if (items.length === 0) {
    list.innerHTML = '<li style="color:var(--text2); font-size:14px; padding:16px 0;">No hay ítems.</li>';
    return;
  }
  list.innerHTML = items.map(i => `
    <li class="admin-item">
      <img src="${esc(i.cover)}" alt="" onerror="this.style.display='none'">
      <div class="admin-item-info">
        <div class="admin-item-title">${esc(i.title)} ${i.completa === false ? '⚠️' : ''}</div>
        <div class="admin-item-sub">${esc(i.category)} · ${formatGB(i.sizeGB)} · ${priceCUP(i.sizeGB)} CUP</div>
      </div>
      <button type="button" class="btn-icon" data-edit="${esc(i.id)}">✏️</button>
      <button type="button" class="btn-icon" data-del="${esc(i.id)}">🗑️</button>
    </li>
  `).join('');
  list.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => editItem(b.dataset.edit)));
  list.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
    if (confirm('¿Eliminar este ítem?')) {
      items = items.filter(i => i.id !== b.dataset.del);
      await saveCatalog();
    }
  }));
}

function toggleSeriesFields() {
  const cat = document.getElementById('f-category').value;
  const sf = document.getElementById('series-fields');
  sf.style.visibility = cat === 'series' ? 'visible' : 'hidden';
}

function updatePricePreview() {
  const sizeGB = Number(document.getElementById('f-size').value) || 0;
  const cat = document.getElementById('f-category').value;
  const seasons = Number(document.getElementById('f-seasons').value) || 0;
  const episodes = Number(document.getElementById('f-episodes').value) || 0;
  const el = document.getElementById('price-preview');

  let html = `💾 <strong>${formatGB(sizeGB)}</strong> · 💰 <strong>${priceCUP(sizeGB)} CUP</strong>`;
  if (cat === 'series' && episodes > 0) {
    const perEp = sizeGB / episodes;
    html += ` · 📺 ${seasons} temp · 🎬 ${episodes} caps · <strong>${formatGB(perEp)}</strong>/cap`;
  }
  el.innerHTML = html;
}

function updateCoverPreview() {
  const url = document.getElementById('f-cover').value.trim();
  const preview = document.getElementById('cover-preview');
  if (!preview) return;
  if (url) { preview.src = url; preview.style.opacity = '1'; }
  else { preview.src = ''; preview.style.opacity = '0.3'; }
}

async function handleImageUpload(file) {
  if (!file) return;
  if (file.size > 4 * 1024 * 1024) {
    alert('La imagen supera 4 MB. Redúcela antes de subirla.');
    return;
  }
  if (serverMode) {
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('api/upload-image', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.ok) {
        document.getElementById('f-cover').value = data.url;
        updateCoverPreview();
        setSaveStatus('📷 Imagen subida a images/' + data.url.split('/').pop(), 'ok');
        return;
      } else { alert(data.error || 'Error subiendo imagen'); return; }
    } catch (e) { alert('Error de red al subir imagen'); return; }
  }

  if (file.size > 512 * 1024) {
    if (!confirm(`La imagen pesa ${(file.size / 1024).toFixed(0)} KB. En modo estático se embebe como base64. ¿Continuar?`)) {
      return;
    }
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    document.getElementById('f-cover').value = e.target.result;
    updateCoverPreview();
    setSaveStatus('📷 Imagen cargada como base64.', 'local');
  };
  reader.readAsDataURL(file);
}

function resetForm() {
  editingId = null;
  document.getElementById('admin-form').reset();
  document.getElementById('admin-form-title').textContent = 'Nuevo ítem';
  document.getElementById('admin-cancel').hidden = true;
  document.getElementById('f-stock').checked = true;
  document.getElementById('f-completa').checked = true;
  updateCoverPreview();
  updatePricePreview();
  toggleSeriesFields();
}

function editItem(id) {
  const item = items.find(i => i.id === id);
  if (!item) return;
  editingId = id;
  document.getElementById('f-title').value = item.title || '';
  document.getElementById('f-category').value = item.category || 'series';
  document.getElementById('f-genre').value = item.genre || '';
  document.getElementById('f-dubbing').value = item.dubbing || 'Latino';
  document.getElementById('f-size').value = item.sizeGB || 0;
  document.getElementById('f-seasons').value = item.seasons || '';
  document.getElementById('f-episodes').value = item.episodes || '';
  document.getElementById('f-status').value = item.status || 'En emisión';
  document.getElementById('f-synopsis').value = item.synopsis || '';
  document.getElementById('f-cover').value = item.cover || '';
  document.getElementById('f-stock').checked = item.stock !== false;
  document.getElementById('f-completa').checked = item.completa !== false;
  document.getElementById('f-tag-novedades').checked = (item.tags || []).includes('Novedades');
  document.getElementById('f-tag-recomendados').checked = (item.tags || []).includes('Recomendados');
  document.getElementById('admin-form-title').textContent = 'Editar ítem';
  document.getElementById('admin-cancel').hidden = false;
  updateCoverPreview();
  updatePricePreview();
  toggleSeriesFields();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function handleSubmit(e) {
  e.preventDefault();
  const tags = [];
  if (document.getElementById('f-tag-novedades').checked) tags.push('Novedades');
  if (document.getElementById('f-tag-recomendados').checked) tags.push('Recomendados');

  const payload = {
    id: editingId || (crypto.randomUUID ? crypto.randomUUID() : 'id_' + Date.now()),
    title: document.getElementById('f-title').value.trim(),
    category: document.getElementById('f-category').value,
    genre: document.getElementById('f-genre').value.trim(),
    dubbing: document.getElementById('f-dubbing').value,
    sizeGB: Number(document.getElementById('f-size').value) || 0,
    status: document.getElementById('f-status').value,
    synopsis: document.getElementById('f-synopsis').value.trim(),
    cover: document.getElementById('f-cover').value.trim(),
    stock: document.getElementById('f-stock').checked,
    completa: document.getElementById('f-completa').checked,
    tags
  };
  if (payload.category === 'series') {
    payload.seasons = Number(document.getElementById('f-seasons').value) || 0;
    payload.episodes = Number(document.getElementById('f-episodes').value) || 0;
  }

  if (editingId) items = items.map(i => i.id === editingId ? payload : i);
  else items.push(payload);

  await saveCatalog();
  resetForm();
}

function downloadJSON() {
  const blob = new Blob([JSON.stringify({ items }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'catalog.json';
  a.click();
  URL.revokeObjectURL(url);
  setSaveStatus('📥 Archivo descargado. Reemplaza catalog.json en tu repo de GitHub.', 'local');
}

function showAdmin() {
  document.getElementById('auth').hidden = true;
  document.getElementById('admin-app').hidden = false;
  renderList();
  updatePricePreview();
}

document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('auth-form').addEventListener('submit', e => {
    e.preventDefault();
    const pass = document.getElementById('auth-pass').value;
    if (pass === ADMIN_PASSWORD) {
      sessionStorage.setItem('admin_auth', '1');
      showAdmin();
    } else {
      document.getElementById('auth-error').hidden = false;
    }
  });

  await checkServerMode();
  await loadCatalog();

  if (sessionStorage.getItem('admin_auth') === '1') showAdmin();

  document.getElementById('admin-form').addEventListener('submit', handleSubmit);
  document.getElementById('f-category').addEventListener('change', () => { toggleSeriesFields(); updatePricePreview(); });
  document.getElementById('f-size').addEventListener('input', updatePricePreview);
  document.getElementById('f-seasons').addEventListener('input', updatePricePreview);
  document.getElementById('f-episodes').addEventListener('input', updatePricePreview);
  document.getElementById('f-cover').addEventListener('input', updateCoverPreview);
  document.getElementById('f-cover-file').addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (file) handleImageUpload(file);
    e.target.value = '';
  });
  document.getElementById('admin-cancel').addEventListener('click', resetForm);
  document.getElementById('admin-download').addEventListener('click', downloadJSON);
  document.getElementById('admin-reset').addEventListener('click', () => {
    if (confirm('¿Restaurar catálogo original? Se perderán tus cambios locales.')) {
      localStorage.removeItem(KEY);
      location.reload();
    }
  });

  toggleSeriesFields();
  updatePricePreview();
});
