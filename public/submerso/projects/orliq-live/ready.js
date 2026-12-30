addEventListener('load', async () => {
  await document.fonts.ready;
  const canvas = document.getElementById('tinta-viva');
  if (document.querySelector('.sheet') && canvas?.width) parent.postMessage({type:'orliq-preview-ready'}, location.origin);
});
