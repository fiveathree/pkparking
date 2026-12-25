// 存檔匯出／匯入（多個遊戲共用同一個檔案，改咗要同步去其他遊戲）
// openSaveTransfer({ id, name, keys, check, flush, lang })　lang：'en' 用英文，唔寫就用中文
//   keys：屬於呢個遊戲嘅 localStorage 名；check(名, 物件) 回傳 true 先收；flush：匯出前先儲存最新進度
// 同一網址下面有其他遊戲嘅資料，所以淨係掂 keys 入面嘅名。
(function () {
  'use strict';
  const MAX = 4e6;
  const EN = {
    '檔案太大。': 'The file is too large.',
    '檔案不完整，或者不是存檔。': 'The file is incomplete or is not a save.',
    '這不是遊戲存檔。': 'This is not a game save.',
    '這是另一個遊戲的存檔。': 'This save is from another game.',
    '檔案入面沒有進度。': 'There is no progress in this file.',
    '存檔內容不正確。': 'The save is not valid.',
    '存檔已損壞。': 'The save is damaged.',
    '存檔內容不正確，沒有匯入。': 'The save is not valid. Nothing was imported.',
    '匯出／匯入存檔': 'Export / import save',
    '匯出存檔': 'Export save',
    '匯入存檔': 'Import save',
    '還原匯入前': 'Undo import',
    '關閉': 'Close',
    '確定匯入': 'Confirm import',
    '確定還原': 'Confirm undo',
    '原有進度不變。': ' Your progress is unchanged.',
    '進度只儲存在這個瀏覽器。匯出檔案後，可以在另一部裝置或新網址匯入。': 'Progress is stored only in this browser. Export a file to import it on another device or address.',
    '這個瀏覽器不允許儲存進度。': 'This browser does not allow saving.',
    '這個存檔不能匯出。名稱如有 < > 或引號等符號，請先改名再試。': 'This save cannot be exported. If a name contains symbols such as < > or quotes, rename it and try again.',
    '已下載存檔檔案，請妥善保存。': 'Save file downloaded. Keep it somewhere safe.',
    '瀏覽器空間不足，沒有匯入，原有進度不變。': 'Browser storage is full. Nothing was imported and your progress is unchanged.',
    '未能還原，現有進度不變。': 'Could not undo. Your progress is unchanged.',
    '會放棄目前進度，返回上次匯入前的存檔。再按一次確定。': 'This drops your current progress and returns to the save from before the last import. Press again to confirm.',
    '匯入會蓋過目前進度，再按一次確定。': 'Importing replaces your current progress. Press again to confirm.',
    '再按一次確定匯入。': 'Press again to import.',
  };
  const say = (o, s) => o.lang === 'en' ? EN[s] || s : s;
  // 遊戲自己會喺紀錄入面用嘅簡單排版標籤
  const SAFE_TAG = /<\/?(?:b|i|em|strong|small|span|br)(?: class="[\w -]*")?\s*\/?>/g;
  // 存檔文字會直接放入畫面，有機會變成程式嘅內容一律唔收
  const RISKY = /[<>`]|javascript:|\bon[a-z]+\s*=|&#|["'][^"']*[();=]/i;

  function safe(v, depth) {
    if (depth > 40) return false;
    if (typeof v === 'string') return !RISKY.test(v.replace(SAFE_TAG, ''));
    if (Array.isArray(v)) return v.every(x => safe(x, depth + 1));
    if (v && typeof v === 'object') return Object.keys(v).every(k => k !== '__proto__' && k !== 'constructor' && k !== 'prototype' && safe(k, depth + 1) && safe(v[k], depth + 1));
    return true;
  }
  const read = keys => { const d = {}; for (const k of keys) { const v = localStorage.getItem(k); if (v !== null) d[k] = v; } return d; };
  function replace(keys, data) {
    const old = read(keys);
    try { for (const k of keys) localStorage.removeItem(k); for (const k in data) localStorage.setItem(k, data[k]); }
    catch (e) { for (const k of keys) localStorage.removeItem(k); for (const k in old) localStorage.setItem(k, old[k]); throw e; }
  }
  // 重新載入前，遊戲可能會自動儲存舊進度，蓋過啱啱匯入嘅資料：先停咗儲存
  function restart() { Storage.prototype.setItem = function () {}; location.reload(); }

  function parse(text, o) {
    const bad = s => ({ error: say(o, s) });
    if (text.length > MAX) return bad('檔案太大。');
    let f; try { f = JSON.parse(text); } catch (e) { return bad('檔案不完整，或者不是存檔。'); }
    if (!f || f.type !== 'fiveathree-save' || typeof f.data !== 'object' || !f.data) return bad('這不是遊戲存檔。');
    if (f.game !== o.id) return bad('這是另一個遊戲的存檔。');
    const names = Object.keys(f.data);
    if (!names.length) return bad('檔案入面沒有進度。');
    for (const k of names) {
      if (!o.keys.includes(k) || typeof f.data[k] !== 'string') return bad('存檔內容不正確。');
      let v; try { v = JSON.parse(f.data[k]); } catch (e) { return bad('存檔已損壞。'); }
      let ok = false; try { ok = safe(v, 0) && o.check(k, v); } catch (e) {}
      if (!ok) return bad('存檔內容不正確，沒有匯入。');
    }
    return { data: f.data, at: typeof f.at === 'string' && /^\d{4}-\d\d-\d\d/.test(f.at) ? f.at.slice(0, 10) : '' };
  }

  window.openSaveTransfer = function (o) {
    const BACKUP = o.id + '.before-import', L = s => say(o, s);
    document.getElementById('save-transfer')?.remove();
    const d = document.createElement('dialog');
    d.id = 'save-transfer'; d.setAttribute('aria-labelledby', 'st-h');
    d.innerHTML = `<style>
#save-transfer{box-sizing:border-box;margin:auto;width:min(360px,calc(100vw - 32px));height:256px;padding:18px;border:1px solid #6b6458;border-radius:12px;background:#211e1a;color:#f3eee4;font:15px/1.5 system-ui,"PingFang TC","Microsoft JhengHei",sans-serif;text-align:left}
#save-transfer::backdrop{background:rgba(0,0,0,.6)}
#save-transfer h2{margin:0 0 6px;font:700 18px/1.4 inherit;color:#fff}
#save-transfer p{margin:0 0 12px;min-height:68px;font-size:14px;color:#d9d1c2}
#save-transfer .st-b{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#save-transfer button{box-sizing:border-box;min-height:44px;margin:0;padding:6px 10px;border:1px solid #6b6458;border-radius:8px;background:#35302a;color:#f3eee4;font:600 15px/1.2 inherit;cursor:pointer}
#save-transfer button:disabled{opacity:.4;cursor:default}
#save-transfer button:focus-visible{outline:2px solid #ffcf70;outline-offset:2px}
#save-transfer .st-go{background:#a5531b;border-color:#c96f31;color:#fff}
</style><h2 id="st-h">${L('匯出／匯入存檔')}</h2><p role="status"></p><div class="st-b">
<button type="button" data-st="out">${L('匯出存檔')}</button><button type="button" data-st="in">${L('匯入存檔')}</button>
<button type="button" data-st="undo">${L('還原匯入前')}</button><button type="button" data-st="x">${L('關閉')}</button></div><input type="file" accept=".json,application/json" hidden>`;
    document.body.append(d);
    const $ = s => d.querySelector(s), msg = t => { $('p').textContent = t; }, inBtn = $('[data-st=in]'), file = $('input');
    const intro = L('進度只儲存在這個瀏覽器。匯出檔案後，可以在另一部裝置或新網址匯入。');
    let next = null;
    const calm = () => { next = null; inBtn.textContent = L('匯入存檔'); inBtn.classList.remove('st-go'); };
    let has = false, backup = null;
    try { o.flush?.(); has = Object.keys(read(o.keys)).length > 0; backup = localStorage.getItem(BACKUP); msg(intro); } catch (e) { msg(L('這個瀏覽器不允許儲存進度。')); inBtn.disabled = true; }
    $('[data-st=out]').disabled = !has; $('[data-st=undo]').disabled = !backup;
    // 遊戲嘅鍵盤同撳掣控制唔好收到呢個視窗入面嘅操作
    for (const t of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'wheel']) d.addEventListener(t, e => e.stopPropagation());
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', e => {
      e.stopPropagation();
      const b = e.target.closest('[data-st]'); if (!b) return;
      const act = b.dataset.st;
      if (act === 'x') d.close();
      else if (act === 'out') {
        calm();
        const now = new Date(), at = new Date(now - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 19); // 本地時間
        const text = JSON.stringify({ type: 'fiveathree-save', v: 1, game: o.id, at, data: read(o.keys) });
        // 即刻試讀一次：讀唔返嘅檔案唔好俾人當備份
        if (parse(text, o).error) { msg(L('這個存檔不能匯出。名稱如有 < > 或引號等符號，請先改名再試。')); return; }
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        const a = document.createElement('a'); a.href = url; a.download = `${o.name}-${o.lang === 'en' ? 'save' : '存檔'}-${at.slice(0, 10)}.json`; d.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        msg(L('已下載存檔檔案，請妥善保存。'));
      } else if (act === 'in') {
        if (!next) { file.click(); return; }
        try {
          if (has) localStorage.setItem(BACKUP, JSON.stringify(read(o.keys)));
          replace(o.keys, next); restart();
        } catch (e) { calm(); msg(L('瀏覽器空間不足，沒有匯入，原有進度不變。')); }
      } else if (act === 'undo') {
        if (b.dataset.sure) { try { replace(o.keys, JSON.parse(backup)); localStorage.removeItem(BACKUP); restart(); } catch (e) { msg(L('未能還原，現有進度不變。')); } return; }
        calm(); b.dataset.sure = '1'; b.textContent = L('確定還原'); b.classList.add('st-go'); msg(L('會放棄目前進度，返回上次匯入前的存檔。再按一次確定。'));
      }
    });
    file.addEventListener('change', async () => {
      const f = file.files[0]; file.value = ''; if (!f) return;
      calm();
      const r = f.size > MAX ? { error: L('檔案太大。') } : parse(await f.text(), o);
      if (r.error) { msg(r.error + (has ? L('原有進度不變。') : '')); return; }
      next = r.data; inBtn.textContent = L('確定匯入'); inBtn.classList.add('st-go');
      const then = L(has ? '匯入會蓋過目前進度，再按一次確定。' : '再按一次確定匯入。');
      msg(o.lang === 'en' ? `Save${r.at ? ` from ${r.at}` : ''} loaded. ${then}` : `已讀取${r.at ? ` ${r.at} ` : ''}的存檔。${then}`);
    });
    d.showModal();
  };
})();
