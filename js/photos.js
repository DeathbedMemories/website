// ============================================================
// PHOTOS.JS
// Reads data/photos.json and builds the photo gallery grid AND the
// "which photo" dropdown in the print order form below it.
// Tap any photo to open a larger, watermarked version.
//
// LARGE VERSIONS: for a photo whose image is images/photography/foo.jpg,
// the viewer looks for images/photography/foo-large.jpg (the watermarked
// one). If that file isn't uploaded yet it quietly shows the normal photo.
// To add/remove a photo, edit data/photos.json — you do NOT need to
// touch this file or photography.html.
//
// IMAGE PROTECTION: this blocks right-click, drag-and-drop and the
// iPhone/iPad long-press "Save Image" menu. That stops casual saving,
// but nothing on a website can stop a screenshot or someone using their
// browser's developer tools — the watermark on the large version is the
// real deterrent.
// ============================================================
function escapeHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

document.addEventListener('DOMContentLoaded', () => {
  const gallery = document.getElementById('photo-gallery');
  const dropdown = document.getElementById('print-photo-choice');
  if (!gallery) return;

  // ---------- styles (injected so no CSS file edit is needed) ----------
  const style = document.createElement('style');
  style.textContent = `
#photo-gallery img{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;pointer-events:none;}
.photo-card{cursor:zoom-in;}
.photo-card:focus-visible{outline:3px solid var(--color-forest,#4A7C59);outline-offset:3px;}
.pl-lightbox{display:none;position:fixed;inset:0;z-index:1000;background:rgba(28,28,26,.95);flex-direction:column;align-items:center;justify-content:center;padding:1rem 3.5rem;}
.pl-lightbox.open{display:flex;}
.pl-figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:.9rem;max-width:100%;}
.pl-img{max-width:100%;max-height:72vh;width:auto;height:auto;object-fit:contain;border-radius:4px;pointer-events:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;transition:opacity .2s;}
.pl-img.loading{opacity:.35;}
.pl-cap{display:flex;flex-wrap:wrap;gap:.4rem 1rem;align-items:center;justify-content:center;color:var(--color-cream,#F5EDD6);text-align:center;}
.pl-title{font-family:var(--font-header,Georgia,serif);font-size:1.15rem;}
.pl-loc{font-size:.85rem;opacity:.7;}
.pl-order{background:var(--color-terracotta,#C85C38);color:#fff;border:none;border-radius:999px;padding:.55rem 1.1rem;font:inherit;font-size:.85rem;font-weight:600;cursor:pointer;}
.pl-close,.pl-nav{position:absolute;background:rgba(245,237,214,.14);color:var(--color-cream,#F5EDD6);border:none;border-radius:50%;width:44px;height:44px;font-size:1.7rem;line-height:1;cursor:pointer;display:grid;place-items:center;padding:0;}
.pl-close{top:1rem;right:1rem;}
.pl-prev{left:.6rem;top:50%;transform:translateY(-50%);}
.pl-next{right:.6rem;top:50%;transform:translateY(-50%);}
@media (max-width:600px){.pl-lightbox{padding:1rem .5rem 4.5rem;}.pl-nav{top:auto;bottom:1rem;transform:none;}.pl-prev{left:1rem;}.pl-next{right:1rem;}}
`;
  document.head.appendChild(style);

  // ---------- protection ----------
  const inProtected = (t) => !!(t && t.closest && (t.closest('#photo-gallery') || t.closest('.pl-lightbox')));
  document.addEventListener('contextmenu', (e) => { if (inProtected(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', (e) => { if (inProtected(e.target)) e.preventDefault(); });

  // ---------- lightbox ----------
  const mk = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    if (tag === 'button') n.setAttribute('type', 'button');
    return n;
  };
  const box = mk('div', 'pl-lightbox');
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Photo viewer');
  const closeBtn = mk('button', 'pl-close', '×'); closeBtn.setAttribute('aria-label', 'Close');
  const prevBtn = mk('button', 'pl-nav pl-prev', '‹'); prevBtn.setAttribute('aria-label', 'Previous photo');
  const nextBtn = mk('button', 'pl-nav pl-next', '›'); nextBtn.setAttribute('aria-label', 'Next photo');
  const fig = mk('figure', 'pl-figure');
  const img = mk('img', 'pl-img'); img.setAttribute('draggable', 'false');
  const cap = mk('figcaption', 'pl-cap');
  const titleEl = mk('span', 'pl-title'), locEl = mk('span', 'pl-loc');
  const orderBtn = mk('button', 'pl-order', 'Order a print of this photo');
  cap.appendChild(titleEl); cap.appendChild(locEl); cap.appendChild(orderBtn);
  fig.appendChild(img); fig.appendChild(cap);
  [closeBtn, prevBtn, fig, nextBtn].forEach(n => box.appendChild(n));
  document.body.appendChild(box);

  let photos = [], current = -1, lastFocus = null, touchX = null;
  const largeSrc = (p) => p.large || String(p.image).replace(/(\.jpe?g)$/i, '-large$1');

  function show(i) {
    current = (i + photos.length) % photos.length;
    const p = photos[current];
    img.classList.add('loading');
    img.alt = p.title + (p.location ? ' — ' + p.location : '');
    img.onload = () => img.classList.remove('loading');
    img.onerror = () => {                       // large file not uploaded yet → fall back to the normal photo
      if (img.getAttribute('src') !== p.image) img.src = p.image;
      else img.classList.remove('loading');
    };
    img.src = largeSrc(p);
    titleEl.textContent = p.title;
    locEl.textContent = p.location || '';
    if (typeof Image !== 'undefined') {         // quietly load the neighbours so next/prev feel instant
      [1, -1].forEach(d => { const pre = new Image(); pre.src = largeSrc(photos[(current + d + photos.length) % photos.length]); });
    }
  }
  function openBox(i) {
    lastFocus = document.activeElement;
    show(i);
    box.classList.add('open');
    document.body.style.overflow = 'hidden';
    closeBtn.focus();
  }
  function closeBox() {
    box.classList.remove('open');
    document.body.style.overflow = '';
    img.onerror = null; img.onload = null;
    img.removeAttribute('src');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  closeBtn.addEventListener('click', closeBox);
  prevBtn.addEventListener('click', () => show(current - 1));
  nextBtn.addEventListener('click', () => show(current + 1));
  box.addEventListener('click', (e) => { if (e.target === box) closeBox(); });
  box.addEventListener('touchstart', (e) => { touchX = e.changedTouches ? e.changedTouches[0].clientX : null; }, { passive: true });
  box.addEventListener('touchend', (e) => {
    if (touchX === null || !e.changedTouches) return;
    const dx = e.changedTouches[0].clientX - touchX; touchX = null;
    if (Math.abs(dx) > 60) show(current + (dx < 0 ? 1 : -1));
  });
  document.addEventListener('keydown', (e) => {
    if (!box.classList.contains('open')) return;
    if (e.key === 'Escape') closeBox();
    else if (e.key === 'ArrowLeft') show(current - 1);
    else if (e.key === 'ArrowRight') show(current + 1);
  });
  orderBtn.addEventListener('click', () => {      // jump to the order form with this photo already chosen
    const p = photos[current];
    closeBox();
    if (dropdown) {
      dropdown.value = p.title;
      const target = (dropdown.closest && dropdown.closest('form')) || dropdown;
      if (target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });

  // ---------- gallery ----------
  fetch('data/photos.json')
    .then(res => res.json())
    .then(list => {
      photos = list;
      if (photos.length === 0) {
        gallery.innerHTML = '<p>No photos uploaded yet.</p>';
        return;
      }
      photos.forEach((photo, i) => {
        const card = document.createElement('div');
        card.className = 'card photo-card';
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', 'View larger: ' + photo.title);
        card.innerHTML = `
          <img class="product-image" src="${escapeHtml(photo.image)}" alt="${escapeHtml(photo.title)}${photo.location ? ' — ' + escapeHtml(photo.location) : ''}" draggable="false">
          <h3>${escapeHtml(photo.title)}</h3>
          <p>${escapeHtml(photo.location)}</p>
        `;
        card.addEventListener('click', () => openBox(i));
        card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBox(i); } });
        gallery.appendChild(card);

        if (dropdown) {
          const opt = document.createElement('option');
          opt.value = photo.title;
          opt.textContent = photo.title;
          dropdown.appendChild(opt);
        }
      });
    })
    .catch(() => {
      gallery.innerHTML = '<p>Couldn\'t load photos right now.</p>';
    });
});
