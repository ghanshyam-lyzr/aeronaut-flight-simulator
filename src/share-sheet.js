// A share sheet for a picture the game made (the mission result card, src/result-card.js): the picture large, with
// Download PNG, Copy and, where the browser offers it, Share…, as photo mode's sheet (src/photo-mode.js) does for a
// photo. Built into `stage` once; show() takes the blob and what to say about it.
export function createShareSheet(stage, { id = 'share-sheet' } = {}) {
  const icon = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const root = document.createElement('div');
  root.className = 'share-sheet'; root.id = id; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', `${id}-title`);
  root.innerHTML = `<img id="${id}-img" alt="">
    <div class="share-sheet-side">
      <h2 id="${id}-title"></h2><p class="share-sheet-meta" id="${id}-meta"></p>
      <button class="share-sheet-primary" id="${id}-download">${icon('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>')}Download PNG</button>
      <button id="${id}-copy">${icon('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>')}Copy image</button>
      <button id="${id}-share" hidden>${icon('<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/>')}Share…</button>
      <p class="share-sheet-note" id="${id}-note"></p>
      <button class="share-sheet-close" id="${id}-close">Back <kbd>Esc</kbd></button>
    </div>`;
  stage.append(root);
  const $ = k => root.querySelector(`#${id}-${k}`);
  let last = null, onClose = null;
  const file = () => new File([last.blob], last.name, { type: 'image/png' });
  function show({ blob, name, width, height, title, meta = '', text = '', close = null }) {
    if (last?.url) URL.revokeObjectURL(last.url);
    last = { blob, name, width, height, title, text, url: URL.createObjectURL(blob) }; onClose = close;
    $('img').src = last.url; $('img').alt = title; $('title').textContent = title;
    $('meta').textContent = meta || `${width} × ${height} · ${(blob.size / 1024).toFixed(0)} kB PNG`; $('note').textContent = '';
    let shareable = false; try { shareable = !!navigator.canShare?.({ files: [file()] }); } catch { shareable = false; }
    $('share').hidden = !shareable;
    root.hidden = false; $('download').focus({ preventScroll: true });
  }
  function hide() { if (root.hidden) return; root.hidden = true; const f = onClose; onClose = null; f?.(); }
  $('download').onclick = () => { const a = document.createElement('a'); a.href = last.url; a.download = last.name; a.click(); $('note').textContent = `Saved ${last.name}`; };
  $('copy').onclick = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': last.blob })]); $('note').textContent = 'Copied: paste it anywhere'; }
    catch { $('note').textContent = 'This browser will not copy images; use Download instead'; }
  };
  $('share').onclick = async () => { try { await navigator.share({ files: [file()], title: last.title, text: last.text }); } catch { /* the user closed the share sheet */ } };
  $('close').onclick = hide;
  root.addEventListener('click', e => { if (e.target === root) hide(); });
  root.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hide(); } });
  return { show, hide, get open() { return !root.hidden; }, get last() { return last && { name: last.name, width: last.width, height: last.height, size: last.blob.size }; } };
}
