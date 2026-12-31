for (const preview of document.querySelectorAll('.live-preview')) {
  const frame = preview.querySelector('iframe');
  if (!frame) continue;
  let ready = false, lastActive;
  const scale = () => preview.style.setProperty('--preview-scale', preview.clientWidth / 1363);
  const sync = () => {
    if (!ready) return;
    const rect = preview.getBoundingClientRect();
    const active = !document.hidden && !document.querySelector('#shot-viewer[open]') && rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
    if (lastActive === active) return;
    lastActive = active;
    frame.contentWindow.postMessage({type:'orliq-preview-visibility', active}, location.origin);
  };
  new ResizeObserver(scale).observe(preview);
  scale();
  addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow || event.data?.type !== 'orliq-preview-ready') return;
    ready = true;
    preview.classList.add('is-ready');
    sync();
  });
  const preload = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    frame.src = frame.dataset.src;
    preload.disconnect();
  }, {rootMargin:Math.ceil(innerHeight*(innerWidth>=700&&preview.closest('.works-intro') ? .75 : 1.5))+'px 0px'});
  preload.observe(preview);
  addEventListener('scroll', sync, {passive:true});
  addEventListener('resize', sync, {passive:true});
  addEventListener('preview-viewer-change', sync);
  document.addEventListener('visibilitychange', sync);
}
