const expanded=window===parent||new URLSearchParams(location.search).get('view')==='expanded';
if(expanded)document.documentElement.classList.add('expanded-preview');
addEventListener('load', async () => {
  await document.fonts.ready;
  const canvas = document.getElementById('tinta-viva');
  if (document.querySelector('.sheet') && canvas?.width) parent.postMessage({type:'orliq-preview-ready'}, location.origin);
});
