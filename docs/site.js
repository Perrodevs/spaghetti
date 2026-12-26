// La extensión le pide a Chrome una foto de la pestaña. Aquí no hay extensión, así
// que la página se dibuja a sí misma en un SVG y esa foto es la que cae.
async function selfie() {
  const w = innerWidth, h = innerHeight, scale = Math.min(devicePixelRatio || 1, 2);
  const copy = document.documentElement.cloneNode(true);
  copy.querySelectorAll('script, link, meta').forEach((n) => n.remove());
  for (const video of copy.querySelectorAll('video')) {
    const img = document.createElement('img');
    img.src = posterData;
    img.style.cssText = 'display:block;width:100%;aspect-ratio:16/9;margin-top:30px';
    video.replaceWith(img);
  }
  const doc = new XMLSerializer().serializeToString(copy);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="${-scrollY}" width="${document.documentElement.clientWidth}" height="${document.documentElement.scrollHeight}">${doc}</foreignObject></svg>`;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  await new Promise((r) => setTimeout(r, 120)); // la tipografía incrustada tarda un instante
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/png');
}

let posterData = '';
async function loadPoster(url) {
  const blob = await (await fetch(url)).blob();
  posterData = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

const drop = document.querySelector('#drop');
drop.onclick = async () => {
  if (globalThis.__spaghetti) return;
  drop.disabled = true;
  try {
    if (!posterData) await loadPoster(document.querySelector('video').poster);
    drop.disabled = false;
    await __spaghettiStart(await selfie(), drop.dataset.hint);
    if (!globalThis.__spaghetti) throw new Error('webgl');
  } catch {
    // Algunos navegadores no dejan copiar la foto: se muestra el video.
    drop.disabled = false;
    const video = document.querySelector('video');
    video.scrollIntoView({ block: 'center' });
    video.play();
  }
};

const copy = document.querySelector('#copy');
copy.onclick = async () => {
  const source = document.querySelector('#prompt');
  try {
    await navigator.clipboard.writeText(source.textContent);
    const label = copy.textContent;
    copy.textContent = copy.dataset.done;
    setTimeout(() => { copy.textContent = label; }, 2500);
  } catch { getSelection().selectAllChildren(source); }
};
