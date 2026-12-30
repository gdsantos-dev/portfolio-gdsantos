import { profile, profileSlug } from '../data/profiles.js';

const app = document.querySelector('#app');
const profilePath = '/' + profileSlug;
const currentPath = location.pathname.replace(/\/$/, '');
const isProfile = true;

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
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  whatsapp: '<path d="M21 11.8a9 9 0 0 1-13.1 8L3 21l1.25-4.65A9 9 0 1 1 21 11.8Z"/><path d="M8.2 7.9c.25-.5.51-.5.75-.5h.7c.2 0 .38.15.48.42l.8 1.95c.12.27-.03.55-.3.88l-.48.53c.5 1.05 1.25 1.8 2.36 2.35l.6-.5c.24-.22.47-.34.77-.2l1.8.84c.25.12.42.3.35.54-.3 1.14-1.24 1.7-2.18 1.7-3.1 0-6.5-3.35-6.5-6.45 0-.48.27-1.14.85-1.56Z"/>',
  telegram: '<path d="m21.5 3-4.2 18-5.45-4.1-2.7 2.5.55-5.55L21.5 3 3 10.5l6.65 2.4 11.85-9.9Z"/>',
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

function showMessage(text) {
  const notice = document.querySelector('.toast');
  if (!notice) return;
  notice.textContent = text;
  notice.classList.add('visible');
  clearTimeout(showMessage.timeout);
  showMessage.timeout = setTimeout(() => notice.classList.remove('visible'), 2800);
}

const profileUrl = new URL(currentPath === profilePath ? profilePath : '/', 'https://links.gdsantos-dev.com').href;
let currentShare = null;
let lastShareTrigger = null;

async function copyText(value) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch { /* Copiar por seleção quando o Clipboard API não estiver disponível. */ }
  const field = document.createElement('textarea');
  field.value = value;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;left:-9999px;top:0;';
  document.body.append(field);
  field.select();
  try { return document.execCommand('copy'); }
  catch { return false; }
  finally { field.remove(); }
}

function openShare(data, trigger) {
  const dialog = document.querySelector('#share-dialog');
  if (!dialog || dialog.classList.contains('is-closing')) return;
  currentShare = data;
  lastShareTrigger = trigger;
  const heading = dialog.querySelector('#share-dialog-title');
  heading.textContent = data.label;
  heading.setAttribute('aria-label', data.title);
  dialog.querySelector('#share-url').textContent = data.url;
  dialog.querySelector('#share-url').title = data.url;
  dialog.querySelector('[data-copy-share] span').textContent = 'Copiar link';

  const message = `${data.text} ${data.url}`;
  dialog.querySelector('[data-whatsapp]').href = `https://wa.me/?text=${encodeURIComponent(message)}`;
  dialog.querySelector('[data-telegram]').href = `https://t.me/share/url?url=${encodeURIComponent(data.url)}&text=${encodeURIComponent(data.text)}`;
  dialog.querySelector('[data-native-share]').hidden = typeof navigator.share !== 'function';
  if (!dialog.open) dialog.showModal();
}

function shareDataForLink(link, data) {
  return {
    title: `Compartilhar ${link.title}`,
    label: link.title,
    text: `${link.title} de ${data.name}:`,
    url: safeUrl(link.url),
  };
}

function setupLinkHighlight(nav) {
  if (!nav) return;
  const rows = [...nav.querySelectorAll('.link-card')];
  const fallback = rows.find(row => row.classList.contains('link-featured')) || rows[0];
  if (!fallback) return;
  let hovered = null, touched = null, keyboard = null, touchId = null, returnTimer = 0;
  const cancelReturn = () => { clearTimeout(returnTimer); returnTimer = 0; };
  const rowFor = target => target?.closest?.('.link-card') || null;
  const update = () => {
    const row = touched || hovered || keyboard || fallback;
    nav.style.setProperty('--highlight-y', `${row.offsetTop}px`);
    nav.style.setProperty('--highlight-h', `${row.offsetHeight}px`);
  };
  nav.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse') return;
    cancelReturn();
    if (touchId === null) touched = null;
    hovered = rowFor(event.target);
    update();
  });
  nav.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse') return;
    hovered = null;
    update();
  });
  nav.addEventListener('pointerdown', event => {
    cancelReturn();
    touched = null;
    keyboard = null;
    if (event.pointerType === 'mouse') hovered = rowFor(event.target);
    else { touchId = event.pointerId; touched = rowFor(event.target); hovered = null; }
    update();
  });
  document.addEventListener('pointermove', event => {
    if (touchId === null || event.pointerId !== touchId) return;
    const hit = rowFor(document.elementFromPoint(event.clientX, event.clientY));
    touched = hit && nav.contains(hit) ? hit : null;
    update();
  }, {passive:true});
  function finishTouch(event) {
    if (event.pointerId !== touchId) return;
    touchId = null; keyboard = null; hovered = null;
    cancelReturn();
    if (event.type === 'pointercancel') { touched = null; update(); return; }
    // Mantém o destaque visível após um toque rápido, sem atrasar a navegação.
    returnTimer = setTimeout(() => { touched = null; returnTimer = 0; update(); }, 480);
    update();
  }
  document.addEventListener('pointerup', finishTouch);
  document.addEventListener('pointercancel', finishTouch);
  nav.addEventListener('focusin', event => {
    keyboard = event.target.matches(':focus-visible') ? rowFor(event.target) : null;
    if (keyboard) { cancelReturn(); touched = null; }
    update();
  });
  nav.addEventListener('focusout', event => {
    if (event.relatedTarget && nav.contains(event.relatedTarget) && event.relatedTarget.matches(':focus-visible'))
      keyboard = rowFor(event.relatedTarget);
    else keyboard = null;
    update();
  });
  window.addEventListener('blur', () => {
    touched = touched || hovered || keyboard;
    hovered = keyboard = null; touchId = null;
    cancelReturn();
    returnTimer = setTimeout(() => { touched = null; returnTimer = 0; update(); }, 480);
    update();
  });
  window.addEventListener('resize', update);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(update).observe(nav);
  update();
}

function closeShare(dialog, afterClose) {
  if (!dialog.open || dialog.classList.contains('is-closing')) return;
  let timer;
  const finish = () => {
    clearTimeout(timer);
    dialog.removeEventListener('animationend', onEnd);
    dialog.close();
    dialog.classList.remove('is-closing');
    afterClose?.();
  };
  const onEnd = event => {
    if (event.target === dialog && event.animationName === 'dialog-out') finish();
  };
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    finish();
    return;
  }
  dialog.classList.add('is-closing');
  dialog.addEventListener('animationend', onEnd);
  timer = setTimeout(finish, 400);
}

function setupSharing(data, visibleLinks) {
  const dialog = document.querySelector('#share-dialog');
  if (!dialog) return;
  app.querySelector('[data-share-profile]')?.addEventListener('click', event => {
    openShare({ title: 'Compartilhar perfil', label: 'Perfil', text: `Links de ${data.name}:`, url: profileUrl }, event.currentTarget);
  });
  app.querySelectorAll('[data-share-link]').forEach(button => {
    button.addEventListener('click', () => {
      const link = visibleLinks[Number(button.dataset.shareLink)];
      if (link) openShare(shareDataForLink(link, data), button);
    });
  });
  dialog.querySelector('[data-close-share]').addEventListener('click', () => closeShare(dialog));
  dialog.addEventListener('click', event => { if (event.target === dialog) closeShare(dialog); });
  dialog.addEventListener('cancel', event => { event.preventDefault(); closeShare(dialog); });
  dialog.addEventListener('close', () => lastShareTrigger?.focus());
  dialog.querySelector('[data-copy-share]').addEventListener('click', async () => {
    if (!currentShare) return;
    const copied = await copyText(currentShare.url);
    if (copied) {
      closeShare(dialog, () => showMessage('Link copiado.'));
    } else showMessage('Não foi possível copiar o link.');
  });
  dialog.querySelector('[data-native-share]').addEventListener('click', async () => {
    if (!currentShare || !navigator.share) return;
    try {
      await navigator.share({ title: currentShare.title, text: currentShare.text, url: currentShare.url });
      closeShare(dialog);
    } catch (error) {
      if (error.name !== 'AbortError') showMessage('Não foi possível compartilhar.');
    }
  });
  dialog.querySelectorAll('[data-whatsapp], [data-telegram]').forEach(link => {
    link.addEventListener('click', () => closeShare(dialog));
  });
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
    </div>
    <dialog id="share-dialog" class="share-dialog" aria-labelledby="share-dialog-title">
      <div class="dialog-head">
        <div><p class="dialog-kicker" aria-hidden="true">Compartilhar</p><h2 id="share-dialog-title" tabindex="-1" autofocus aria-label="Compartilhar perfil">Perfil</h2></div>
        <button type="button" class="dialog-close" data-close-share aria-label="Fechar">${icon('close', 21)}</button>
      </div>
      <div class="share-address"><span>Endereço</span><p id="share-url"></p></div>
      <div class="share-choices">
        <button type="button" class="share-copy" data-copy-share>${icon('copy', 20)}<span>Copiar link</span></button>
        <div class="share-services">
          <a data-whatsapp target="_blank" rel="noopener noreferrer" aria-label="Compartilhar pelo WhatsApp">${icon('whatsapp', 23)}<span>WhatsApp</span></a>
          <a data-telegram target="_blank" rel="noopener noreferrer" aria-label="Compartilhar pelo Telegram">${icon('telegram', 23)}<span>Telegram</span></a>
        </div>
        <button class="native-share" type="button" data-native-share hidden>${icon('share', 18)}<span>Mais opções de compartilhamento</span></button>
      </div>
    </dialog>
    <div class="toast" role="status" aria-live="polite"></div>`;

  const photo = app.querySelector('.portrait-inset img');
  if (photo) {
    photo.addEventListener('load', () => photo.parentElement.classList.add('photo-loaded'));
    photo.addEventListener('error', () => photo.remove());
    if (photo.complete && photo.naturalWidth) photo.parentElement.classList.add('photo-loaded');
  }
  setupLinkHighlight(app.querySelector('.links'));
  app.inert = true;
}

if (isProfile) render(profile);
else {
  document.title = 'Perfil não encontrado | ORLIQ.me';
  app.innerHTML = `<main class="missing"><p>ORLIQ.me</p><h1>Perfil não encontrado.</h1><a href="/">Voltar à página principal</a></main>`;
}
