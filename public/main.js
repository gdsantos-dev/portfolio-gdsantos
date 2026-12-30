'use strict';

const menu = document.querySelector('.menu-toggle');
const topbar = document.querySelector('.topbar');

if (menu && topbar) {
  topbar.dataset.enhanced = '';
  menu.hidden = false;

  function closeMenu(restoreFocus = false) {
    topbar.removeAttribute('data-open');
    menu.setAttribute('aria-expanded', 'false');
    if (restoreFocus) menu.focus();
  }

  menu.addEventListener('click', () => {
    const open = menu.getAttribute('aria-expanded') !== 'true';
    menu.setAttribute('aria-expanded', String(open));
    topbar.toggleAttribute('data-open', open);
  });
  topbar.querySelectorAll('nav a').forEach(link => link.addEventListener('click', () => closeMenu()));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && topbar.hasAttribute('data-open')) closeMenu(true);
  });
  document.addEventListener('click', event => {
    if (event.target instanceof Node && !topbar.contains(event.target)) closeMenu();
  });
  document.addEventListener('focusout', event => {
    if (event.relatedTarget instanceof Node && !topbar.contains(event.relatedTarget)) closeMenu();
  });
  matchMedia('(min-width:701px)').addEventListener('change', () => closeMenu());
}
