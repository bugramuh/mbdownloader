// MBDownloader — download button on Instagram videos (feed, reels, posts, stories).
// Instagram plays blob: URLs, so the post's permalink is sent to the app, which downloads it with yt-dlp.
(() => {
  'use strict';
  const api = typeof browser !== 'undefined' ? browser : chrome;
  const POST = /\/(p|reels?|tv)\/(?!audio\/)([\w-]+)/;
  const STORY = /^\/stories\/[^/]+\/\d+/;

  function postUrl(video) {
    const story = location.pathname.match(STORY);
    if (story) return location.origin + story[0] + '/';
    let m = location.pathname.match(POST);
    // On the feed the address bar has no post: take the permalink from the closest block around the video.
    for (let el = video.parentElement; !m && el; el = el.parentElement) {
      for (const a of el.querySelectorAll('a[href]')) {
        m = new URL(a.href, location.href).pathname.match(POST);
        if (m) break;
      }
    }
    return m ? `${location.origin}/${m[1] === 'reels' ? 'reel' : m[1]}/${m[2]}/` : '';
  }

  const label = api.i18n.getMessage('popupDownload');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = '⬇ ' + label;
  btn.style.cssText = 'position:fixed;z-index:2147483647;display:none;padding:7px 12px;border:0;border-radius:8px;'
    + 'background:#2f6feb;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer;box-shadow:0 1px 6px rgba(0,0,0,.4)';
  let current = null;
  const busy = new Map();   // post url -> text on the button while that post downloads
  const finished = new Map();   // post url -> download id, while the button offers to show the file

  btn.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const url = current && postUrl(current);
    if (finished.has(url)) { api.runtime.sendMessage({ type: 'action', id: finished.get(url), action: 'reveal' }); return; }
    if (!url || busy.has(url)) return;
    busy.set(url, '…');
    place();
    let state = 'failed', r;
    try {
      r = await api.runtime.sendMessage({ type: 'download', url, referer: location.href, kind: 'video' });
      while (r?.ok) {
        const d = (await api.runtime.sendMessage({ type: 'downloads' }) || []).find((i) => i.id === r.id);
        state = d ? d.state : 'cancelled';
        if (!['queued', 'probing', 'downloading', 'paused'].includes(state)) break;
        busy.set(url, d.total > 0 ? Math.min(99, Math.round((100 * d.received) / d.total)) + '%' : '…');
        await new Promise((done) => setTimeout(done, 700));
      }
    } catch {}
    if (state === 'completed') finished.set(url, r.id);
    busy.set(url, state === 'completed' ? '✓ ' + api.i18n.getMessage('popupReveal')
      : api.i18n.getMessage(state === 'cancelled' ? 'stateCancelled' : 'popupError'));
    setTimeout(() => { busy.delete(url); finished.delete(url); }, 8000);
  });

  // One button, kept on the most visible video. Instagram rebuilds its page constantly, so it lives outside of it.
  function place() {
    let best = null, area = 20000;
    for (const v of document.querySelectorAll('video')) {
      const r = v.getBoundingClientRect();
      const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0), h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
      if (w > 0 && h > 0 && w * h > area) { best = v; area = w * h; }
    }
    current = best;
    const url = best && postUrl(best);
    btn.style.display = url ? 'block' : 'none';
    if (!url) return;
    btn.textContent = busy.get(url) || '⬇ ' + label;
    if (!btn.isConnected) document.documentElement.appendChild(btn);
    const r = best.getBoundingClientRect();
    btn.style.left = Math.max(r.left, 0) + 12 + 'px';
    btn.style.top = Math.max(r.top, 0) + 64 + 'px';   // below the account name Instagram draws over the video
  }
  setInterval(place, 500);
  addEventListener('scroll', place, { passive: true, capture: true });
})();
