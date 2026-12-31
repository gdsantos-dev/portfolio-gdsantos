import { profile } from '../data/profiles.js';

const app = document.querySelector('#app');

const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[ch]);

function safeUrl(value) {
  if (!value) return '';
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch { return ''; }
}

const icons = {
  external: '<path d="M8 5h11v11M19 5 5 19"/>',
  share: '<path d="M12 16V3m0 0L8 7m4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  // Ícones Lucide, exceto a marca Órbita.
  waypoints: '<circle cx="12" cy="4.5" r="2.5"/><path d="m10.2 6.3-3.9 3.9"/><circle cx="4.5" cy="12" r="2.5"/><path d="M7 12h10"/><circle cx="19.5" cy="12" r="2.5"/><path d="m13.8 17.7 3.9-3.9"/><circle cx="12" cy="19.5" r="2.5"/>',
  github: '<path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/>' ,
  instagram: '<rect width="20" height="20" x="2" y="2" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
  linkedin: '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6"/><rect width="4" height="12" x="2" y="9"/><circle cx="4" cy="4" r="2"/>',
  // Marca Órbita 08, vetor original.
  portfolio: '<path d="M117 39c-20-3-34 1-46 14-10 11-20 16-29 13-8-3-9-11-3-17 7-8 21-11 33-7l17-17c-18-10-47-9-65 5C8 42 8 63 19 76c13 15 35 15 54-1-11 18-33 27-55 23l18 15c34 4 65-18 73-47l8-27Z" fill-rule="evenodd" fill="currentColor" stroke="none"/>',
};

function icon(name, size = 22) {
  const portfolio = name === 'portfolio';
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${portfolio ? 128 : 24} ${portfolio ? 128 : 24}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${portfolio ? 2.6 : name === 'waypoints' ? 2 : 1.8}" stroke-linecap="round" stroke-linejoin="round">${icons[name] || icons.external}</svg>`;
}

function renderLink(link, i) {
  const url = safeUrl(link.url);
  const featured = i === 0;
  const className = featured ? 'link-card link-featured' : 'link-card';
  return `<div class="${className}">
    <a class="link-target" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir ${escapeHtml(link.title)} em nova aba">
      ${featured ? `<span class="feature-type">${icon(link.icon, 30)}</span>` : `<span class="link-symbol">${icon(link.icon, 25)}</span>`}
      <span class="link-label"><span class="link-title">${escapeHtml(link.title)}</span></span>
    </a>
    <button type="button" class="link-share" data-share-link="${i}" aria-label="Compartilhar ${escapeHtml(link.title)}" title="Compartilhar ${escapeHtml(link.title)}">${icon('waypoints', 23)}</button>
  </div>`;
}

function setupLinkHighlight(nav) {
  const row = nav.querySelector('.link-featured');
  if (!row) return;
  const update = () => {
    nav.style.setProperty('--highlight-y', `${row.offsetTop}px`);
    nav.style.setProperty('--highlight-h', `${row.offsetHeight}px`);
  };
  window.addEventListener('resize', update);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(update).observe(nav);
  update();
}

function render(data) {
  const avatarUrl = data.avatar?.startsWith('./assets/') && !data.avatar.includes('..') ? data.avatar : safeUrl(data.avatar);
  const firstName = data.name?.trim() || 'Perfil';
  const avatar = avatarUrl
    ? `<img src="${escapeHtml(avatarUrl)}" alt="Foto de ${escapeHtml(firstName)}" draggable="false" /><span class="avatar-fallback" aria-hidden="true">${escapeHtml(firstName.slice(0, 1).toUpperCase())}</span>`
    : `<span class="avatar-fallback" aria-label="Foto de perfil não cadastrada">${escapeHtml(firstName.slice(0, 1).toUpperCase())}</span>`;
  document.title = `${firstName} | ORLIQ.me`;
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', document.title);
  document.querySelector('meta[name="description"]')?.setAttribute('content', data.bio || '');
  document.querySelector('meta[property="og:description"]')?.setAttribute('content', data.bio || '');

  const visibleLinks = data.links.filter(link => link.visible !== false && safeUrl(link.url));
  app.innerHTML = `<div class="canvas">
      <main class="sheet">
        <header class="site-header">
          <span class="brand">ORLIQ<span>.me</span></span>
          <button type="button" class="share" data-share-profile aria-label="Compartilhar perfil">${icon('share', 18)}<span>Compartilhar</span></button>
        </header>

        <div class="profile-layout"><section class="identity" aria-label="Perfil de ${escapeHtml(firstName)}">
          <div class="identity-art" aria-hidden="true">
            <div class="portrait"><div class="portrait-inset">${avatar}</div></div>
          </div>
          <div class="identity-text">
            <h1 class="hero-name" aria-label="gdsantos"><span class="wordmark" aria-hidden="true"></span></h1>
            ${data.bio ? `<p>${escapeHtml(data.bio)}</p>` : ''}
          </div>
        </section>

        <div class="link-index"><nav class="links" aria-label="Links de ${escapeHtml(firstName)}">
          ${visibleLinks.map(renderLink).join('')}
        </nav></div></div>

        <footer class="footer">
          <span>Guilherme Santos</span>
          <span class="footer-address">Recife, PE</span>
        </footer>
      </main>
    </div>`;

  const photo = app.querySelector('.portrait-inset img');
  if (photo) {
    photo.addEventListener('load', () => photo.parentElement.classList.add('photo-loaded'));
    photo.addEventListener('error', () => photo.remove());
    if (photo.complete && photo.naturalWidth) photo.parentElement.classList.add('photo-loaded');
  }
  setupLinkHighlight(app.querySelector('.links'));
  app.inert = true;
}

render(profile);
