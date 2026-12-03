/* Catálogo + selector de episodios/partes + precios */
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

    const isParts = isMultiPartItem(item);
    const isEpisodes = isEpisodeItem(item);
    const showPicker = isParts || isEpisodes;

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

  // ------------------ Pickers HTML ------------------

  function buildEpisodesPickerHTML(item) {
    const seasons = getSeasonsData(item);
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
              ${(s.episodeNumbers || Array.from({ length: s.episodes }, (_, i) => i + 1)).map(epNum => {
                const size = getRealEpisodeSize(item, s.number, epNum);
                return `
                  <label class="episode-item">
                    <input type="checkbox" data-season="${s.number}" data-episode="${epNum}">
                    <span>Cap. ${epNum}</span>
                    <span class="episode-size">${formatGB(size)}</span>
                  </label>
                `;
              }).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function buildPartsPickerHTML(item) {
    const parts = getPartsData(item);
    if (parts.length === 0) return '';

    return `
      <div class="parts-picker">
        <div class="episode-picker-header">
          <span>Selecciona partes</span>
          <button type="button" id="ep-select-all" class="season-select-all" style="color:var(--brand);font-weight:600;">
            Todo / Nada
          </button>
        </div>
        <div class="parts-list">
          ${parts.map(p => `
            <label class="part-item">
              <input type="checkbox" data-season="1" data-episode="${p.index}">
              <span class="part-name">Part. ${p.index} — ${esc(p.name)}</span>
              <span class="part-size">${formatGB(p.sizeGB)}</span>
            </label>
          `).join('')}
        </div>
      </div>
    `;
  }

  // ------------------ Binders ------------------

  function bindAnyPicker(item, closeModal) {
    const picker = document.querySelector('.episode-picker, .parts-picker');
    if (!picker) return;

    const epCountEl = document.getElementById('ep-count');
    const epSizeEl = document.getElementById('ep-size');
    const epPriceEl = document.getElementById('ep-price');
    const hint = document.getElementById('ep-hint');
    const addBtn = document.getElementById('modal-add');

    function buildSelection() {
      const selection = {};
      picker.querySelectorAll('input[data-season]:checked').forEach(cb => {
        const s = cb.dataset.season;
        if (!selection[s]) selection[s] = [];
        selection[s].push(Number(cb.dataset.episode));
      });
      return selection;
    }

    function updateTotal() {
      const selected = picker.querySelectorAll('input[data-season]:checked');
      const count = selected.length;
      const selection = buildSelection();
      const size = getSelectionSize(item, selection);
      const price = priceCUP(size);
      if (epCountEl) epCountEl.textContent = count;
      if (epSizeEl) epSizeEl.textContent = formatGB(size);
      if (epPriceEl) epPriceEl.textContent = price + ' CUP';
      if (addBtn) addBtn.disabled = count === 0;
      if (hint) hint.style.display = count === 0 ? 'block' : 'none';
    }

    // Toggle de temporadas (solo si existen)
    picker.querySelectorAll('.season-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const list = picker.querySelector(`[data-season-list="${btn.dataset.season}"]`);
        if (!list) return;
        const isHidden = list.hidden;
        list.hidden = !isHidden;
        btn.classList.toggle('open', isHidden);
      });
    });

    // Botones "Todo" por temporada
    picker.querySelectorAll('.season-select-all[data-season]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const season = btn.dataset.season;
        const cbs = picker.querySelectorAll(`input[data-season="${season}"]`);
        const allChecked = Array.from(cbs).every(c => c.checked);
        cbs.forEach(c => { c.checked = !allChecked; });
        updateTotal();
      });
    });

    // Botón "Todo / Nada" global
    document.getElementById('ep-select-all')?.addEventListener('click', () => {
      const cbs = picker.querySelectorAll('input[data-season]');
      const allChecked = Array.from(cbs).every(c => c.checked);
      cbs.forEach(c => { c.checked = !allChecked; });
      updateTotal();
    });

    picker.querySelectorAll('input[data-season]').forEach(cb => {
      cb.addEventListener('change', updateTotal);
    });

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        const selection = buildSelection();
        addSelectionToCart(item, selection);
        closeModal();
        render();
      });
    }

    updateTotal();
  }

  // ------------------ Cart interaction ------------------

  function addSelectionToCart(item, selection) {
    let selectedCount = 0;
    Object.values(selection).forEach(arr => { selectedCount += arr.length; });
    if (selectedCount === 0) return;

    const totalUnits = isMultiPartItem(item)
      ? getPartsData(item).length
      : getTotalEpisodes(item);

    if (selectedCount === totalUnits) {
      Cart.add(item);
    } else {
      Cart.add({
        ...item,
        cartType: 'partial',
        selectedEpisodes: selection,
        _cartSizeGB: getSelectionSize(item, selection),
      });
    }
  }

  // ------------------ Modal ------------------

  function itemDetailLine(item) {
    if (isMultiPartItem(item)) {
      const parts = getPartsData(item);
      if (parts.length === 0) return '';
      const avg = getAvgPartSize(item);
      return `🎬 ${parts.length} parte${parts.length !== 1 ? 's' : ''} · ${formatGB(avg)}/part (promedio)`;
    }
    if (isEpisodeItem(item)) {
      const totalEps = getTotalEpisodes(item);
      const seasons = getSeasonsData(item).length;
      return `📺 ${seasons} temporada${seasons !== 1 ? 's' : ''} · 🎬 ${totalEps} capítulos · ${formatGB(getEpisodeSize(item))}/cap`;
    }
    return '';
  }

  function openModal(id) {
    const item = items.find(i => i.id === id);
    if (!item) return;

    const isParts = isMultiPartItem(item);
    const isEpisodes = isEpisodeItem(item);
    const showPicker = isParts || isEpisodes;
    const inCart = Cart.has(item.id);

    const modal = document.getElementById('modal');
    const content = document.getElementById('modal-content');

    const pickerHTML = isParts
      ? buildPartsPickerHTML(item)
      : (isEpisodes ? buildEpisodesPickerHTML(item) : '');

    const footerHTML = `
      <div class="modal-footer">
        ${showPicker ? `
          <div class="episode-total">
            <span>Seleccionados: <strong id="ep-count">0</strong> ${isParts ? 'partes' : 'caps'} · <strong id="ep-size">0 GB</strong></span>
            <strong id="ep-price" class="price-tag">0 CUP</strong>
          </div>
          <p class="hint-text" id="ep-hint">Marca al menos ${isParts ? 'una parte' : 'un capítulo'} para añadir.</p>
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

    const priceLabel = isParts
      ? `(todas las partes)`
      : (showPicker ? '(completa)' : '');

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
                ${priceCUP(item.sizeGB)} CUP ${priceLabel}
              </span>
            </div>
            ${item.synopsis ? `<p class="modal-synopsis">${esc(item.synopsis)}</p>` : ''}
            ${itemDetailLine(item) ? `<p class="modal-detail">${itemDetailLine(item)}</p>` : ''}
            ${pickerHTML}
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
      bindAnyPicker(item, closeModal);
    } else {
      document.getElementById('modal-add')?.addEventListener('click', () => {
        Cart.add(item); closeModal(); render();
      });
    }
  }

  function closeModal() {
    document.getElementById('modal').hidden = true;
    document.body.style.overflow = '';
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

  render();
})();