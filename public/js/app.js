const $ = (id) => document.getElementById(id);

let isLoading = false; 
function drawGenres() {
  const side = $('genreMenuSidebar');
  if (!side) return;

  let html = '';
  for (const g of GENRES) {
    const name = escapeHtml(g);
    html += '<label class="form-check m-0" style="cursor:pointer">' +
      '<input class="form-check-input genre-cb mt-0" type="checkbox" value="' + name + '"> ' +
      '<span class="form-check-label small">' + name + '</span>' +
      '</label>';
  }
  side.innerHTML = html;
}

function collectParams() {
  const p = new URLSearchParams();
  document.querySelectorAll('.genre-cb:checked').forEach(cb => p.append('genre', cb.value));
  const q = $('searchInput').value.trim();
  if (q) p.set('search', q);
  const from = $('fFrom').value, to = $('fTo').value;
  if (from) p.set('from', from);
  if (to) p.set('to', to + ' 23:59:59');
  return p;
}

function makeCard(v) {
  let pills = '';
  if (v.genres) {
    v.genres.split(',').forEach(g => {
      g = g.trim();
      if (g) pills += '<span class="genre-pill">' + escapeHtml(g) + '</span> ';
    });
  }
  const img = v.thumbnail
    ? '<img src="' + escapeHtml(v.thumbnail) + '" alt="" loading="lazy" onerror="this.remove()">'
    : '';
  const date = new Date(v.uploaded_at).toLocaleDateString('uk-UA');
  const url = escapeHtml(v.url);
  return `
    <div class="col-sm-6 col-md-4 col-xl-3">
      <div class="video-card d-flex flex-column">
        <a href="${url}" target="_blank" rel="noopener" class="video-thumb${v.yt_id ? ' yt' : ''} text-decoration-none">${img}</a>
        <div class="d-flex justify-content-between align-items-start mb-2 gap-2">
          <div>${pills}</div>
          <span class="small text-secondary text-nowrap">${date}</span>
        </div>
        <h3 class="video-title h6 mb-2">${escapeHtml(v.title)}</h3>
        <p class="text-secondary small flex-grow-1 mb-2" style="font-size:.8rem;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">
          ${escapeHtml(v.description || '')}
        </p>
        <div class="d-flex justify-content-between align-items-center mt-auto">
          <span class="small text-secondary text-truncate" style="max-width:100px">👤 ${escapeHtml(v.author_name)}</span>
          <a href="${url}" target="_blank" rel="noopener" class="btn btn-accent btn-sm">Відкрити</a>
        </div>
      </div>
    </div>`;
}

function clearFilters() {
  document.querySelectorAll('.genre-cb').forEach(cb => cb.checked = false);
  $('fFrom').value = '';
  $('fTo').value = '';
  $('searchInput').value = '';
  loadVideos();
}

async function loadVideos() {
  if (isLoading) return;
  isLoading = true;

  const box = $('videos');
  box.innerHTML = '<div class="col-12 text-secondary py-5 text-center">Завантажую...</div>';

  try {
    const list = await api('/api/videos?' + collectParams());

    if (list.length === 0) {
      box.innerHTML = '<div class="col-12 text-center py-5"><div class="vap-card p-4 text-secondary">Нічого не знайшлось 🤷 спробуй змінити фільтри</div></div>';
      return;
    }

    box.innerHTML = list.map(makeCard).join('');
  } catch (e) {
    if (e.status === 401) {
      location.href = '/login.html';
      return;
    }
    console.error(e);
    box.innerHTML = '<div class="col-12 text-danger">' + escapeHtml(e.message) + '</div>';
  } finally {
    isLoading = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  drawGenres();

  $('applyBtn').addEventListener('click', loadVideos);
  $('resetBtn').addEventListener('click', clearFilters);
  $('searchInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') loadVideos();
  });

  loadVideos();
});