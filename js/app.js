/* Catálogo + selector de episodios + precios + incompletas */
(async function () {
  let items = [];
  const state = { category: 'all', search: '', genre: '', dubbing: '', tag: '' };

  try {
    const res = await fetch('catalog.json');
    const data = await res.json();
    items = data.items || [];
  } catch (e) {
    console.error('Error cargando catalog.json', e);
    items = [];
  }

  const genres = [...new Set(items.map(i => i.genre).filter(Boolean))].sort();
  const dubbings = [...new Set(items.map(i => i.dubbing).filter(Boolean))].sort();
  const genreSel = document.getElementById('filter-genre');
  const dubSel = document.getElementById('filter-dubbing');
  genres.forEach(g => {
    const o = document.createElement('option'); o.value = o.textContent = g; genreSel.appendChild(o);
  });
  dubbings.forEach(d => {
    const o = document.createElement('option'); o.value = o.textContent = d; dubSel.appendChild(o);
  });

  document.getElementById('search').addEventListener('input', e => { state.search = e.target.value; render(); });
  document.querySelectorAll('#category-chips .chip').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#category-chips .chip').forEach(b => b.classList.remove('active'));
      btn.classList.add('active'); state.category = btn.dataset.cat; render();
    });
  });
  genreSel.addEventListener('change', e => { state.genre = e.target.value; render(); });
  dubSel.addEventListener('change', e => { state.dubbing = e.target.value; render(); });
  
  document.querySelectorAll('.chip-tag').forEach(btn => {
    btn.addEventListener('click', () => {
      const was = btn.classList.contains('active');
      document.querySelectorAll('.chip-tag').forEach(b => b.classList.remove('active'));
      if (!was) { btn.classList.add('active'); state.tag = btn.dataset.tag; }
      else state.tag = '';
      render();
    });
  });

  function filterItems() {
    return items.filter(i => {
      if (state.category !== 'all' && i.category !== state.category) return false;
      if (state.search && !i.title.toLowerCase().includes(state.search.toLowerCase())) return false;
      if (state.genre && i.genre !== state.genre) return false;
      if (state.dubbing && i.dubbing !== state.dubbing) return false;
      
      if (state.tag) {
        if (state.tag === 'Incompletas') {
          if (i.completa !== false) return false;
        } else if (state.tag === 'Completas') {
          if (i.completa === false) return false;
        } else if (!(i.tags || []).includes(state.tag)) {
          return false;
        }
      }
      return true;
    });
  }

  function cardHTML(item) {
    const inCart = Cart.has(item.id);
    const badges = [];
    if ((item.tags || []).includes('Novedades')) badges.push('<span class="tag tag-new">Nuevo</span>');
    if ((item.tags || []).includes('Recomendados')) badges.push('<span class="tag tag-top">Top</span>');
    if (item.completa === false) badges.push('<span class="tag tag-incomplete">Incompleta</span>');
    
    const isSeries = item.category === 'series' || item.category === 'shows';
    const totalEps = getTotalEpisodes(item);
    const showPicker = isSeries && totalEps > 0;
    return `
      <article class="card" data-open="${esc(item.id)}">
        <div class="card-cover">
          <img src="${esc(item.cover)}" alt="${esc(item.title)}" loading="lazy"
               onerror="this.src='${COVER_FALLBACK}'">
          <div class="card-tags">${badges.join('')}</div>
          <span class="stock ${item.stock ? 'in' : 'out'}">${item.stock ? 'Disponible' : 'Agotado'}</span>
          <button class="btn-add ${inCart ? 'in-cart' : ''}"
                  data-add="${esc(item.id)}" data-picker="${showPicker ? '1' : '0'}"
                  aria-label="Añadir ${esc(item.title)}"
                  ${inCart || !item.stock ? 'disabled' : ''}>
            ${inCart ? '✓' : '+'}
          </button>
        </div>
        <div class="card-body">
          <h3 class="card-title">${esc(item.title)}</h3>
          <p class="card-meta">${esc(item.genre)} · ${esc(item.dubbing)}</p>
          <p class="card-price">${formatGB(item.sizeGB)} · ${priceCUP(item.sizeGB)} CUP</p>
        </div>
      </article>
    `;
  }

  function render() {
    const grid = document.getElementById('catalog-grid');
    const emptyMsg = document.getElementById('empty-msg');
    const filtered = filterItems();
    if (filtered.length === 0) {
      grid.innerHTML = ''; emptyMsg.hidden = false; return;
    }
    emptyMsg.hidden = true;
    grid.innerHTML = filtered.map(cardHTML).join('');

    grid.querySelectorAll('[data-open]').forEach(el => {
      el.addEventListener('click', () => openModal(el.dataset.open));
    });
    grid.querySelectorAll('[data-add]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = items.find(i => i.id === btn.dataset.add);
        if (!item) return;
        if (btn.dataset.picker === '1') {
          openModal(item.id);
        } else {
          Cart.add(item); render();
        }
      });
    });
  }

  function buildEpisodePickerHTML(item) {
    const seasons = getSeasonsData(item);
    const epSize = getEpisodeSize(item);
    if (seasons.length === 0) return '';

    return `
      <div class="episode-picker">
        <div class="episode-picker-header">
          <span>Selecciona capítulos</span>
          <button type="button" id="ep-select-all" class="season-select-all" style="color:var(--brand);font-weight:600;">
            Todo / Nada
          </button>
        </div>
        ${seasons.map(s => `
          <div class="season">
            <div class="season-header">
              <button type="button" class="season-toggle" data-season="${s.number}">
                <span class="season-arrow">▶</span>
                Temporada ${s.number}
                <span class="season-count">(${s.episodes} capítulos)</span>
              </button>
              <button type="button" class="season-select-all" data-season="${s.number}">Todo</button>
            </div>
            <div class="episode-list" data-season-list="${s.number}" hidden>
              ${(s.episodeNumbers || Array.from({ length: s.episodes }, (_, i) => i + 1)).map(epNum => `
                <label class="episode-item">
                  <input type="checkbox" data-season="${s.number}" data-episode="${epNum}">
                  <span>Cap. ${epNum}</span>
                  <span class="episode-size">${formatGB(epSize)}</span>
                </label>
              `).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function bindEpisodePicker(item, closeModal) {
    const epSize = getEpisodeSize(item);
    const epCountEl = document.getElementById('ep-count');
    const epSizeEl = document.getElementById('ep-size');
    const epPriceEl = document.getElementById('ep-price');
    const hint = document.getElementById('ep-hint');
    const addBtn = document.getElementById('modal-add');

    function updateTotal() {
      const selected = document.querySelectorAll('input[data-season]:checked');
      const count = selected.length;
      const size = count * epSize;
      const price = priceCUP(size);
      if (epCountEl) epCountEl.textContent = count;
      if (epSizeEl) epSizeEl.textContent = formatGB(size);
      if (epPriceEl) epPriceEl.textContent = price + ' CUP';
      if (addBtn) addBtn.disabled = count === 0;
      if (hint) hint.style.display = count === 0 ? 'block' : 'none';
    }

    document.querySelectorAll('.season-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const list = document.querySelector(`[data-season-list="${btn.dataset.season}"]`);
        const isHidden = list.hidden;
        list.hidden = !isHidden;
        btn.classList.toggle('open', isHidden);
      });
    });

    document.querySelectorAll('.season-select-all[data-season]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const season = btn.dataset.season;
        const cbs = document.querySelectorAll(`input[data-season="${season}"]`);
        const allChecked = Array.from(cbs).every(c => c.checked);
        cbs.forEach(c => { c.checked = !allChecked; });
        updateTotal();
      });
    });

    document.getElementById('ep-select-all')?.addEventListener('click', () => {
      const cbs = document.querySelectorAll('input[data-season]');
      const allChecked = Array.from(cbs).every(c => c.checked);
      cbs.forEach(c => { c.checked = !allChecked; });
      updateTotal();
    });

    document.querySelectorAll('input[data-season]').forEach(cb => {
      cb.addEventListener('change', updateTotal);
    });

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        const selection = {};
        document.querySelectorAll('input[data-season]:checked').forEach(cb => {
          const s = cb.dataset.season;
          if (!selection[s]) selection[s] = [];
          selection[s].push(Number(cb.dataset.episode));
        });
        addSeriesToCart(item, selection);
        closeModal();
        render();
      });
    }
    updateTotal();
  }

  function addSeriesToCart(item, selection) {
    const totalEps = getTotalEpisodes(item);
    let selectedCount = 0;
    Object.values(selection).forEach(arr => { selectedCount += arr.length; });
    if (selectedCount === 0) return;

    if (selectedCount === totalEps) {
      Cart.add(item);
    } else {
      Cart.add({
        ...item,
        cartType: 'partial',
        selectedEpisodes: selection,
        _cartSizeGB: getSelectionSize(item, selection)
      });
    }
  }

  function openModal(id) {
    const item = items.find(i => i.id === id);
    if (!item) return;

    const isSeries = item.category === 'series' || item.category === 'shows';
    const totalEps = getTotalEpisodes(item);
    const showPicker = isSeries && totalEps > 0;
    const inCart = Cart.has(item.id);

    const modal = document.getElementById('modal');
    const content = document.getElementById('modal-content');

    const footerHTML = `
      <div class="modal-footer">
        ${showPicker ? `
          <div class="episode-total">
            <span>Seleccionados: <strong id="ep-count">0</strong> caps · <strong id="ep-size">0 GB</strong></span>
            <strong id="ep-price" class="price-tag">0 CUP</strong>
          </div>
          <p class="hint-text" id="ep-hint">Marca al menos un capítulo para añadir.</p>
        ` : ''}
        <div class="modal-actions">
          ${showPicker
            ? `<button class="btn-primary" id="modal-add" disabled>+ Añadir selección</button>`
            : `<button class="btn-primary" id="modal-add" ${inCart || !item.stock ? 'disabled' : ''}>
                 ${inCart ? '✓ En la cesta' : '+ Añadir a la cesta'}
               </button>`
          }
          <span class="stock-text ${item.stock ? 'in' : 'out'}">● ${item.stock ? 'Disponible' : 'Agotado'}</span>
        </div>
      </div>
    `;

    content.innerHTML = `
      <button class="modal-close" id="modal-close" aria-label="Cerrar">✕</button>
      <div class="modal-grid">
        <img class="modal-cover" src="${esc(item.cover)}" alt="${esc(item.title)}"
             onerror="this.src='${COVER_FALLBACK}'">
        <div class="modal-info">
          <div class="modal-info-scroll">
            <p class="modal-cat">${esc(item.category)}</p>
            <h2 class="modal-title">${esc(item.title)}</h2>
            <div class="modal-chips">
              <span class="chip-static">${esc(item.genre)}</span>
              <span class="chip-static">${esc(item.dubbing)}</span>
              <span class="chip-static">${formatGB(item.sizeGB)}</span>
              <span class="chip-static">${esc(item.status)}</span>
              <span class="chip-static" style="color:${item.completa === false ? '#f59e0b' : '#10b981'}; font-weight:700;">
                ${item.completa === false ? '⚠️ Incompleta' : '✅ Completa'}
              </span>
              <span class="chip-static" style="color:var(--brand);font-weight:700;">
                ${priceCUP(item.sizeGB)} CUP ${showPicker ? '(completa)' : ''}
              </span>
            </div>
            ${item.synopsis ? `<p class="modal-synopsis">${esc(item.synopsis)}</p>` : ''}
            ${showPicker
              ? `<p class="modal-detail">📺 ${item.seasons} temporadas · 🎬 ${totalEps} capítulos · ${formatGB(getEpisodeSize(item))}/cap</p>`
              : ''}
            ${showPicker ? buildEpisodePickerHTML(item) : ''}
          </div>
          ${footerHTML}
        </div>
      </div>
    `;

    modal.hidden = false;
    document.body.style.overflow = 'hidden';

    document.getElementById('modal-close').addEventListener('click', closeModal);
    modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

    if (showPicker) {
      bindEpisodePicker(item, closeModal);
    } else {
      document.getElementById('modal-add')?.addEventListener('click', () => {
        Cart.add(item); closeModal(); render();
      });
    }
  }

  function closeModal() { document.getElementById('modal').hidden = true; document.body.style.overflow = ''; }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

  render();
})();