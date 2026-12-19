/**
 * NOVA MARKET - Tüm Oyun Sistemleri Modülü (nova-market-systems.js)
 * ------------------------------------------------------------------------------------
 * Bu modül, market-exterior.js (Aşama 1) üzerine tek seferde şu sistemleri ekler:
 *   1. İç mekân dekoru, depo odası, ara duvar, depo kapısı ve kampanya tabelaları
 *   2. 8 özgün 3D ürün modeli, 7 raf + 1 soğutucu dolap ve etkileşimli sarı fiyat etiketleri
 *   3. Koli taşıma (FPS görünümü), kapak açma animasyonu, tekli/toplu rafa dizme ve bırakma
 *   4. Konveyör bantlı kasa, çift ekran, barkod okutma, POS kart ve nakit para üstü kasası
 *   5. Depodaki 3D bilgisayar ve HTML/JS sipariş portalı ("NOVA OS")
 *   6. Müşteri yapay zekâsı, çarpışmasız koridor yürüyüşü, kasa kuyruğu ve fiyat duyarlılığı
 *   7. Şiddet içermeyen güvenlik alarm kapısı ve şüpheli uyarısı mini görevi
 *   8. Web Audio API ile kodla üretilen ses efektleri (bip, kasa, kapı, koli, alarm)
 *   9. Gün / gece döngüsü, dinamik ışıklandırma ve gün sonu raporu
 *  10. Mağaza genişletme (yeni raflar, 2. kasa) ve zemin tema değişimi (Parke <-> Seramik)
 *  11. Mobil uyumlu akıllı aksiyon butonu, HUD ve bildirim (Toast) sistemi
 *  12. localStorage + opsiyonel Supabase bulut kayıt / yükleme (REST API)
 *
 * Uyumluluk: Three.js r128 ve r152+ (klasik <script> kullanımı)
 */

(function (global) {
  'use strict';

  const SAVE_KEY = 'nova_market_save_v1';
  const SUPA_CFG_KEY = 'nova_market_supabase_cfg_v1';
  const SUPA_AUTH_KEY = 'nova_market_supabase_auth_v1';

  const DEFAULT_CONFIG = {
    storeName: 'NOVA MARKET',
    startBalance: 350,
    startDay: 1,
    startMinutes: 8 * 60,       // 08:00
    closeMinutes: 22 * 60,      // 22:00
    secondsPerGameMinute: 0.75, // 1 oyun dakikası = 0.75 gerçek saniye
    securityBonus: 25,
    maxCustomers: 5,
    floorStyle: 'wood',         // 'wood' veya 'tile'
    supabase: { url: '', anonKey: '' }
  };

  // Özgün ürün kataloğu (1 birim = 1 metre)
  const PRODUCTS = {
    tahil_kutu: {
      id: 'tahil_kutu', name: 'KokoPuf Tahıl', shortName: 'Tahıl',
      boxCount: 10, boxCost: 85, marketPrice: 14, defaultPrice: 14,
      shape: 'cereal', size: [0.22, 0.30, 0.08],
      primaryColor: '#4c2c7a', accentColor: '#f2b830', labelColor: '#fff5d6', shelfId: 'shelf_1'
    },
    sut_kutu: {
      id: 'sut_kutu', name: 'AkSüt Tam Yağlı', shortName: 'Süt',
      boxCount: 12, boxCost: 72, marketPrice: 10, defaultPrice: 10,
      shape: 'milk', size: [0.11, 0.24, 0.11],
      primaryColor: '#2c8c58', accentColor: '#e8f5ee', labelColor: '#1f5e3c', shelfId: 'shelf_2'
    },
    biskuvi_kutu: {
      id: 'biskuvi_kutu', name: 'ÇıtırBisk Kurabiye', shortName: 'Kurabiye',
      boxCount: 12, boxCost: 60, marketPrice: 9, defaultPrice: 9,
      shape: 'cookie', size: [0.24, 0.14, 0.10],
      primaryColor: '#8c4b23', accentColor: '#f0b84e', labelColor: '#fff1d0', shelfId: 'shelf_3'
    },
    makarna_paket: {
      id: 'makarna_paket', name: 'AltınTel Spagetti', shortName: 'Makarna',
      boxCount: 10, boxCost: 55, marketPrice: 9, defaultPrice: 9,
      shape: 'pasta', size: [0.18, 0.24, 0.06],
      primaryColor: '#d99a1e', accentColor: '#b5282c', labelColor: '#fff7e0', shelfId: 'shelf_4'
    },
    konserve_kutu: {
      id: 'konserve_kutu', name: 'TarlaDom Sos', shortName: 'Sos',
      boxCount: 12, boxCost: 78, marketPrice: 11, defaultPrice: 11,
      shape: 'can', size: [0.12, 0.16, 0.12],
      primaryColor: '#b8322a', accentColor: '#4c7c34', labelColor: '#fff4ec', shelfId: 'shelf_5'
    },
    kahve_kavanoz: {
      id: 'kahve_kavanoz', name: 'Rota Kahve', shortName: 'Kahve',
      boxCount: 8, boxCost: 112, marketPrice: 22, defaultPrice: 22,
      shape: 'jar', size: [0.13, 0.19, 0.13],
      primaryColor: '#4a2e1d', accentColor: '#d1a243', labelColor: '#f5e8ce', shelfId: 'shelf_6'
    },
    seker_paket: {
      id: 'seker_paket', name: 'BeyazBal Şeker', shortName: 'Şeker',
      boxCount: 10, boxCost: 90, marketPrice: 15, defaultPrice: 15,
      shape: 'sugar', size: [0.19, 0.22, 0.11],
      primaryColor: '#257c8f', accentColor: '#d8f1f5', labelColor: '#124b57', shelfId: 'shelf_7'
    },
    meyve_suyu: {
      id: 'meyve_suyu', name: 'NarCan Portakal', shortName: 'Portakal S.',
      boxCount: 8, boxCost: 64, marketPrice: 12, defaultPrice: 12,
      shape: 'bottle', size: [0.10, 0.28, 0.10],
      primaryColor: '#e87c1e', accentColor: '#ffe299', labelColor: '#5c2b00', shelfId: 'fridge_1'
    }
  };

  // Doğrulanmış çarpışmasız yerleşim koordinatları
  const SHELF_LAYOUT = [
    { id: 'shelf_1',  productId: 'tahil_kutu',    x: -5.45, z: -2.8, rotY:  Math.PI / 2, w: 2.2, isFridge: false, unlocked: true,  cost: 0,   starterStock: 4, standPos: [-4.15, -2.8],  aisleX: -4.15 },
    { id: 'shelf_2',  productId: 'sut_kutu',      x: -5.45, z: -6.0, rotY:  Math.PI / 2, w: 2.2, isFridge: false, unlocked: true,  cost: 0,   starterStock: 6, standPos: [-4.15, -6.0],  aisleX: -4.15 },
    { id: 'shelf_3',  productId: 'biskuvi_kutu',  x: -2.80, z: -2.8, rotY:  Math.PI / 2, w: 2.2, isFridge: false, unlocked: true,  cost: 0,   starterStock: 5, standPos: [-1.55, -2.8],  aisleX: -1.55 },
    { id: 'shelf_4',  productId: 'makarna_paket', x: -2.80, z: -6.0, rotY:  Math.PI / 2, w: 2.2, isFridge: false, unlocked: true,  cost: 0,   starterStock: 4, standPos: [-1.55, -6.0],  aisleX: -1.55 },
    { id: 'shelf_5',  productId: 'konserve_kutu', x: -0.30, z: -6.0, rotY: -Math.PI / 2, w: 2.2, isFridge: false, unlocked: false, cost: 180, starterStock: 0, standPos: [-1.55, -6.0],  aisleX: -1.55 },
    { id: 'shelf_6',  productId: 'kahve_kavanoz', x: -0.30, z: -2.8, rotY: -Math.PI / 2, w: 2.2, isFridge: false, unlocked: false, cost: 220, starterStock: 0, standPos: [-1.55, -2.8],  aisleX: -1.55 },
    { id: 'shelf_7',  productId: 'seker_paket',   x:  1.20, z: -8.5, rotY:  0,           w: 2.0, isFridge: false, unlocked: true,  cost: 0,   starterStock: 4, standPos: [ 1.20, -7.25], aisleX:  1.10 },
    { id: 'fridge_1', productId: 'meyve_suyu',    x:  4.30, z: -8.5, rotY:  0,           w: 2.2, isFridge: true,  unlocked: true,  cost: 0,   starterStock: 6, standPos: [ 4.30, -7.20], aisleX:  1.10 }
  ];

  const CHECKOUT_LAYOUT = [
    { id: 'checkout_1', x: 2.6, z: -2.6, unlocked: true,  cost: 0,   queueSpots: [[2.6, -4.35], [2.6, -5.35], [2.6, -6.35]] },
    { id: 'checkout_2', x: 4.7, z: -2.6, unlocked: false, cost: 320, queueSpots: [[4.7, -4.35], [4.7, -5.35], [4.7, -6.35]] }
  ];

  // ---- YARDIMCI FONKSİYONLAR ----
  function roundMoney(v) {
    return Math.round((Number(v) || 0) * 100) / 100;
  }

  function formatMoney(v) {
    const num = roundMoney(v);
    return '₺' + (num % 1 === 0 ? num.toFixed(0) : num.toFixed(2));
  }

  function formatClock(totalMinutes) {
    const m = Math.max(0, Math.min(1439, Math.floor(totalMinutes)));
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }

  function applySRGB(tex, THREE) {
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return { canvas: c, ctx: c.getContext('2d') };
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, function (s) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s];
    });
  }

  function lerpColorHex(hexA, hexB, t) {
    const k = Math.max(0, Math.min(1, t));
    const a = parseInt(hexA.replace('#', ''), 16);
    const b = parseInt(hexB.replace('#', ''), 16);
    const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * k);
    const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * k);
    const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * k);
    return (r << 16) | (g << 8) | bl;
  }

  // ---- WEB AUDIO API SES MOTORU ----
  function createSoundEngine() {
    let ctx = null;
    let muted = false;

    function unlock() {
      try {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return;
        if (!ctx) ctx = new AudioCtx();
        if (ctx.state === 'suspended') ctx.resume();
      } catch (e) { /* Mobil kısıtlamada sessiz devam */ }
    }

    function tone(freq, dur, type, vol, delay) {
      if (muted || !ctx) return;
      try {
        const t0 = ctx.currentTime + (delay || 0);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(vol || 0.08, t0);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t0); osc.stop(t0 + dur + 0.02);
      } catch (e) { /* ignore */ }
    }

    return {
      unlock: unlock,
      isMuted: function () { return muted; },
      setMuted: function (m) { muted = Boolean(m); },
      toggleMute: function () { muted = !muted; return muted; },
      beep: function () { tone(1480, 0.09, 'square', 0.06, 0); },
      cash: function () { tone(880, 0.12, 'triangle', 0.10, 0); tone(1320, 0.22, 'triangle', 0.10, 0.09); },
      door: function () { tone(210, 0.14, 'sine', 0.07, 0); tone(270, 0.1, 'sine', 0.05, 0.07); },
      pick: function () { tone(260, 0.08, 'triangle', 0.07, 0); tone(340, 0.07, 'triangle', 0.06, 0.04); },
      open: function () { tone(320, 0.08, 'sawtooth', 0.04, 0); tone(510, 0.12, 'triangle', 0.06, 0.06); },
      place: function () { tone(520, 0.06, 'sine', 0.06, 0); },
      order: function () { tone(523, 0.09, 'triangle', 0.08, 0); tone(659, 0.09, 'triangle', 0.08, 0.08); tone(784, 0.16, 'triangle', 0.09, 0.16); },
      alert: function () { tone(740, 0.14, 'square', 0.06, 0); tone(560, 0.16, 'square', 0.06, 0.16); },
      error: function () { tone(180, 0.18, 'sawtooth', 0.06, 0); }
    };
  }

  // ---- SUPABASE REST BULUT KAYIT İSTEMCİSİ (Sadece anon anahtar kullanır!) ----
  function createSupabaseClient() {
    let cfg = { url: '', anonKey: '' };
    let session = null;

    function loadConfig(fallback) {
      try {
        const raw = localStorage.getItem(SUPA_CFG_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          cfg = { url: (parsed.url || '').trim().replace(/\/+$/, ''), anonKey: (parsed.anonKey || '').trim() };
        }
      } catch (e) { /* ignore */ }
      if (!cfg.url && fallback && fallback.url) {
        cfg = { url: fallback.url.trim().replace(/\/+$/, ''), anonKey: (fallback.anonKey || '').trim() };
      }
      try {
        const sraw = localStorage.getItem(SUPA_AUTH_KEY);
        if (sraw) session = JSON.parse(sraw);
      } catch (e) { /* ignore */ }
    }

    function saveConfig(url, anonKey) {
      cfg = { url: (url || '').trim().replace(/\/+$/, ''), anonKey: (anonKey || '').trim() };
      session = null;
      try {
        localStorage.setItem(SUPA_CFG_KEY, JSON.stringify(cfg));
        localStorage.removeItem(SUPA_AUTH_KEY);
      } catch (e) { /* ignore */ }
    }

    function isConfigured() { return Boolean(cfg.url && cfg.anonKey && /^https:\/\//i.test(cfg.url)); }
    function getConfig() { return { url: cfg.url, anonKey: cfg.anonKey }; }

    async function ensureSession() {
      if (!isConfigured()) throw new Error('Supabase URL ve anon anahtar girilmemiş.');
      if (session && session.access_token && session.user_id) {
        if (!session.expires_at || Date.now() < session.expires_at - 30000) return session;
        if (session.refresh_token) {
          const rRes = await fetch(cfg.url + '/auth/v1/token?grant_type=refresh_token', {
            method: 'POST',
            headers: { 'apikey': cfg.anonKey, 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: session.refresh_token })
          });
          if (rRes.ok) {
            const rd = await rRes.json();
            session = {
              access_token: rd.access_token,
              refresh_token: rd.refresh_token || session.refresh_token,
              user_id: (rd.user && rd.user.id) ? rd.user.id : session.user_id,
              expires_at: Date.now() + (rd.expires_in || 3600) * 1000
            };
            localStorage.setItem(SUPA_AUTH_KEY, JSON.stringify(session));
            return session;
          }
        }
      }
      const res = await fetch(cfg.url + '/auth/v1/signup', {
        method: 'POST',
        headers: { 'apikey': cfg.anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error('Anonim giriş başarısız (' + res.status + '). Supabase Auth -> Anonymous Sign-Ins açık mı? ' + txt.slice(0, 100));
      }
      const data = await res.json();
      if (!data.access_token || !data.user || !data.user.id) throw new Error('Oturum bilgisi dönmedi.');
      session = {
        access_token: data.access_token,
        refresh_token: data.refresh_token || '',
        user_id: data.user.id,
        expires_at: Date.now() + (data.expires_in || 3600) * 1000
      };
      localStorage.setItem(SUPA_AUTH_KEY, JSON.stringify(session));
      return session;
    }

    function authHeaders(sess, extra) {
      return Object.assign({
        'apikey': cfg.anonKey,
        'Authorization': 'Bearer ' + sess.access_token,
        'Content-Type': 'application/json'
      }, extra || {});
    }

    async function saveSnapshot(payload) {
      const sess = await ensureSession();
      const row = {
        user_id: sess.user_id, store_name: payload.storeName || 'NOVA MARKET',
        balance: roundMoney(payload.balance), day_number: payload.day,
        game_minutes: Math.floor(payload.gameMinutes), is_store_open: Boolean(payload.isStoreOpen),
        floor_style: payload.floorStyle === 'tile' ? 'tile' : 'wood', save_data: payload
      };
      const res = await fetch(cfg.url + '/rest/v1/nova_saves?on_conflict=user_id', {
        method: 'POST',
        headers: authHeaders(sess, { 'Prefer': 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify(row)
      });
      if (!res.ok) throw new Error('Kayıt hatası (' + res.status + '): ' + (await res.text()).slice(0, 100));
      return true;
    }

    async function loadSnapshot() {
      const sess = await ensureSession();
      const res = await fetch(cfg.url + '/rest/v1/nova_saves?user_id=eq.' + encodeURIComponent(sess.user_id) + '&select=save_data', {
        method: 'GET', headers: authHeaders(sess)
      });
      if (!res.ok) throw new Error('Yükleme hatası (' + res.status + ')');
      const rows = await res.json();
      return (rows && rows.length > 0) ? (rows[0].save_data || null) : null;
    }

    async function saveDailyReport(report) {
      if (!isConfigured()) return false;
      const sess = await ensureSession();
      const row = {
        user_id: sess.user_id, day_number: report.day,
        sold_units: report.soldUnits, customers_served: report.customersServed,
        revenue: roundMoney(report.revenue), expenses: roundMoney(report.expenses),
        security_bonus: roundMoney(report.securityBonus),
        net_profit: roundMoney(report.revenue + report.securityBonus - report.expenses)
      };
      const res = await fetch(cfg.url + '/rest/v1/nova_daily_reports?on_conflict=user_id,day_number', {
        method: 'POST',
        headers: authHeaders(sess, { 'Prefer': 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify(row)
      });
      return res.ok;
    }

    async function logOrder(day, productId, boxes, cost) {
      if (!isConfigured()) return false;
      const sess = await ensureSession();
      const res = await fetch(cfg.url + '/rest/v1/nova_order_logs', {
        method: 'POST',
        headers: authHeaders(sess, { 'Prefer': 'return=minimal' }),
        body: JSON.stringify({
          user_id: sess.user_id, day_number: day, product_id: productId,
          boxes_ordered: boxes, total_cost: roundMoney(cost)
        })
      });
      return res.ok;
    }

    return { loadConfig, saveConfig, getConfig, isConfigured, saveSnapshot, loadSnapshot, saveDailyReport, logOrder };
  }

  // ---- PROSEDÜREL DOKU ÜRETİCİLERİ ----
  function createFloorTexture(THREE, style) {
    const { canvas, ctx } = makeCanvas(256, 256);
    if (style === 'tile') {
      ctx.fillStyle = '#d7dce0'; ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 240; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.06)';
        ctx.fillRect((i * 83) % 256, (i * 149) % 256, 4, 4);
      }
      ctx.strokeStyle = '#aab1b8'; ctx.lineWidth = 4;
      [0, 128, 256].forEach(function (p) {
        ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
      });
    } else {
      const ph = 32;
      for (let r = 0; r < 8; r++) {
        const d = ((r * 17) % 14) - 7;
        ctx.fillStyle = 'rgb(' + (182 + d) + ',' + (133 + d) + ',' + (83 + Math.round(d * 0.7)) + ')';
        ctx.fillRect(0, r * ph, 256, ph);
        ctx.fillStyle = 'rgba(65,38,15,0.08)'; ctx.fillRect(0, r * ph + ph * 0.35, 256, 2);
        ctx.strokeStyle = 'rgba(60,35,15,0.28)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, r * ph); ctx.lineTo(256, r * ph); ctx.stroke();
        const jx = ((r * 97) % 200) + 28;
        ctx.beginPath(); ctx.moveTo(jx, r * ph); ctx.lineTo(jx, (r + 1) * ph); ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 5);
    return applySRGB(tex, THREE);
  }

  function createConcreteTexture(THREE) {
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = '#9b9e9f'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect((i * 71) % 256, (i * 193) % 256, 3, 3);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 3; ctx.strokeRect(2, 2, 252, 252);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(4, 1);
    return applySRGB(tex, THREE);
  }

  function createConveyorTexture(THREE) {
    const { canvas, ctx } = makeCanvas(128, 256);
    ctx.fillStyle = '#24272b'; ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = '#333940';
    for (let y = 0; y < 256; y += 32) ctx.fillRect(0, y, 128, 6);
    ctx.fillStyle = '#4f5761'; ctx.fillRect(6, 0, 6, 256); ctx.fillRect(116, 0, 6, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 2);
    return applySRGB(tex, THREE);
  }

  function createBannerTexture(THREE, text, bg, fg, sub) {
    const { canvas, ctx } = makeCanvas(512, 160);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = 'rgba(255,255,255,0.82)'; ctx.lineWidth = 6; ctx.strokeRect(10, 10, 492, 140);
    ctx.fillStyle = fg; ctx.font = 'bold 54px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, sub ? 64 : 82);
    if (sub) { ctx.font = 'bold 28px Arial, sans-serif'; ctx.fillText(sub, 256, 118); }
    return applySRGB(new THREE.CanvasTexture(canvas), THREE);
  }

  function createProductLabelTexture(THREE, prod) {
    const { canvas, ctx } = makeCanvas(128, 128);
    ctx.fillStyle = prod.primaryColor; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = prod.accentColor; ctx.fillRect(0, 0, 128, 22); ctx.fillRect(0, 104, 128, 24);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(64, 58, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = prod.accentColor; ctx.beginPath(); ctx.arc(64, 58, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = prod.labelColor; ctx.font = 'bold 17px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(prod.shortName.slice(0, 10), 64, 116);
    ctx.fillStyle = prod.primaryColor; ctx.font = 'bold 12px Arial, sans-serif'; ctx.fillText('NOVA', 64, 59);
    return applySRGB(new THREE.CanvasTexture(canvas), THREE);
  }

  function createBoxSideTexture(THREE, prod) {
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = '#bd9462'; ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(70,45,20,0.08)';
    for (let y = 0; y < 256; y += 16) ctx.fillRect(0, y, 256, 2);
    ctx.fillStyle = '#d8bc93'; ctx.fillRect(108, 0, 40, 256);
    ctx.fillStyle = '#f8f8f5'; ctx.fillRect(24, 58, 208, 128);
    ctx.fillStyle = prod ? prod.primaryColor : '#666'; ctx.fillRect(24, 58, 208, 28);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 17px Arial, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('NOVA TEDARİK', 128, 78);
    ctx.fillStyle = '#222222'; ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText(prod ? prod.shortName : 'ÜRÜN', 128, 126);
    ctx.fillStyle = '#111111';
    for (let i = 0; i < 16; i++) ctx.fillRect(58 + i * 9, 148, i % 3 === 0 ? 5 : 2, 26);
    return applySRGB(new THREE.CanvasTexture(canvas), THREE);
  }

  function drawPriceTag(ctx, w, h, prod, stock, price) {
    ctx.fillStyle = '#f5d442'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#333'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#1d1d1b'; ctx.font = 'bold 22px Arial, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(prod.shortName.slice(0, 10), 14, 12);
    ctx.fillStyle = '#2b2b28'; ctx.textAlign = 'right';
    ctx.fillText('AD:' + stock, w - 14, 12);
    ctx.fillStyle = '#9e262b'; ctx.font = 'bold 46px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(formatMoney(price), w / 2, h * 0.68);
  }

  function drawRegisterScreen(ctx, w, h, title, lines, totalText, footer) {
    ctx.fillStyle = '#102437'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1a496e'; ctx.fillRect(0, 0, w, 40);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 21px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(title, w / 2, 21);
    ctx.textAlign = 'left'; ctx.font = 'bold 17px monospace'; ctx.fillStyle = '#d7efff';
    lines.slice(-4).forEach(function (line, i) { ctx.fillText(line, 14, 62 + i * 23); });
    ctx.fillStyle = '#15324a'; ctx.fillRect(0, h - 64, w, 64);
    ctx.fillStyle = '#73f59b'; ctx.font = 'bold 30px Arial, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(totalText, w / 2, h - 40);
    if (footer) { ctx.fillStyle = '#ffd166'; ctx.font = 'bold 14px Arial, sans-serif'; ctx.fillText(footer, w / 2, h - 14); }
  }

  function createBadgeSprite(THREE, text, bgColor, textColor) {
    const { canvas, ctx } = makeCanvas(256, 72);
    ctx.fillStyle = bgColor || 'rgba(0,0,0,0.8)'; ctx.fillRect(8, 8, 240, 56);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.strokeRect(8, 8, 240, 56);
    ctx.fillStyle = textColor || '#ffffff'; ctx.font = 'bold 26px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 37);
    const mat = new THREE.SpriteMaterial({ map: applySRGB(new THREE.CanvasTexture(canvas), THREE), transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat); sp.scale.set(1.08, 0.30, 1);
    return sp;
  }

  // ---- ANA KURULUM ----
  function create(params) {
    const THREE = global.THREE;
    if (!THREE) throw new Error('NovaMarketSystems: Three.js yüklü değil.');
    if (!params || !params.scene || !params.camera || !params.marketExt) {
      throw new Error('NovaMarketSystems: scene, camera ve marketExt zorunludur.');
    }

    const scene = params.scene;
    const camera = params.camera;
    const marketExt = params.marketExt;
    const hemiLight = params.hemiLight || null;
    const sunLight = params.sunLight || null;
    const opts = Object.assign({}, DEFAULT_CONFIG, params.options || {});
    const sound = createSoundEngine();
    const supabase = createSupabaseClient();
    supabase.loadConfig(opts.supabase);

    const state = {
      balance: roundMoney(opts.startBalance),
      day: opts.startDay,
      gameMinutes: opts.startMinutes,
      isStoreOpen: false,
      floorStyle: marketExt.config.floorStyle || opts.floorStyle,
      modalOpen: null,
      totalSalesCount: 0,
      dayStats: { soldUnits: 0, customersServed: 0, revenue: 0, expenses: 0, securityBonus: 0, securityPrevented: 0 },
      prices: {},
      unlockedShelves: {},
      unlockedCheckouts: { checkout_1: true, checkout_2: false },
      carriedBox: null
    };
    Object.keys(PRODUCTS).forEach(function (pid) { state.prices[pid] = PRODUCTS[pid].defaultPrice; });
    SHELF_LAYOUT.forEach(function (s) { state.unlockedShelves[s.id] = Boolean(s.unlocked); });

    const systemsRoot = new THREE.Group();
    systemsRoot.name = 'NovaMarketSystemsRoot';
    scene.add(systemsRoot);

    const floorOverlayGroup = new THREE.Group();
    const warehouseGroup = new THREE.Group();
    const shelvesGroup = new THREE.Group();
    const checkoutsGroup = new THREE.Group();
    const customersGroup = new THREE.Group();
    const droppedBoxesGroup = new THREE.Group();
    systemsRoot.add(floorOverlayGroup, warehouseGroup, shelvesGroup, checkoutsGroup, customersGroup, droppedBoxesGroup);

    const extraInteractables = [];
    const shelves = {};
    const checkouts = {};
    const customers = [];
    const droppedBoxes = [];
    const productMaterialsCache = {};
    const boxMaterialCache = {};

    function addCollider(cx, cy, cz, w, h, d, name, active) {
      const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(cx, cy, cz), new THREE.Vector3(w, h, d));
      const col = { box: box, active: active !== false, name: name || 'sys_obj' };
      marketExt.colliders.push(col);
      return col;
    }

    function addBox(parent, w, h, d, mat, x, y, z, cast, recv) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = Boolean(cast);
      m.receiveShadow = recv !== false;
      parent.add(m);
      return m;
    }

    // Her Three.js sürümünde kesin raycast edilen görünmez çarpma alanı materyali
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

    const mats = {
      wallCream: new THREE.MeshStandardMaterial({ color: '#ece7db', roughness: 0.9 }),
      wallGreen: new THREE.MeshStandardMaterial({ color: '#6b8c6e', roughness: 0.85 }),
      trimRed: new THREE.MeshStandardMaterial({ color: '#9e262b', roughness: 0.65 }),
      metalDark: new THREE.MeshStandardMaterial({ color: '#31373e', roughness: 0.45, metalness: 0.55 }),
      metalLight: new THREE.MeshStandardMaterial({ color: '#cfd4d8', roughness: 0.35, metalness: 0.65 }),
      woodDesk: new THREE.MeshStandardMaterial({ color: '#8f653e', roughness: 0.72 }),
      whiteMat: new THREE.MeshStandardMaterial({ color: '#f2f3f0', roughness: 0.5 }),
      cardboardInner: new THREE.MeshStandardMaterial({ color: '#8c6b45', roughness: 0.95, side: THREE.DoubleSide }),
      cardboardFlap: new THREE.MeshStandardMaterial({ color: '#c49d6d', roughness: 0.9, side: THREE.DoubleSide }),
      glassDoor: new THREE.MeshStandardMaterial({ color: '#d9eff8', transparent: true, opacity: 0.25, roughness: 0.08, depthWrite: false, side: THREE.DoubleSide }),
      ledWarm: new THREE.MeshBasicMaterial({ color: '#fff3d1' }),
      conveyor: new THREE.MeshStandardMaterial({ map: createConveyorTexture(THREE), roughness: 0.85 }),
      posIdle: new THREE.MeshStandardMaterial({ color: '#2b323b', roughness: 0.3 }),
      posActive: new THREE.MeshStandardMaterial({ color: '#1b6dc1', emissive: '#0c3f7a', roughness: 0.3 }),
      scannerRed: new THREE.MeshBasicMaterial({ color: '#ff3333' }),
      scannerIdle: new THREE.MeshBasicMaterial({ color: '#3c454f' }),
      alarmGreen: new THREE.MeshBasicMaterial({ color: '#2bd965' }),
      alarmRed: new THREE.MeshBasicMaterial({ color: '#ff2b2b' })
    };

    function getProductMaterial(productId) {
      if (!productMaterialsCache[productId]) {
        const prod = PRODUCTS[productId];
        productMaterialsCache[productId] = new THREE.MeshStandardMaterial({
          map: createProductLabelTexture(THREE, prod),
          roughness: prod.shape === 'can' || prod.shape === 'bottle' ? 0.32 : 0.68,
          metalness: prod.shape === 'can' ? 0.45 : 0.05
        });
      }
      return productMaterialsCache[productId];
    }

    function getBoxSideMaterial(productId) {
      if (!boxMaterialCache[productId]) {
        boxMaterialCache[productId] = new THREE.MeshStandardMaterial({ map: createBoxSideTexture(THREE, PRODUCTS[productId]), roughness: 0.88 });
      }
      return boxMaterialCache[productId];
    }

    function createProductMesh(productId, scaleFactor) {
      const prod = PRODUCTS[productId];
      const sc = scaleFactor || 1.0;
      const g = new THREE.Group();
      const mat = getProductMaterial(productId);
      const sideMat = new THREE.MeshStandardMaterial({ color: prod.primaryColor, roughness: 0.65 });
      const w = prod.size[0], h = prod.size[1], d = prod.size[2];

      if (prod.shape === 'milk') {
        addBox(g, w, h * 0.78, d, [sideMat, sideMat, sideMat, sideMat, mat, mat], 0, h * 0.39, 0, false, false);
        const top = new THREE.Mesh(new THREE.ConeGeometry(w * 0.65, h * 0.24, 4), mats.whiteMat);
        top.rotation.y = Math.PI / 4; top.position.y = h * 0.88; g.add(top);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.025, 8), new THREE.MeshStandardMaterial({ color: '#1b64c9' }));
        cap.position.set(0.02, h * 0.96, 0.02); g.add(cap);
      } else if (prod.shape === 'bottle') {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.5, h * 0.64, 10), mat);
        body.position.y = h * 0.32; g.add(body);
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.22, w * 0.47, h * 0.25, 10), new THREE.MeshStandardMaterial({ color: prod.primaryColor, roughness: 0.25 }));
        neck.position.y = h * 0.76; g.add(neck);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.24, w * 0.24, h * 0.11, 8), new THREE.MeshStandardMaterial({ color: '#ff5c00' }));
        cap.position.y = h * 0.94; g.add(cap);
      } else if (prod.shape === 'can') {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.48, h * 0.92, 12), mat);
        body.position.y = h * 0.46; g.add(body);
        const rimT = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.5, w * 0.5, 0.018, 12), mats.metalLight);
        rimT.position.y = h * 0.92; g.add(rimT);
        const rimB = rimT.clone(); rimB.position.y = 0.009; g.add(rimB);
      } else if (prod.shape === 'jar') {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.48, h * 0.78, 10), mat);
        body.position.y = h * 0.39; g.add(body);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.42, h * 0.20, 10), new THREE.MeshStandardMaterial({ color: prod.accentColor, metalness: 0.65, roughness: 0.28 }));
        lid.position.y = h * 0.88; g.add(lid);
      } else if (prod.shape === 'sugar') {
        addBox(g, w, h * 0.86, d, [sideMat, sideMat, mats.whiteMat, sideMat, mat, mat], 0, h * 0.43, 0, false, false);
        addBox(g, w * 0.88, h * 0.14, d * 0.55, mats.whiteMat, 0, h * 0.93, 0, false, false);
      } else {
        addBox(g, w, h, d, [sideMat, sideMat, sideMat, sideMat, mat, mat], 0, h / 2, 0, false, false);
      }
      if (sc !== 1.0) g.scale.set(sc, sc, sc);
      return g;
    }

    // ---- ZEMİN KATMANI (Parke <-> Seramik) ----
    const woodFloorMat = new THREE.MeshStandardMaterial({ map: createFloorTexture(THREE, 'wood'), roughness: 0.56 });
    const tileFloorMat = new THREE.MeshStandardMaterial({ map: createFloorTexture(THREE, 'tile'), roughness: 0.34 });
    const storeFloorOverlay = new THREE.Mesh(new THREE.PlaneGeometry(11.84, 8.95), state.floorStyle === 'tile' ? tileFloorMat : woodFloorMat);
    storeFloorOverlay.rotation.x = -Math.PI / 2;
    storeFloorOverlay.position.set(0, 0.009, -4.49);
    storeFloorOverlay.receiveShadow = true;
    floorOverlayGroup.add(storeFloorOverlay);

    function setFloorStyle(style) {
      state.floorStyle = style === 'tile' ? 'tile' : 'wood';
      storeFloorOverlay.material = state.floorStyle === 'tile' ? tileFloorMat : woodFloorMat;
      storeFloorOverlay.material.needsUpdate = true;
      showToast('Zemin güncellendi: ' + (state.floorStyle === 'tile' ? 'Gri Seramik' : 'Ahşap Parke'));
      saveLocal();
    }

    // ---- İÇ MEKÂN DEKORU, DEPO, ARA DUVAR, BİLGİSAYAR VE GÜVENLİK KAPISI ----
    addBox(warehouseGroup, 0.06, 0.52, 9.0, mats.wallGreen, -5.88, 3.18, -4.5, false, false);
    addBox(warehouseGroup, 0.06, 0.52, 9.0, mats.wallGreen,  5.88, 3.18, -4.5, false, false);
    addBox(warehouseGroup, 0.07, 0.09, 9.0, mats.trimRed,   -5.88, 2.90, -4.5, false, false);
    addBox(warehouseGroup, 0.07, 0.09, 9.0, mats.trimRed,    5.88, 2.90, -4.5, false, false);

    // Depo ara duvarı (kapı aralığı x: -3.5 .. -2.1)
    addBox(warehouseGroup, 2.5, 3.6, 0.18, mats.wallCream, -4.75, 1.8, -9.0, false, true);
    addBox(warehouseGroup, 8.1, 3.6, 0.18, mats.wallCream,  1.95, 1.8, -9.0, false, true);
    addBox(warehouseGroup, 1.4, 1.3, 0.18, mats.wallCream, -2.80, 2.95, -9.0, false, true);
    addBox(warehouseGroup, 12.0, 0.52, 0.21, mats.wallGreen, 0, 3.18, -8.99, false, false);
    addBox(warehouseGroup, 12.0, 0.09, 0.22, mats.trimRed,   0, 2.90, -8.99, false, false);
    addCollider(-4.75, 1.8, -9.0, 2.5, 3.6, 0.24, 'wh_wall_left');
    addCollider( 1.95, 1.8, -9.0, 8.1, 3.6, 0.24, 'wh_wall_right');

    const whSignMat = new THREE.MeshBasicMaterial({ map: createBannerTexture(THREE, 'DEPO / OFİS', '#2c3138', '#ffffff', 'Sadece Personel') });
    addBox(warehouseGroup, 1.5, 0.42, 0.06, [mats.metalDark, mats.metalDark, mats.metalDark, mats.metalDark, whSignMat, whSignMat], -2.8, 2.56, -8.88, false, false);

    // Depo kapısı (içeri -Z yönüne açılır)
    const whDoorPivot = new THREE.Group();
    whDoorPivot.position.set(-2.1, 0, -9.0);
    warehouseGroup.add(whDoorPivot);
    const whDoorMesh = addBox(whDoorPivot, 1.32, 2.26, 0.06, new THREE.MeshStandardMaterial({ color: '#6b7278', roughness: 0.55 }), -0.66, 1.13, 0, true, true);
    addBox(whDoorPivot, 0.4, 0.4, 0.08, mats.glassDoor, -0.66, 1.55, 0, false, false);
    const whHandle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.14), mats.metalLight);
    whHandle.position.set(-1.14, 1.02, 0.05); whDoorPivot.add(whHandle);

    let isWhDoorOpen = false;
    let whDoorAngle = 0;
    const whDoorCollider = addCollider(-2.8, 1.13, -9.0, 1.4, 2.26, 0.18, 'wh_door');
    function toggleWhDoor() {
      isWhDoorOpen = !isWhDoorOpen;
      whDoorCollider.active = !isWhDoorOpen;
      sound.door();
      showToast(isWhDoorOpen ? 'Depo kapısı açıldı.' : 'Depo kapısı kapandı.');
    }
    whDoorMesh.userData = { interactable: true, type: 'wh_door', label: 'Depo Kapısını Aç / Kapat', onInteract: toggleWhDoor };
    extraInteractables.push(whDoorMesh);

    const whFloor = new THREE.Mesh(new THREE.PlaneGeometry(11.84, 2.9), new THREE.MeshStandardMaterial({ map: createConcreteTexture(THREE), roughness: 0.9 }));
    whFloor.rotation.x = -Math.PI / 2; whFloor.position.set(0, 0.012, -10.52); whFloor.receiveShadow = true;
    warehouseGroup.add(whFloor);
    const whLed = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.35), mats.ledWarm);
    whLed.rotation.x = Math.PI / 2; whLed.position.set(0, 3.56, -10.5); warehouseGroup.add(whLed);

    [
      { x: -3.2, z: -4.4, text: 'İNDİRİM!', bg: '#b0242a', sub: 'Günlük Fırsatlar' },
      { x:  1.8, z: -5.4, text: 'KAMPANYA', bg: '#22663c', sub: 'Uygun Fiyatlar' }
    ].forEach(function (b) {
      const bm = new THREE.MeshBasicMaterial({ map: createBannerTexture(THREE, b.text, b.bg, '#ffffff', b.sub) });
      addBox(warehouseGroup, 1.7, 0.52, 0.04, [mats.metalDark, mats.metalDark, mats.metalDark, mats.metalDark, bm, bm], b.x, 3.02, b.z, false, false);
      addBox(warehouseGroup, 0.025, 0.45, 0.025, mats.metalDark, b.x - 0.65, 3.42, b.z, false, false);
      addBox(warehouseGroup, 0.025, 0.45, 0.025, mats.metalDark, b.x + 0.65, 3.42, b.z, false, false);
    });

    // Depo Sipariş Bilgisayarı
    const pcGroup = new THREE.Group();
    pcGroup.position.set(3.6, 0, -10.8);
    warehouseGroup.add(pcGroup);
    addBox(pcGroup, 1.45, 0.07, 0.72, mats.woodDesk, 0, 0.78, 0, true, true);
    [[-0.65, -0.28], [0.65, -0.28], [-0.65, 0.28], [0.65, 0.28]].forEach(function (p) {
      addBox(pcGroup, 0.06, 0.78, 0.06, mats.metalDark, p[0], 0.39, p[1], false, false);
    });
    const pcScreenCanvas = makeCanvas(256, 160);
    pcScreenCanvas.ctx.fillStyle = '#0d263d'; pcScreenCanvas.ctx.fillRect(0, 0, 256, 160);
    pcScreenCanvas.ctx.fillStyle = '#2da8ff'; pcScreenCanvas.ctx.fillRect(0, 0, 256, 30);
    pcScreenCanvas.ctx.fillStyle = '#ffffff'; pcScreenCanvas.ctx.font = 'bold 17px Arial'; pcScreenCanvas.ctx.textAlign = 'center';
    pcScreenCanvas.ctx.fillText('NOVA OS - SİPARİŞ', 128, 21);
    pcScreenCanvas.ctx.fillStyle = '#73f59b'; pcScreenCanvas.ctx.font = 'bold 19px Arial';
    pcScreenCanvas.ctx.fillText('Toptancı & Geliştirme', 128, 86);
    pcScreenCanvas.ctx.fillStyle = '#ffd166'; pcScreenCanvas.ctx.font = '15px Arial';
    pcScreenCanvas.ctx.fillText('Açmak için dokun', 128, 126);
    const pcScreenMat = new THREE.MeshBasicMaterial({ map: applySRGB(new THREE.CanvasTexture(pcScreenCanvas.canvas), THREE) });
    addBox(pcGroup, 0.62, 0.38, 0.04, [mats.metalDark, mats.metalDark, mats.metalDark, mats.metalDark, pcScreenMat, mats.metalDark], -0.1, 1.09, -0.12, false, false);
    addBox(pcGroup, 0.14, 0.14, 0.08, mats.metalDark, -0.1, 0.87, -0.12, false, false);
    addBox(pcGroup, 0.22, 0.44, 0.42, mats.metalDark, 0.5, 1.03, -0.05, false, false);
    addBox(pcGroup, 0.42, 0.03, 0.15, mats.metalDark, -0.1, 0.83, 0.16, false, false);
    addBox(pcGroup, 0.46, 0.06, 0.46, mats.metalDark, -0.1, 0.48, 0.65, false, false);
    addBox(pcGroup, 0.46, 0.46, 0.05, mats.metalDark, -0.1, 0.72, 0.86, false, false);
    addBox(pcGroup, 0.08, 0.46, 0.08, mats.metalLight, -0.1, 0.23, 0.65, false, false);
    addCollider(3.6, 0.6, -10.8, 1.5, 1.2, 0.8, 'pc_desk');

    const pcInteractMesh = addBox(pcGroup, 1.2, 1.0, 0.85, hitMat, -0.05, 1.05, 0, false, false);
    pcInteractMesh.userData = { interactable: true, type: 'computer', label: 'Sipariş Bilgisayarını Aç', onInteract: openComputerModal };
    extraInteractables.push(pcInteractMesh);

    // Depo rafı
    const rack = new THREE.Group();
    rack.position.set(-0.2, 0, -11.4);
    warehouseGroup.add(rack);
    [-1.1, 0, 1.1].forEach(function (rx) {
      addBox(rack, 0.06, 2.2, 0.06, mats.metalDark, rx, 1.1, -0.28, false, false);
      addBox(rack, 0.06, 2.2, 0.06, mats.metalDark, rx, 1.1,  0.28, false, false);
    });
    [0.25, 0.95, 1.65].forEach(function (ry) { addBox(rack, 2.26, 0.05, 0.60, mats.metalLight, 0, ry, 0, false, true); });
    addCollider(-0.2, 1.1, -11.4, 2.3, 2.2, 0.65, 'wh_rack');

    // Giriş güvenlik alarm kapısı (şiddet içermeyen uyarı sistemi)
    const alarmLeds = [];
    [-0.95, 0.95].forEach(function (gx) {
      const gate = new THREE.Group(); gate.position.set(gx, 0, -0.9); warehouseGroup.add(gate);
      addBox(gate, 0.14, 1.38, 0.42, mats.whiteMat, 0, 0.69, 0, true, true);
      addBox(gate, 0.16, 0.12, 0.46, mats.metalDark, 0, 0.06, 0, false, false);
      alarmLeds.push(addBox(gate, 0.16, 0.12, 0.18, mats.alarmGreen, 0, 1.32, 0, false, false));
      addCollider(gx, 0.7, -0.9, 0.22, 1.4, 0.48, 'alarm_gate');
    });

    // Gece modu için hafif nokta ışıklar (gölgesiz, telefon dostu)
    const streetLampLight = new THREE.PointLight('#ffdca0', 0.15, 18);
    streetLampLight.position.set(-4.8, 4.9, 4.2); scene.add(streetLampLight);
    const storeLight1 = new THREE.PointLight('#fff8eb', 0.4, 14);
    storeLight1.position.set(-2.5, 3.2, -4.5); scene.add(storeLight1);
    const storeLight2 = new THREE.PointLight('#fff8eb', 0.4, 14);
    storeLight2.position.set(3.2, 3.2, -4.5); scene.add(storeLight2);
    const whLight = new THREE.PointLight('#ffeec8', 0.38, 8);
    whLight.position.set(0, 3.1, -10.5); scene.add(whLight);

    // ---- RAFLAR, SOĞUTUCU DOLAP VE FİYAT ETİKETLERİ ----
    const shelfTierYs = [0.46, 0.96, 1.46];
    SHELF_LAYOUT.forEach(function (cfg) {
      const prod = PRODUCTS[cfg.productId];
      const g = new THREE.Group();
      g.position.set(cfg.x, 0, cfg.z);
      g.rotation.y = cfg.rotY;
      g.visible = Boolean(state.unlockedShelves[cfg.id]);
      shelvesGroup.add(g);

      const width = cfg.w, depth = 0.54, height = cfg.isFridge ? 2.15 : 1.92;
      addBox(g, width, height, 0.05, cfg.isFridge ? mats.whiteMat : mats.metalLight, 0, height / 2, -depth / 2 + 0.025, true, true);
      addBox(g, width, 0.14, depth, mats.metalDark, 0, 0.07, 0, true, true);
      addBox(g, 0.06, height, depth, mats.metalDark, -width / 2 + 0.03, height / 2, 0, true, true);
      addBox(g, 0.06, height, depth, mats.metalDark,  width / 2 - 0.03, height / 2, 0, true, true);

      if (cfg.isFridge) {
        addBox(g, width, 0.18, depth + 0.06, new THREE.MeshStandardMaterial({ color: '#1b6dc1', roughness: 0.4 }), 0, height - 0.09, 0.03, false, false);
        const fSign = new THREE.MeshBasicMaterial({ map: createBannerTexture(THREE, 'SOĞUK İÇECEK', '#1b6dc1', '#ffffff', '') });
        addBox(g, width - 0.16, 0.14, 0.02, [mats.metalDark, mats.metalDark, mats.metalDark, mats.metalDark, fSign, mats.metalDark], 0, height - 0.09, depth / 2 + 0.07, false, false);
      }

      shelfTierYs.forEach(function (ty) {
        addBox(g, width - 0.08, 0.04, depth - 0.04, mats.metalLight, 0, ty, 0.01, false, true);
        addBox(g, width - 0.08, 0.04, 0.02, mats.trimRed, 0, ty + 0.03, depth / 2 - 0.02, false, false);
      });

      // Sarı fiyat etiketi: hitMesh'in ÖNÜNDE yer alır, böylece tıklama daima etiketi yakalar
      const tagCanvas = makeCanvas(256, 128);
      const tagTex = applySRGB(new THREE.CanvasTexture(tagCanvas.canvas), THREE);
      const tagMat = new THREE.MeshBasicMaterial({ map: tagTex });
      const tagMesh = addBox(g, 0.42, 0.20, 0.03, [mats.metalDark, mats.metalDark, mats.metalDark, mats.metalDark, tagMat, mats.metalDark], 0, 1.18, depth / 2 + 0.055, false, false);

      const hitMesh = addBox(g, width - 0.04, height - 0.14, depth + 0.02, hitMat, 0, height / 2, 0.01, false, false);

      const rot90 = Math.abs(Math.sin(cfg.rotY)) > 0.5;
      const col = addCollider(cfg.x, height / 2, cfg.z, rot90 ? depth + 0.06 : width + 0.06, height, rot90 ? width + 0.06 : depth + 0.06, 'shelf_' + cfg.id, Boolean(state.unlockedShelves[cfg.id]));

      const slots = [];
      shelfTierYs.forEach(function (ty) {
        [-0.70, -0.24, 0.24, 0.70].forEach(function (lx) {
          slots.push({ x: lx * (width / 2.2), y: ty + 0.02, z: 0.06, mesh: null });
        });
      });

      const shelfObj = {
        id: cfg.id, cfg: cfg, productId: cfg.productId, group: g, collider: col,
        slots: slots, stock: cfg.unlocked ? cfg.starterStock : 0, maxStock: slots.length,
        refreshTag: function () {
          drawPriceTag(tagCanvas.ctx, 256, 128, prod, shelfObj.stock, state.prices[prod.id]);
          tagTex.needsUpdate = true;
        },
        syncMeshes: function () {
          for (let i = 0; i < slots.length; i++) {
            const sl = slots[i];
            if (i < shelfObj.stock) {
              if (!sl.mesh) { sl.mesh = createProductMesh(prod.id, 1.0); sl.mesh.position.set(sl.x, sl.y, sl.z); g.add(sl.mesh); }
              sl.mesh.visible = true;
            } else if (sl.mesh) {
              sl.mesh.visible = false;
            }
          }
          shelfObj.refreshTag();
          hitMesh.userData.label = prod.shortName + ' Rafı (' + shelfObj.stock + '/' + shelfObj.maxStock + ')';
        },
        setUnlocked: function (val) {
          state.unlockedShelves[cfg.id] = Boolean(val);
          g.visible = Boolean(val); col.active = Boolean(val);
          shelfObj.syncMeshes();
        }
      };

      tagMesh.userData = { interactable: true, type: 'price_tag', shelfId: cfg.id, productId: prod.id, label: prod.shortName + ' Fiyat Etiketi', onInteract: function () { openPriceModal(prod.id); } };
      hitMesh.userData = { interactable: true, type: 'shelf', shelfId: cfg.id, productId: prod.id, label: prod.shortName + ' Rafı', onInteract: function () { handleShelfInteract(shelfObj, false); } };

      extraInteractables.push(tagMesh, hitMesh);
      shelves[cfg.id] = shelfObj;
      shelfObj.syncMeshes();
    });

    // ---- KASALAR (Konveyör, Çift Ekran, Barkod, POS) ----
    CHECKOUT_LAYOUT.forEach(function (cfg) {
      const g = new THREE.Group();
      g.position.set(cfg.x, 0, cfg.z);
      g.visible = Boolean(state.unlockedCheckouts[cfg.id]);
      checkoutsGroup.add(g);

      addBox(g, 0.85, 0.86, 2.30, mats.whiteMat, 0, 0.43, 0, true, true);
      addBox(g, 0.89, 0.14, 2.34, mats.metalDark, 0, 0.07, 0, false, false);
      addBox(g, 0.87, 0.06, 2.32, mats.trimRed, 0, 0.72, 0, false, false);
      addBox(g, 0.56, 0.04, 1.38, mats.conveyor, 0, 0.88, -0.42, false, true);
      const scannerStrip = addBox(g, 0.34, 0.045, 0.18, mats.scannerIdle, 0, 0.88, 0.36, false, false);
      addBox(g, 0.68, 0.04, 0.55, mats.metalLight, 0, 0.88, 0.82, false, true);

      const scrCanvas = makeCanvas(256, 192);
      const scrTex = applySRGB(new THREE.CanvasTexture(scrCanvas.canvas), THREE);
      const scrMat = new THREE.MeshBasicMaterial({ map: scrTex });
      addBox(g, 0.06, 0.36, 0.06, mats.metalDark, -0.25, 1.06, 0.36, false, false);
      addBox(g, 0.44, 0.34, 0.05, [mats.metalDark, mats.metalDark, mats.metalDark, mats.metalDark, scrMat, scrMat], -0.25, 1.32, 0.36, false, false);

      addBox(g, 0.06, 0.24, 0.06, mats.metalDark, -0.30, 1.0, -0.05, false, false);
      const posBody = addBox(g, 0.14, 0.18, 0.22, mats.posIdle, -0.30, 1.12, -0.05, false, false);

      const beltItemsGroup = new THREE.Group(); g.add(beltItemsGroup);
      const col = addCollider(cfg.x, 0.6, cfg.z, 0.90, 1.2, 2.34, cfg.id, Boolean(state.unlockedCheckouts[cfg.id]));

      const co = {
        id: cfg.id, cfg: cfg, group: g, collider: col, queue: [], activeCustomer: null,
        beltMeshes: [], scannedCount: 0, total: 0, paymentMethod: 'card', scannerFlash: 0,
        scannerStrip: scannerStrip, posBody: posBody, beltItemsGroup: beltItemsGroup,
        refreshScreen: function () {
          const lines = [];
          if (co.activeCustomer) {
            co.activeCustomer.basket.forEach(function (it, idx) {
              lines.push((idx < co.scannedCount ? '[OK]' : '[  ]') + ' ' + PRODUCTS[it.productId].shortName.slice(0, 8) + ' ' + formatMoney(it.price));
            });
          } else { lines.push('Müşteri bekleniyor...'); }
          const foot = co.activeCustomer
            ? (co.scannedCount < co.activeCustomer.basket.length ? 'Ürünü okutun' : (co.paymentMethod === 'card' ? 'POS KART HAZIR' : 'NAKİT KASA HAZIR'))
            : 'KASA AÇIK';
          drawRegisterScreen(scrCanvas.ctx, 256, 192, 'NOVA KASA #' + (cfg.id === 'checkout_1' ? '1' : '2'), lines, formatMoney(co.total), foot);
          scrTex.needsUpdate = true;
          posBody.material = (co.activeCustomer && co.scannedCount >= co.activeCustomer.basket.length && co.paymentMethod === 'card') ? mats.posActive : mats.posIdle;
        },
        setUnlocked: function (val) { state.unlockedCheckouts[cfg.id] = Boolean(val); g.visible = Boolean(val); col.active = Boolean(val); }
      };

      // counterHit yalnızca alt tezgâh gövdesini (y<=0.88) kaplar; bant üzerindeki ürünler ve POS ayrıca tıklanabilir
      const counterHit = addBox(g, 0.90, 0.88, 2.34, hitMat, 0, 0.44, 0, false, false);
      counterHit.userData = { interactable: true, type: 'checkout', checkoutId: cfg.id, label: 'Kasa #' + (cfg.id === 'checkout_1' ? '1' : '2'), onInteract: function () { handleCheckoutAction(co); } };
      posBody.userData = { interactable: true, type: 'checkout_pos', checkoutId: cfg.id, label: 'POS Terminali', onInteract: function () { handleCheckoutAction(co); } };
      extraInteractables.push(counterHit, posBody);
      checkouts[cfg.id] = co;
      co.refreshScreen();
    });

    function clearCheckoutBelt(co) {
      co.beltMeshes.forEach(function (m) {
        if (m.userData && m.userData.hitChild) {
          const hi = extraInteractables.indexOf(m.userData.hitChild);
          if (hi !== -1) extraInteractables.splice(hi, 1);
        }
        const idx = extraInteractables.indexOf(m);
        if (idx !== -1) extraInteractables.splice(idx, 1);
        co.beltItemsGroup.remove(m);
      });
      co.beltMeshes = []; co.scannedCount = 0; co.total = 0;
    }

    function placeCustomerItemsOnBelt(co, cust) {
      clearCheckoutBelt(co);
      co.activeCustomer = cust;
      co.paymentMethod = Math.random() < 0.55 ? 'card' : 'cash';
      cust.basket.forEach(function (item, idx) {
        const mesh = createProductMesh(item.productId, 0.92);
        mesh.position.set(-0.1 + (idx % 2) * 0.2, 0.90, -0.85 + Math.floor(idx / 2) * 0.34);
        const itemHit = addBox(mesh, 0.24, 0.32, 0.24, hitMat, 0, 0.14, 0, false, false);
        itemHit.userData = { interactable: true, type: 'belt_item', checkoutId: co.id, label: PRODUCTS[item.productId].shortName + ' Okut', onInteract: function () { handleCheckoutAction(co); } };
        extraInteractables.push(itemHit);
        mesh.userData.hitChild = itemHit;
        co.beltItemsGroup.add(mesh);
        co.beltMeshes.push(mesh);
      });
      co.refreshScreen();
    }

    function handleCheckoutAction(co) {
      if (!co.activeCustomer) { showToast('Bu kasada şu an müşteri yok.'); return; }
      const cust = co.activeCustomer;
      if (co.scannedCount < cust.basket.length) {
        const idx = co.scannedCount;
        const item = cust.basket[idx];
        const mesh = co.beltMeshes[idx];
        if (mesh) {
          mesh.position.set(-0.18 + (idx % 2) * 0.32, 0.90, 0.72 + Math.floor(idx / 2) * 0.18);
          if (mesh.userData.hitChild) mesh.userData.hitChild.userData.interactable = false;
        }
        co.scannedCount++;
        co.total = roundMoney(co.total + item.price);
        co.scannerFlash = 0.22; co.scannerStrip.material = mats.scannerRed;
        sound.beep(); co.refreshScreen();
        if (co.scannedCount >= cust.basket.length) {
          showToast(co.paymentMethod === 'card' ? 'Tümü okutuldu! Kart ödemesi için tekrar dokun.' : 'Tümü okutuldu! Nakit kasası açılıyor...');
          if (co.paymentMethod === 'cash') openCashModal(co);
        }
      } else if (co.paymentMethod === 'card') {
        completeCheckoutSale(co);
      } else {
        openCashModal(co);
      }
    }

    function completeCheckoutSale(co) {
      const cust = co.activeCustomer;
      if (!cust) return;
      const revenue = roundMoney(co.total);
      const unitCount = cust.basket.length;
      state.balance = roundMoney(state.balance + revenue);
      state.totalSalesCount++;
      state.dayStats.soldUnits += unitCount;
      state.dayStats.revenue = roundMoney(state.dayStats.revenue + revenue);
      state.dayStats.customersServed++;
      sound.cash();
      showToast('Satış tamamlandı! +' + formatMoney(revenue));

      cust.state = 'EXITING';
      cust.setBadge('Teşekkürler!', '#1f7a3d', '#ffffff');
      cust.waypoints = [[1.1, cust.group.position.z], [1.1, -1.3], [0, -1.2], [0, 0.5], [(Math.random() < 0.5 ? -8.5 : 8.5), 2.8]];
      cust.wpIndex = 0;

      const qi = co.queue.indexOf(cust);
      if (qi !== -1) co.queue.splice(qi, 1);
      co.beltMeshes.forEach(function (m) {
        if (m.userData.hitChild) {
          const hi = extraInteractables.indexOf(m.userData.hitChild);
          if (hi !== -1) extraInteractables.splice(hi, 1);
        }
      });
      co.activeCustomer = null;
      clearCheckoutBelt(co);
      co.refreshScreen();
      advanceCheckoutQueue(co);
      updateHud(); saveLocal();
    }

    function advanceCheckoutQueue(co) {
      co.queue.forEach(function (c, i) {
        c.queueIndex = i;
        const spot = co.cfg.queueSpots[Math.min(i, co.cfg.queueSpots.length - 1)];
        c.waypoints = [[spot[0], spot[1]]]; c.wpIndex = 0;
        c.state = i === 0 ? 'WALKING_TO_COUNTER' : 'WAITING_IN_QUEUE';
      });
    }

    // ---- KOLİ TAŞIMA, KAPAK AÇMA, RAFA DİZME VE BIRAKMA ----
    const heldBoxRoot = new THREE.Group();
    heldBoxRoot.position.set(0.24, -0.34, -0.68);
    heldBoxRoot.rotation.set(0.18, -0.22, 0);
    heldBoxRoot.visible = false;
    camera.add(heldBoxRoot);
    if (!camera.parent) scene.add(camera);

    function buildCarryBoxVisual(productId, count, opened) {
      while (heldBoxRoot.children.length > 0) heldBoxRoot.remove(heldBoxRoot.children[0]);
      const bw = 0.42, bh = 0.28, bd = 0.34, t = 0.015;
      const sideMat = getBoxSideMaterial(productId);
      addBox(heldBoxRoot, bw, t, bd, mats.cardboardInner, 0, -bh / 2, 0, false, false);
      addBox(heldBoxRoot, bw, bh, t, sideMat, 0, 0,  bd / 2, false, false);
      addBox(heldBoxRoot, bw, bh, t, sideMat, 0, 0, -bd / 2, false, false);
      addBox(heldBoxRoot, t, bh, bd, sideMat, -bw / 2, 0, 0, false, false);
      addBox(heldBoxRoot, t, bh, bd, sideMat,  bw / 2, 0, 0, false, false);

      const flaps = {};
      const fFront = new THREE.Group(); fFront.position.set(0, bh / 2, bd / 2); addBox(fFront, bw, t, bd / 2, mats.cardboardFlap, 0, 0, -bd / 4, false, false); heldBoxRoot.add(fFront); flaps.front = fFront;
      const fBack = new THREE.Group();  fBack.position.set(0, bh / 2, -bd / 2); addBox(fBack, bw, t, bd / 2, mats.cardboardFlap, 0, 0, bd / 4, false, false); heldBoxRoot.add(fBack); flaps.back = fBack;
      const fLeft = new THREE.Group();  fLeft.position.set(-bw / 2, bh / 2, 0); addBox(fLeft, bw / 2, t, bd, mats.cardboardFlap, bw / 4, 0, 0, false, false); heldBoxRoot.add(fLeft); flaps.left = fLeft;
      const fRight = new THREE.Group(); fRight.position.set(bw / 2, bh / 2, 0);  addBox(fRight, bw / 2, t, bd, mats.cardboardFlap, -bw / 4, 0, 0, false, false); heldBoxRoot.add(fRight); flaps.right = fRight;

      const innerGroup = new THREE.Group(); heldBoxRoot.add(innerGroup);
      const syncInner = function (cnt) {
        while (innerGroup.children.length > 0) innerGroup.remove(innerGroup.children[0]);
        const visibleCount = Math.min(cnt, 8);
        for (let i = 0; i < visibleCount; i++) {
          const pm = createProductMesh(productId, 0.56);
          pm.position.set(-0.12 + (i % 4) * 0.08, -bh / 2 + 0.02, -0.07 + Math.floor(i / 4) * 0.14);
          innerGroup.add(pm);
        }
      };
      syncInner(count);
      return { flaps: flaps, flapAngle: opened ? 1.95 : 0, syncInner: syncInner };
    }

    function decorateDeliveryBox(mesh, productId, count, opened) {
      const prod = PRODUCTS[productId] || PRODUCTS.tahil_kutu;
      const sideMat = getBoxSideMaterial(prod.id);
      mesh.material = [sideMat, sideMat, mats.cardboardFlap, mats.cardboardInner, sideMat, sideMat];
      mesh.userData = {
        interactable: true, type: 'delivery_box', productId: prod.id, count: count, opened: Boolean(opened),
        label: prod.shortName + ' Kolisi (' + count + ' adet)',
        onInteract: function () { pickupBoxMesh(mesh); }
      };
    }

    function removeBoxFromWorld(mesh) {
      if (mesh.parent) mesh.parent.remove(mesh);
      [marketExt.deliveryBoxes, marketExt.interactables, extraInteractables, droppedBoxes].forEach(function (arr) {
        const i = arr.indexOf(mesh); if (i !== -1) arr.splice(i, 1);
      });
    }

    function pickupBoxMesh(mesh) {
      if (state.carriedBox) { sound.error(); showToast('Elinde zaten bir koli var! Önce bırak veya rafa diz.'); return; }
      const ud = mesh.userData;
      removeBoxFromWorld(mesh);
      const vis = buildCarryBoxVisual(ud.productId, ud.count, ud.opened);
      state.carriedBox = { productId: ud.productId, count: ud.count, opened: Boolean(ud.opened), flaps: vis.flaps, flapAngle: vis.flapAngle, syncInner: vis.syncInner };
      heldBoxRoot.visible = true; sound.pick();
      showToast(PRODUCTS[ud.productId].shortName + ' kolisi alındı (' + ud.count + ' adet). ' + (ud.opened ? 'Rafa yaklaş ve diz!' : 'Koliyi aç!'));
      updateHud();
    }

    function openCarriedBox() {
      if (!state.carriedBox || state.carriedBox.opened) return;
      state.carriedBox.opened = true; sound.open();
      showToast('Koli açıldı! ' + PRODUCTS[state.carriedBox.productId].shortName + ' rafına götür.');
      updateHud();
    }

    function dropCarriedBox() {
      if (!state.carriedBox) return;
      const cb = state.carriedBox;
      const dir = new THREE.Vector3(); camera.getWorldDirection(dir); dir.y = 0;
      if (dir.lengthSq() < 0.001) dir.set(0, 0, -1); dir.normalize();
      let dx = Math.max(-5.5, Math.min(5.5, camera.position.x + dir.x * 1.15));
      let dz = Math.max(-11.4, Math.min(3.5, camera.position.z + dir.z * 1.15));
      let dy = 0.19;
      if (Math.abs(dx - (-0.2)) < 1.25 && dz < -10.5) {
        dx = Math.max(-1.0, Math.min(0.6, dx)); dz = -11.35; dy = 0.44;
      }
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.38), mats.cardboardFlap);
      mesh.position.set(dx, dy, dz); mesh.castShadow = true; mesh.receiveShadow = true;
      decorateDeliveryBox(mesh, cb.productId, cb.count, cb.opened);
      droppedBoxesGroup.add(mesh); droppedBoxes.push(mesh); extraInteractables.push(mesh);
      state.carriedBox = null; heldBoxRoot.visible = false;
      sound.pick(); showToast('Koli bırakıldı.'); updateHud(); saveLocal();
    }

    function handleShelfInteract(shelfObj, placeAll) {
      if (!shelfObj.group.visible) return;
      if (!state.carriedBox) { openPriceModal(shelfObj.productId); return; }
      if (!state.carriedBox.opened) { openCarriedBox(); return; }
      if (state.carriedBox.productId !== shelfObj.productId) { sound.error(); showToast('Bu rafta ' + PRODUCTS[shelfObj.productId].shortName + ' satılıyor!'); return; }
      if (shelfObj.stock >= shelfObj.maxStock) { sound.error(); showToast('Bu raf tamamen dolu!'); return; }
      const qty = placeAll ? Math.min(shelfObj.maxStock - shelfObj.stock, state.carriedBox.count) : 1;
      shelfObj.stock += qty; state.carriedBox.count -= qty;
      shelfObj.syncMeshes(); state.carriedBox.syncInner(state.carriedBox.count); sound.place();
      if (state.carriedBox.count <= 0) {
        state.carriedBox = null; heldBoxRoot.visible = false;
        showToast('Raf dolduruldu! Boş koli geri dönüşüme ayrıldı.');
      } else if (placeAll) {
        showToast(qty + ' adet rafa dizildi. Kolide kalan: ' + state.carriedBox.count);
      }
      updateHud(); saveLocal();
    }

    const rawDeliverySpawn = marketExt.spawnDeliveryBox;
    const origDeliveryList = marketExt.deliveryBoxes.slice();
    function spawnOrganizedBox(boxOpts) {
      const cfg = Object.assign({ productId: 'tahil_kutu', count: 10, opened: false }, boxOpts || {});
      const prod = PRODUCTS[cfg.productId] || PRODUCTS.tahil_kutu;
      const idx = marketExt.deliveryBoxes.length;
      const col = idx % 3, row = Math.floor(idx / 3) % 2, layer = Math.floor(idx / 6);
      const mesh = rawDeliverySpawn({ productId: prod.id, count: cfg.count || prod.boxCount });
      mesh.position.set(marketExt.deliverySpot.x - 0.56 + col * 0.56, 0.19 + layer * 0.39, marketExt.deliverySpot.z - 0.22 + row * 0.48);
      decorateDeliveryBox(mesh, prod.id, cfg.count || prod.boxCount, cfg.opened);
      return mesh;
    }
    marketExt.spawnDeliveryBox = spawnOrganizedBox;

    origDeliveryList.forEach(function (m, i) {
      const pid = (m.userData && PRODUCTS[m.userData.productId]) ? m.userData.productId : (i === 0 ? 'tahil_kutu' : 'sut_kutu');
      const cnt = (m.userData && m.userData.count) ? m.userData.count : PRODUCTS[pid].boxCount;
      decorateDeliveryBox(m, pid, cnt, false);
      m.position.set(marketExt.deliverySpot.x - 0.56 + i * 0.58, 0.19, marketExt.deliverySpot.z);
    });

    // ---- MÜŞTERİ YAPAY ZEKÂSI & GÜVENLİK MINI OLAYI ----
    const shirtColors = ['#3c6ea5', '#b54c56', '#3f8a61', '#c78c31', '#6e4c9c', '#457b9d', '#7d8a3f'];
    let customerSpawnTimer = 2.0;
    let securityAlertActive = null;

    function createCustomerMesh() {
      const g = new THREE.Group();
      const skinMat = new THREE.MeshStandardMaterial({ color: '#e5bc9a', roughness: 0.75 });
      const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColors[Math.floor(Math.random() * shirtColors.length)], roughness: 0.8 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: Math.random() < 0.5 ? '#2f3d4d' : '#4a4a4a', roughness: 0.9 });
      const hairMat = new THREE.MeshStandardMaterial({ color: Math.random() < 0.5 ? '#2b2019' : '#634329', roughness: 0.85 });

      addBox(g, 0.42, 0.56, 0.24, shirtMat, 0, 1.06, 0, true, false);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), skinMat); head.position.set(0, 1.54, 0); head.castShadow = true; g.add(head);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.178, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat); hair.position.set(0, 1.56, 0); g.add(hair);
      const legL = addBox(g, 0.16, 0.74, 0.18, pantsMat, -0.11, 0.37, 0, true, false);
      const legR = addBox(g, 0.16, 0.74, 0.18, pantsMat,  0.11, 0.37, 0, true, false);
      const armL = addBox(g, 0.12, 0.52, 0.13, shirtMat, -0.28, 1.04, 0, false, false);
      const armR = addBox(g, 0.12, 0.52, 0.13, shirtMat,  0.28, 1.04, 0, false, false);
      return { group: g, legL: legL, legR: legR, armL: armL, armR: armR };
    }

    function pickBestCheckout() {
      const openList = Object.keys(checkouts).filter(function (id) { return state.unlockedCheckouts[id]; }).map(function (id) { return checkouts[id]; });
      openList.sort(function (a, b) { return a.queue.length - b.queue.length; });
      return openList[0] || checkouts.checkout_1;
    }

    function resolveSecurityAlert(cust) {
      if (!cust || !cust.isAlert || cust.alertResolved) return;
      cust.alertResolved = true;
      if (cust.alertItem && shelves[PRODUCTS[cust.alertItem].shelfId]) {
        const sh = shelves[PRODUCTS[cust.alertItem].shelfId];
        if (sh.stock < sh.maxStock) { sh.stock++; sh.syncMeshes(); }
      }
      state.balance = roundMoney(state.balance + opts.securityBonus);
      state.dayStats.securityBonus = roundMoney(state.dayStats.securityBonus + opts.securityBonus);
      state.dayStats.securityPrevented++;
      cust.setBadge('Ürün İade Edildi', '#1b6dc1', '#ffffff');
      cust.hitMesh.userData.interactable = false;
      cust.waypoints = [[0, -1.2], [0, 0.5], [8.5, 2.8]]; cust.wpIndex = 0; cust.state = 'EXITING';
      if (securityAlertActive === cust) securityAlertActive = null;
      sound.cash();
      showToast('Güvenlik uyarısı başarılı! +' + formatMoney(opts.securityBonus) + ' bonus');
      updateHud(); saveLocal();
    }

    function routeToExitFromShelf(sh) {
      if (sh.cfg.z < -8.0) return [[sh.cfg.standPos[0], -7.2], [1.1, -7.2], [1.1, -1.3], [0, -1.2], [0, 0.6], [-8.5, 2.8]];
      return [[sh.cfg.aisleX, -4.4], [1.1, -4.4], [1.1, -1.3], [0, -1.2], [0, 0.6], [-8.5, 2.8]];
    }

    function spawnCustomer() {
      if (customers.length >= opts.maxCustomers) return;
      const availableShelves = Object.keys(shelves).map(function (id) { return shelves[id]; }).filter(function (sh) { return sh.group.visible; });
      if (availableShelves.length === 0) return;
      const model = createCustomerMesh();
      model.group.position.set(Math.random() < 0.5 ? -8.5 : 8.5, 0, 2.9);
      customersGroup.add(model.group);
      const targetShelf = availableShelves[Math.floor(Math.random() * availableShelves.length)];
      const hitMesh = addBox(model.group, 0.72, 1.8, 0.65, hitMat, 0, 0.9, 0, false, false);

      // Çarpışmasız giriş rotası
      const enterWps = [[0, 2.8], [0, 0.6], [0, -1.3]];
      if (targetShelf.cfg.z < -8.0) {
        enterWps.push([1.1, -1.3], [1.1, -7.2], [targetShelf.cfg.standPos[0], targetShelf.cfg.standPos[1]]);
      } else {
        enterWps.push([targetShelf.cfg.aisleX, -1.3], [targetShelf.cfg.standPos[0], targetShelf.cfg.standPos[1]]);
      }

      const cust = {
        group: model.group, model: model, hitMesh: hitMesh,
        state: 'WALKING_TO_SHELF', waypoints: enterWps, wpIndex: 0,
        targetShelf: targetShelf, wantQty: 1 + Math.floor(Math.random() * 2),
        basket: [], browseTimer: 0, walkPhase: Math.random() * 6,
        checkout: null, queueIndex: -1, badge: null,
        isAlert: state.totalSalesCount >= 1 && !securityAlertActive && Math.random() < 0.14,
        alertResolved: false, alertItem: null, alertWarnedGate: false,
        setBadge: function (text, bg, fg) {
          if (cust.badge) model.group.remove(cust.badge);
          cust.badge = createBadgeSprite(THREE, text, bg, fg);
          cust.badge.position.set(0, 2.08, 0);
          model.group.add(cust.badge);
        }
      };
      hitMesh.userData = { interactable: false, type: 'alert_customer', label: 'Güvenlik Uyarısı Ver', onInteract: function () { resolveSecurityAlert(cust); } };
      extraInteractables.push(hitMesh);
      customers.push(cust);
    }

    function updateCustomers(dt) {
      let someoneNearDoor = false;
      let gateFlashing = false;
      if (state.isStoreOpen && state.gameMinutes < opts.closeMinutes - 30) {
        customerSpawnTimer -= dt;
        if (customerSpawnTimer <= 0) { spawnCustomer(); customerSpawnTimer = 6.5 + Math.random() * 4.5; }
      }

      for (let i = customers.length - 1; i >= 0; i--) {
        const c = customers[i];
        const pos = c.group.position;
        if (Math.hypot(pos.x, pos.z) < 1.65) someoneNearDoor = true;

        if (c.waypoints && c.wpIndex < c.waypoints.length) {
          const wp = c.waypoints[c.wpIndex];
          const dx = wp[0] - pos.x, dz = wp[1] - pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.14) { c.wpIndex++; }
          else {
            const speed = (c.state === 'ALERT_EXIT') ? 1.32 : 1.55;
            pos.x += (dx / dist) * speed * dt; pos.z += (dz / dist) * speed * dt;
            c.group.rotation.y = Math.atan2(dx, dz);
            c.walkPhase += dt * 9;
            const sw = Math.sin(c.walkPhase) * 0.35;
            c.model.legL.rotation.x = sw; c.model.legR.rotation.x = -sw;
            c.model.armL.rotation.x = -sw * 0.7; c.model.armR.rotation.x = sw * 0.7;
          }
          if (c.state === 'ALERT_EXIT' && !c.alertResolved && pos.z > -3.1 && pos.z < 1.5) {
            gateFlashing = true;
            if (!c.alertWarnedGate) {
              c.alertWarnedGate = true; sound.alert();
              showToast('DİKKAT! Alarm kapısı çalıyor! Uyarmak için şüpheli müşteriye dokun.');
            }
          }
          continue;
        }

        c.model.legL.rotation.x = 0; c.model.legR.rotation.x = 0; c.model.armL.rotation.x = 0; c.model.armR.rotation.x = 0;

        if (c.state === 'WALKING_TO_SHELF') {
          c.state = 'BROWSING'; c.browseTimer = 1.35;
          c.group.rotation.y = Math.atan2(c.targetShelf.cfg.x - pos.x, c.targetShelf.cfg.z - pos.z);
        } else if (c.state === 'BROWSING') {
          c.browseTimer -= dt;
          if (c.browseTimer <= 0) {
            const sh = c.targetShelf;
            const prod = PRODUCTS[sh.productId];
            const price = state.prices[prod.id];
            if (sh.stock <= 0) {
              c.setBadge('Tükendi', '#6e6e6e', '#ffffff'); c.state = 'EXITING'; c.waypoints = routeToExitFromShelf(sh); c.wpIndex = 0;
            } else if (!c.isAlert && price > prod.marketPrice * 1.38) {
              c.setBadge('Çok Pahalı!', '#b5282c', '#ffffff'); c.state = 'EXITING'; c.waypoints = routeToExitFromShelf(sh); c.wpIndex = 0;
            } else if (c.isAlert && !securityAlertActive) {
              sh.stock--; sh.syncMeshes(); securityAlertActive = c; c.alertItem = prod.id;
              c.hitMesh.userData.interactable = true; c.setBadge('! Şüpheli', '#d97a16', '#ffffff');
              c.state = 'ALERT_EXIT'; c.waypoints = routeToExitFromShelf(sh); c.wpIndex = 0;
            } else {
              const take = Math.min(c.wantQty, sh.stock);
              sh.stock -= take; sh.syncMeshes();
              for (let k = 0; k < take; k++) c.basket.push({ productId: prod.id, price: price });
              const co = pickBestCheckout();
              c.checkout = co; c.queueIndex = co.queue.length; co.queue.push(c);
              const spot = co.cfg.queueSpots[Math.min(c.queueIndex, co.cfg.queueSpots.length - 1)];
              c.waypoints = sh.cfg.z < -8.0
                ? [[sh.cfg.standPos[0], -7.2], [1.1, -7.2], [1.1, spot[1]], [spot[0], spot[1]]]
                : [[sh.cfg.aisleX, -4.4], [1.1, -4.4], [1.1, spot[1]], [spot[0], spot[1]]];
              c.wpIndex = 0;
              c.state = c.queueIndex === 0 ? 'WALKING_TO_COUNTER' : 'WAITING_IN_QUEUE';
            }
          }
        } else if (c.state === 'WALKING_TO_COUNTER') {
          if (c.checkout && c.checkout.activeCustomer === null && c.queueIndex === 0) {
            c.group.rotation.y = 0;
            placeCustomerItemsOnBelt(c.checkout, c);
            c.state = 'AT_COUNTER';
          }
        } else if (c.state === 'EXITING' || c.state === 'ALERT_EXIT') {
          if (securityAlertActive === c) securityAlertActive = null;
          const hi = extraInteractables.indexOf(c.hitMesh);
          if (hi !== -1) extraInteractables.splice(hi, 1);
          customersGroup.remove(c.group); customers.splice(i, 1);
        }
      }

      if (someoneNearDoor) marketExt.setDoorOpen(true);
      const flashOn = gateFlashing && Math.floor(performance.now() / 180) % 2 === 0;
      alarmLeds.forEach(function (led) { led.material = flashOn ? mats.alarmRed : mats.alarmGreen; });
    }

    // ---- GÜN / GECE DÖNGÜSÜ ----
    function updateDayNight(dt) {
      if (!state.modalOpen && state.gameMinutes < opts.closeMinutes) {
        state.gameMinutes += dt / opts.secondsPerGameMinute;
        if (state.gameMinutes >= opts.closeMinutes) {
          state.gameMinutes = opts.closeMinutes;
          setStoreOpenUnified(false, true);
          openDayEndModal();
        }
      }
      const h = state.gameMinutes / 60;
      let skyHex = '#8ec5f0', sunInt = 1.32, hemiInt = 0.90, lampInt = 0.05, interiorInt = 0.35;
      if (h < 10) {
        const t = (h - 8) / 2;
        skyHex = '#' + lerpColorHex('#9ecbf0', '#8ec5f0', t).toString(16).padStart(6, '0');
        sunInt = 1.05 + 0.27 * t;
      } else if (h >= 17 && h < 19.5) {
        const t = (h - 17) / 2.5;
        skyHex = '#' + lerpColorHex('#8ec5f0', '#ed9e64', t).toString(16).padStart(6, '0');
        sunInt = 1.30 - 0.65 * t; hemiInt = 0.90 - 0.25 * t; lampInt = 0.2 + 1.1 * t; interiorInt = 0.35 + 0.65 * t;
      } else if (h >= 19.5) {
        const t = Math.min(1, (h - 19.5) / 1.5);
        skyHex = '#' + lerpColorHex('#ed9e64', '#1a2844', t).toString(16).padStart(6, '0');
        sunInt = 0.65 - 0.45 * t; hemiInt = 0.65 - 0.28 * t; lampInt = 1.3 + 0.9 * t; interiorInt = 1.0 + 0.45 * t;
      }
      if (scene.background && scene.background.set) scene.background.set(skyHex);
      if (sunLight) {
        sunLight.intensity = sunInt;
        const arc = Math.max(0, Math.min(1, (h - 6) / 16));
        sunLight.position.set(18 - arc * 36, 8 + Math.sin(arc * Math.PI) * 18, 16);
      }
      if (hemiLight) hemiLight.intensity = hemiInt;
      streetLampLight.intensity = lampInt;
      storeLight1.intensity = interiorInt; storeLight2.intensity = interiorInt;
      whLight.intensity = 0.35 + interiorInt * 0.35;
    }

    // ---- TEK MERKEZLİ MAĞAZA AÇIK / KAPALI KONTROLÜ ----
    function setStoreOpenUnified(open, silent) {
      const val = Boolean(open);
      state.isStoreOpen = val;
      marketExt.setStoreOpen(val);
      updateHud();
      if (!silent) {
        sound.door();
        showToast(val ? 'Market AÇILDI! Müşteriler gelmeye başlayacak.' : 'Market KAPATILDI.');
        saveLocal();
      }
      return val;
    }

    // market-exterior.js içindeki AÇIK/KAPALI tabelasını tek merkeze bağla
    marketExt.interactables.forEach(function (obj) {
      if (obj.userData && obj.userData.type === 'open_sign') {
        obj.userData.onInteract = function () { setStoreOpenUnified(!state.isStoreOpen, false); };
      }
    });

    // ---- KAYIT / YÜKLEME ----
    function buildSavePayload() {
      const shelfStock = {};
      Object.keys(shelves).forEach(function (id) { shelfStock[id] = shelves[id].stock; });
      const pendingBoxes = [];
      marketExt.deliveryBoxes.forEach(function (m) {
        pendingBoxes.push({ productId: m.userData.productId, count: m.userData.count, opened: Boolean(m.userData.opened), loc: 'pad' });
      });
      droppedBoxes.forEach(function (m) {
        pendingBoxes.push({ productId: m.userData.productId, count: m.userData.count, opened: Boolean(m.userData.opened), loc: 'drop', x: m.position.x, y: m.position.y, z: m.position.z });
      });
      return {
        version: 1, storeName: opts.storeName, balance: roundMoney(state.balance), day: state.day,
        gameMinutes: Math.floor(state.gameMinutes), isStoreOpen: state.isStoreOpen,
        floorStyle: state.floorStyle, muted: sound.isMuted(), totalSalesCount: state.totalSalesCount,
        dayStats: Object.assign({}, state.dayStats), prices: Object.assign({}, state.prices),
        unlockedShelves: Object.assign({}, state.unlockedShelves),
        unlockedCheckouts: Object.assign({}, state.unlockedCheckouts),
        shelfStock: shelfStock, pendingBoxes: pendingBoxes
      };
    }

    function applySavePayload(data) {
      if (!data || typeof data !== 'object') return false;
      state.balance = roundMoney(data.balance !== undefined ? data.balance : opts.startBalance);
      state.day = data.day || 1;
      state.gameMinutes = data.gameMinutes !== undefined ? data.gameMinutes : opts.startMinutes;
      setStoreOpenUnified(Boolean(data.isStoreOpen), true);
      state.floorStyle = data.floorStyle === 'tile' ? 'tile' : 'wood';
      storeFloorOverlay.material = state.floorStyle === 'tile' ? tileFloorMat : woodFloorMat;
      if (data.muted !== undefined) sound.setMuted(Boolean(data.muted));
      state.totalSalesCount = data.totalSalesCount || 0;
      if (data.dayStats) state.dayStats = Object.assign(state.dayStats, data.dayStats);
      if (data.prices) Object.assign(state.prices, data.prices);
      if (data.unlockedShelves) Object.keys(data.unlockedShelves).forEach(function (id) { if (shelves[id]) shelves[id].setUnlocked(Boolean(data.unlockedShelves[id])); });
      if (data.unlockedCheckouts) Object.keys(data.unlockedCheckouts).forEach(function (id) { if (checkouts[id]) checkouts[id].setUnlocked(Boolean(data.unlockedCheckouts[id])); });
      if (data.shelfStock) Object.keys(data.shelfStock).forEach(function (id) {
        if (shelves[id]) { shelves[id].stock = Math.max(0, Math.min(shelves[id].maxStock, Number(data.shelfStock[id]) || 0)); shelves[id].syncMeshes(); }
      });
      if (Array.isArray(data.pendingBoxes)) {
        marketExt.deliveryBoxes.slice().forEach(removeBoxFromWorld);
        droppedBoxes.slice().forEach(removeBoxFromWorld);
        data.pendingBoxes.forEach(function (b) {
          if (b.loc === 'drop') {
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.38), mats.cardboardFlap);
            mesh.position.set(b.x || 0, b.y || 0.19, b.z || -10.5); mesh.castShadow = true; mesh.receiveShadow = true;
            decorateDeliveryBox(mesh, b.productId, b.count, b.opened);
            droppedBoxesGroup.add(mesh); droppedBoxes.push(mesh); extraInteractables.push(mesh);
          } else {
            spawnOrganizedBox({ productId: b.productId, count: b.count, opened: b.opened });
          }
        });
      }
      updateHud();
      return true;
    }

    function saveLocal() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(buildSavePayload())); } catch (e) {} }
    function loadLocal() { try { const r = localStorage.getItem(SAVE_KEY); return r ? applySavePayload(JSON.parse(r)) : false; } catch (e) { return false; } }
    function resetAllProgress() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} location.reload(); }

    // ---- HUD & MODALLAR ----
    function injectStyles() {
      if (document.getElementById('nm-styles')) return;
      const css = [
        '#nm-hud{position:fixed;inset:0;pointer-events:none;z-index:40;font-family:system-ui,-apple-system,sans-serif;color:#fff;user-select:none;-webkit-user-select:none}',
        '.nm-top{position:absolute;top:max(10px,env(safe-area-inset-top));left:10px;right:10px;display:flex;justify-content:space-between;align-items:flex-start;gap:6px;flex-wrap:wrap}',
        '.nm-pills{display:flex;gap:6px;flex-wrap:wrap;align-items:center;pointer-events:auto}',
        '.nm-pill{background:rgba(16,22,30,.78);border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(8px);padding:7px 11px;border-radius:12px;font-weight:700;font-size:13px;display:inline-flex;align-items:center;gap:6px;box-shadow:0 4px 14px rgba(0,0,0,.28)}',
        '.nm-money{color:#7ef7a5;font-size:14px}',
        '.nm-status{cursor:pointer;border:none;color:#fff}.nm-status.open{background:rgba(25,135,72,.92)}.nm-status.closed{background:rgba(165,36,42,.92)}',
        '.nm-icon-btn{pointer-events:auto;background:rgba(16,22,30,.82);color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:12px;min-width:40px;height:36px;padding:0 11px;font-size:12px;font-weight:700;cursor:pointer}',
        '#nm-crosshair{position:absolute;top:50%;left:50%;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;border:2px solid rgba(255,255,255,.85);box-shadow:0 0 6px rgba(0,0,0,.7);transition:transform .12s,background .12s}',
        '#nm-crosshair.active{transform:scale(1.55);background:rgba(255,214,70,.9);border-color:#fff}',
        '#nm-target-label{position:absolute;top:calc(50% + 18px);left:50%;transform:translateX(-50%);background:rgba(16,22,30,.84);padding:5px 11px;border-radius:99px;font-size:12px;font-weight:600;opacity:0;transition:opacity .15s;white-space:nowrap}',
        '#nm-target-label.show{opacity:1}',
        '#nm-toast{position:absolute;top:max(58px,calc(env(safe-area-inset-top) + 48px));left:50%;transform:translateX(-50%);background:rgba(16,22,30,.92);border:1px solid rgba(255,255,255,.22);padding:8px 14px;border-radius:13px;font-size:13px;font-weight:600;text-align:center;max-width:88vw;opacity:0;transition:opacity .2s;z-index:60}',
        '#nm-toast.show{opacity:1}',
        '.nm-actions{position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(20px,env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:auto}',
        '.nm-sub-actions{display:flex;gap:8px}',
        '.nm-btn-sub{background:rgba(28,36,48,.9);color:#fff;border:1px solid rgba(255,255,255,.25);padding:9px 14px;border-radius:12px;font-weight:700;font-size:13px;cursor:pointer;display:none}',
        '#nm-action-btn{min-width:144px;min-height:54px;padding:12px 16px;border-radius:16px;border:2px solid rgba(255,255,255,.3);background:rgba(22,30,42,.74);color:rgba(255,255,255,.72);font-size:14px;font-weight:800;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.35)}',
        '#nm-action-btn.ready{background:linear-gradient(135deg,#218848,#196b38);color:#fff;border-color:#88f7b0}',
        '#nm-action-btn.alert{background:linear-gradient(135deg,#d97706,#b45309);color:#fff;border-color:#fde68a}',
        '#nm-action-btn:active{transform:scale(.95)}',
        '#nm-modal-backdrop{position:fixed;inset:0;background:rgba(8,12,18,.75);backdrop-filter:blur(6px);z-index:90;display:none;align-items:center;justify-content:center;padding:14px;font-family:system-ui,-apple-system,sans-serif;color:#f5f7fa}',
        '#nm-modal-backdrop.show{display:flex}',
        '.nm-card{width:min(96vw,520px);max-height:86vh;overflow-y:auto;background:#18202c;border:1px solid rgba(255,255,255,.16);border-radius:18px;padding:16px;box-shadow:0 18px 46px rgba(0,0,0,.55)}',
        '.nm-card h2{margin:0 0 10px 0;font-size:17px;display:flex;justify-content:space-between;align-items:center;gap:8px}',
        '.nm-close{background:#2c384a;color:#fff;border:none;border-radius:10px;padding:6px 12px;font-weight:700;cursor:pointer}',
        '.nm-tabs{display:flex;gap:6px;margin-bottom:12px}',
        '.nm-tab{flex:1;padding:9px 6px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:#232d3d;color:#cbd5e1;font-weight:700;font-size:12px;cursor:pointer}',
        '.nm-tab.active{background:#1d6fa5;color:#fff;border-color:#7cc4fa}',
        '.nm-grid{display:grid;grid-template-columns:1fr;gap:8px}',
        '.nm-item{background:#222d3c;border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:10px;display:flex;justify-content:space-between;align-items:center;gap:10px}',
        '.nm-item-info{font-size:12px;line-height:1.45}.nm-item-title{font-size:14px;font-weight:800;color:#fff}',
        '.nm-btn{background:#1f8a4b;color:#fff;border:none;border-radius:10px;padding:9px 12px;font-weight:700;font-size:13px;cursor:pointer;min-height:40px}',
        '.nm-btn.blue{background:#1f6fa8}.nm-btn.red{background:#a82c32}.nm-btn.gray{background:#3b4759}.nm-btn:disabled{opacity:.45;cursor:not-allowed}',
        '.nm-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}',
        '.nm-input{width:100%;box-sizing:border-box;padding:9px 11px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#0f151e;color:#fff;font-size:13px;margin-top:4px}',
        '.nm-stat-box{background:#111824;border-radius:12px;padding:10px;display:flex;justify-content:space-between;font-size:14px;margin-bottom:6px}',
        '.nm-hint{background:rgba(245,212,66,.14);border:1px solid rgba(245,212,66,.4);border-radius:10px;padding:8px 10px;font-size:12px;color:#fde68a;margin-bottom:10px}'
      ].join('\n');
      const st = document.createElement('style'); st.id = 'nm-styles'; st.textContent = css; document.head.appendChild(st);
    }
    injectStyles();

    const hud = document.createElement('div'); hud.id = 'nm-hud';
    hud.innerHTML =
      '<div class="nm-top">' +
        '<div class="nm-pills">' +
          '<div class="nm-pill nm-money" id="nm-balance">₺350</div>' +
          '<div class="nm-pill" id="nm-clock">G1 08:00</div>' +
          '<button class="nm-pill nm-status closed" id="nm-status-btn" type="button">KAPALI</button>' +
        '</div>' +
        '<div class="nm-pills">' +
          '<button class="nm-icon-btn" id="nm-mute-btn" type="button">Ses: Açık</button>' +
          '<button class="nm-icon-btn" id="nm-menu-btn" type="button">Menü</button>' +
        '</div>' +
      '</div>' +
      '<div id="nm-toast"></div><div id="nm-crosshair"></div><div id="nm-target-label"></div>' +
      '<div class="nm-actions">' +
        '<div class="nm-sub-actions">' +
          '<button class="nm-btn-sub" id="nm-fill-all-btn" type="button">Hepsini Diz</button>' +
          '<button class="nm-btn-sub" id="nm-drop-btn" type="button">Bırak</button>' +
        '</div>' +
        '<button id="nm-action-btn" type="button">Bak / Yaklaş</button>' +
      '</div>';
    document.body.appendChild(hud);

    const modalBackdrop = document.createElement('div'); modalBackdrop.id = 'nm-modal-backdrop';
    modalBackdrop.innerHTML = '<div class="nm-card" id="nm-modal-card"></div>';
    document.body.appendChild(modalBackdrop);

    const elBalance = document.getElementById('nm-balance');
    const elClock = document.getElementById('nm-clock');
    const elStatusBtn = document.getElementById('nm-status-btn');
    const elMuteBtn = document.getElementById('nm-mute-btn');
    const elMenuBtn = document.getElementById('nm-menu-btn');
    const elCrosshair = document.getElementById('nm-crosshair');
    const elTargetLabel = document.getElementById('nm-target-label');
    const elToast = document.getElementById('nm-toast');
    const elActionBtn = document.getElementById('nm-action-btn');
    const elFillAllBtn = document.getElementById('nm-fill-all-btn');
    const elDropBtn = document.getElementById('nm-drop-btn');
    const elModalCard = document.getElementById('nm-modal-card');

    let toastTimer = null;
    function showToast(msg) {
      elToast.textContent = msg; elToast.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { elToast.classList.remove('show'); }, 2700);
    }

    function updateHud() {
      elBalance.textContent = formatMoney(state.balance);
      elClock.textContent = 'G' + state.day + ' ' + formatClock(state.gameMinutes);
      elStatusBtn.textContent = state.isStoreOpen ? 'AÇIK' : 'KAPALI';
      elStatusBtn.classList.toggle('open', state.isStoreOpen);
      elStatusBtn.classList.toggle('closed', !state.isStoreOpen);
      elMuteBtn.textContent = sound.isMuted() ? 'Ses: Kapalı' : 'Ses: Açık';
      elDropBtn.style.display = state.carriedBox ? 'inline-block' : 'none';
    }

    function closeModal() { state.modalOpen = null; modalBackdrop.classList.remove('show'); elModalCard.innerHTML = ''; }
    function openModal(kind, html) { sound.unlock(); state.modalOpen = kind; elModalCard.innerHTML = html; modalBackdrop.classList.add('show'); }

    modalBackdrop.addEventListener('click', function (ev) { if (ev.target === modalBackdrop) closeModal(); });
    elStatusBtn.addEventListener('click', function () { sound.unlock(); setStoreOpenUnified(!state.isStoreOpen, false); });
    elMuteBtn.addEventListener('click', function () { sound.unlock(); sound.toggleMute(); updateHud(); saveLocal(); });
    elMenuBtn.addEventListener('click', openMenuModal);
    elDropBtn.addEventListener('click', function () { sound.unlock(); dropCarriedBox(); });

    let pcTab = 'order';
    function openComputerModal() {
      const renderTab = function () {
        let body = '';
        if (pcTab === 'order') {
          body += '<div class="nm-hint">Sipariş ettiğin koliler dışarıdaki <b>Teslimat Alanı</b>na hemen iner.</div><div class="nm-grid">';
          Object.keys(PRODUCTS).forEach(function (pid) {
            const p = PRODUCTS[pid];
            const sh = shelves[p.shelfId];
            const unlocked = sh && sh.group.visible;
            body += '<div class="nm-item"><div class="nm-item-info"><div class="nm-item-title">' + escapeHtml(p.name) + '</div>' +
              'Koli: ' + p.boxCount + ' adet | Toptan: <b>' + formatMoney(p.boxCost) + '</b><br>' +
              'Rafta: ' + (unlocked ? (sh.stock + '/' + sh.maxStock) : 'Raf Kilitli') + ' | Satış: ' + formatMoney(state.prices[pid]) + '</div>' +
              (unlocked ? '<button class="nm-btn" data-order="' + pid + '" ' + (state.balance < p.boxCost ? 'disabled' : '') + '>Sipariş Ver</button>'
                        : '<button class="nm-btn gray" data-goto-upgrade="1">Rafı Aç</button>') + '</div>';
          });
          body += '</div>';
        } else if (pcTab === 'upgrade') {
          body += '<div class="nm-grid">';
          SHELF_LAYOUT.filter(function (s) { return s.cost > 0; }).forEach(function (s) {
            const open = Boolean(state.unlockedShelves[s.id]);
            body += '<div class="nm-item"><div class="nm-item-info"><div class="nm-item-title">' + escapeHtml(PRODUCTS[s.productId].name) + ' Rafı</div>Yeni ürün çeşidi ekler. Bedel: <b>' + formatMoney(s.cost) + '</b></div>' +
              (open ? '<span style="color:#7ef7a5;font-weight:700;">Açık</span>' : '<button class="nm-btn blue" data-buy-shelf="' + s.id + '" ' + (state.balance < s.cost ? 'disabled' : '') + '>Aç (' + formatMoney(s.cost) + ')</button>') + '</div>';
          });
          CHECKOUT_LAYOUT.filter(function (c) { return c.cost > 0; }).forEach(function (c) {
            const open = Boolean(state.unlockedCheckouts[c.id]);
            body += '<div class="nm-item"><div class="nm-item-info"><div class="nm-item-title">2. Kasa Tezgâhı</div>Müşteri kuyruğunu hızlandırır. Bedel: <b>' + formatMoney(c.cost) + '</b></div>' +
              (open ? '<span style="color:#7ef7a5;font-weight:700;">Açık</span>' : '<button class="nm-btn blue" data-buy-co="' + c.id + '" ' + (state.balance < c.cost ? 'disabled' : '') + '>Aç (' + formatMoney(c.cost) + ')</button>') + '</div>';
          });
          body += '<div class="nm-item"><div class="nm-item-info"><div class="nm-item-title">Zemin Kaplama Teması</div>Şu anki: <b>' + (state.floorStyle === 'tile' ? 'Gri Seramik' : 'Ahşap Parke') + '</b></div><button class="nm-btn blue" id="nm-toggle-floor">Değiştir</button></div></div>';
        } else {
          const sc = supabase.getConfig();
          body += '<div class="nm-hint">Yerel kayıt (<b>localStorage</b>) hep açıktır. Supabase opsiyoneldir. Tarayıcıya ASLA <b>service_role</b> anahtarı girme; yalnızca public <b>anon</b> anahtar kullan.</div>' +
            '<div class="nm-row"><button class="nm-btn" id="nm-save-local">Şimdi Kaydet</button><button class="nm-btn red" id="nm-reset-save">Oyunu Sıfırla</button></div>' +
            '<label style="display:block;margin-top:12px;font-size:12px;">Supabase Project URL</label>' +
            '<input class="nm-input" id="nm-supa-url" placeholder="https://xxxx.supabase.co" value="' + escapeHtml(sc.url) + '">' +
            '<label style="display:block;margin-top:8px;font-size:12px;">Supabase Public Anon Key</label>' +
            '<input class="nm-input" id="nm-supa-key" placeholder="eyJhbG..." value="' + escapeHtml(sc.anonKey) + '">' +
            '<div class="nm-row"><button class="nm-btn blue" id="nm-supa-save-cfg">Ayarları Kaydet</button><button class="nm-btn" id="nm-supa-push">Buluta Kaydet</button><button class="nm-btn gray" id="nm-supa-pull">Buluttan Yükle</button></div>' +
            '<div id="nm-supa-status" style="margin-top:8px;font-size:12px;color:#cbd5e1;"></div>';
        }
        openModal('pc',
          '<h2><span>NOVA OS - Bilgisayar (' + formatMoney(state.balance) + ')</span><button class="nm-close" id="nm-m-close">Kapat</button></h2>' +
          '<div class="nm-tabs">' +
            '<button class="nm-tab ' + (pcTab === 'order' ? 'active' : '') + '" data-tab="order">Toptancı Sipariş</button>' +
            '<button class="nm-tab ' + (pcTab === 'upgrade' ? 'active' : '') + '" data-tab="upgrade">Geliştir & Tema</button>' +
            '<button class="nm-tab ' + (pcTab === 'cloud' ? 'active' : '') + '" data-tab="cloud">Kayıt / Supabase</button>' +
          '</div>' + body
        );
        document.getElementById('nm-m-close').onclick = closeModal;
        elModalCard.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { pcTab = b.getAttribute('data-tab'); renderTab(); }; });
        elModalCard.querySelectorAll('[data-order]').forEach(function (b) {
          b.onclick = function () {
            const pid = b.getAttribute('data-order'); const p = PRODUCTS[pid];
            if (state.balance < p.boxCost) { sound.error(); return; }
            state.balance = roundMoney(state.balance - p.boxCost);
            state.dayStats.expenses = roundMoney(state.dayStats.expenses + p.boxCost);
            spawnOrganizedBox({ productId: pid, count: p.boxCount, opened: false });
            sound.order(); showToast(p.shortName + ' kolisi kaldırıma teslim edildi!');
            supabase.logOrder(state.day, pid, 1, p.boxCost).catch(function () {});
            saveLocal(); updateHud(); renderTab();
          };
        });
        elModalCard.querySelectorAll('[data-goto-upgrade]').forEach(function (b) { b.onclick = function () { pcTab = 'upgrade'; renderTab(); }; });
        elModalCard.querySelectorAll('[data-buy-shelf]').forEach(function (b) {
          b.onclick = function () {
            const sid = b.getAttribute('data-buy-shelf'); const cfg = SHELF_LAYOUT.find(function (x) { return x.id === sid; });
            if (!cfg || state.balance < cfg.cost) return;
            state.balance = roundMoney(state.balance - cfg.cost); state.dayStats.expenses = roundMoney(state.dayStats.expenses + cfg.cost);
            shelves[sid].setUnlocked(true); sound.order(); showToast(PRODUCTS[cfg.productId].shortName + ' rafı açıldı!');
            saveLocal(); updateHud(); renderTab();
          };
        });
        elModalCard.querySelectorAll('[data-buy-co]').forEach(function (b) {
          b.onclick = function () {
            const cid = b.getAttribute('data-buy-co'); const cfg = CHECKOUT_LAYOUT.find(function (x) { return x.id === cid; });
            if (!cfg || state.balance < cfg.cost) return;
            state.balance = roundMoney(state.balance - cfg.cost); state.dayStats.expenses = roundMoney(state.dayStats.expenses + cfg.cost);
            checkouts[cid].setUnlocked(true); sound.order(); showToast('2. Kasa hizmete açıldı!');
            saveLocal(); updateHud(); renderTab();
          };
        });
        const tf = document.getElementById('nm-toggle-floor'); if (tf) tf.onclick = function () { setFloorStyle(state.floorStyle === 'tile' ? 'wood' : 'tile'); renderTab(); };
        const sl = document.getElementById('nm-save-local'); if (sl) sl.onclick = function () { saveLocal(); showToast('Oyun bu cihaza kaydedildi.'); };
        const rs = document.getElementById('nm-reset-save'); if (rs) rs.onclick = function () { if (confirm('Tüm ilerleme silinsin mi?')) resetAllProgress(); };
        const scBtn = document.getElementById('nm-supa-save-cfg');
        if (scBtn) {
          const stEl = document.getElementById('nm-supa-status');
          scBtn.onclick = function () {
            supabase.saveConfig(document.getElementById('nm-supa-url').value, document.getElementById('nm-supa-key').value);
            stEl.textContent = supabase.isConfigured() ? 'Ayarlar kaydedildi. Buluta kaydedebilirsin.' : 'Geçerli https:// URL ve anon key gir.';
          };
          document.getElementById('nm-supa-push').onclick = function () {
            stEl.textContent = 'Buluta gönderiliyor...';
            supabase.saveSnapshot(buildSavePayload())
              .then(function () { stEl.textContent = 'Bulut kaydı başarılı!'; showToast('Supabase kaydı tamamlandı.'); })
              .catch(function (err) { stEl.textContent = 'Hata: ' + err.message; });
          };
          document.getElementById('nm-supa-pull').onclick = function () {
            stEl.textContent = 'Buluttan yükleniyor...';
            supabase.loadSnapshot()
              .then(function (data) {
                if (!data) { stEl.textContent = 'Bulutta henüz kayıt bulunamadı.'; return; }
                applySavePayload(data); saveLocal(); stEl.textContent = 'Bulut kaydı yüklendi!'; showToast('Kayıt Supabase üzerinden yüklendi.');
              })
              .catch(function (err) { stEl.textContent = 'Hata: ' + err.message; });
          };
        }
      };
      renderTab();
    }

    function openPriceModal(productId) {
      const prod = PRODUCTS[productId]; const sh = shelves[prod.shelfId];
      let draft = state.prices[productId];
      const unitCost = roundMoney(prod.boxCost / prod.boxCount);
      const render = function () {
        const ratio = draft / prod.marketPrice;
        const demand = ratio <= 0.9 ? '<span style="color:#7ef7a5;">Ucuz (Çok Hızlı Satış)</span>' : (ratio <= 1.35 ? '<span style="color:#fde68a;">Dengeli (Normal Talep)</span>' : '<span style="color:#f87171;">Pahalı (Müşteri Vazgeçebilir!)</span>');
        openModal('price',
          '<h2><span>' + escapeHtml(prod.name) + ' - Fiyat</span><button class="nm-close" id="nm-p-close">X</button></h2>' +
          '<div class="nm-stat-box"><span>Birim Maliyet</span><b>' + formatMoney(unitCost) + '</b></div>' +
          '<div class="nm-stat-box"><span>Piyasa Fiyatı</span><b>' + formatMoney(prod.marketPrice) + '</b></div>' +
          '<div class="nm-stat-box"><span>Satış Tahmini</span>' + demand + '</div>' +
          '<div style="text-align:center;font-size:32px;font-weight:900;color:#fde68a;margin:12px 0;">' + formatMoney(draft) + '</div>' +
          '<div class="nm-row" style="justify-content:center;"><button class="nm-btn gray" data-adj="-5">-5</button><button class="nm-btn gray" data-adj="-1">-1</button><button class="nm-btn gray" data-adj="1">+1</button><button class="nm-btn gray" data-adj="5">+5</button></div>' +
          '<div class="nm-row" style="justify-content:flex-end;margin-top:16px;"><button class="nm-btn gray" id="nm-p-cancel">İptal</button><button class="nm-btn" id="nm-p-save">Fiyatı Kaydet</button></div>'
        );
        document.getElementById('nm-p-close').onclick = closeModal;
        document.getElementById('nm-p-cancel').onclick = closeModal;
        elModalCard.querySelectorAll('[data-adj]').forEach(function (b) { b.onclick = function () { draft = Math.max(1, roundMoney(draft + Number(b.getAttribute('data-adj')))); render(); }; });
        document.getElementById('nm-p-save').onclick = function () { state.prices[productId] = draft; if (sh) sh.refreshTag(); sound.place(); showToast(prod.shortName + ' yeni fiyatı: ' + formatMoney(draft)); closeModal(); saveLocal(); };
      };
      render();
    }

    function openCashModal(co) {
      const due = roundMoney(co.total);
      const bills = [10, 20, 50, 100, 200];
      const tendered = bills.find(function (b) { return b >= due; }) || Math.ceil(due / 10) * 10;
      const expectedChange = roundMoney(tendered - due);
      let given = 0;
      const render = function () {
        const diff = roundMoney(given - expectedChange);
        openModal('cash',
          '<h2><span>Nakit Ödeme - Kasa</span><button class="nm-close" id="nm-c-close">Beklet</button></h2>' +
          '<div class="nm-stat-box"><span>Sepet Tutarı</span><b>' + formatMoney(due) + '</b></div>' +
          '<div class="nm-stat-box"><span>Müşterinin Verdiği</span><b>' + formatMoney(tendered) + '</b></div>' +
          '<div class="nm-stat-box"><span>Verilecek Para Üstü</span><b style="color:#fde68a;">' + formatMoney(expectedChange) + '</b></div>' +
          '<div class="nm-stat-box"><span>Seçilen Para Üstü</span><b style="color:' + (Math.abs(diff) < 0.01 ? '#7ef7a5' : '#fff') + ';">' + formatMoney(given) + '</b></div>' +
          '<div class="nm-row" style="justify-content:center;">' + [1, 5, 10, 20, 50].map(function (v) { return '<button class="nm-btn blue" data-add="' + v + '">+' + v + '</button>'; }).join('') + '<button class="nm-btn gray" id="nm-c-clear">Temizle</button></div>' +
          '<div class="nm-row" style="justify-content:space-between;margin-top:16px;"><button class="nm-btn gray" id="nm-c-exact">Tam Tutar</button><button class="nm-btn" id="nm-c-done">Ödemeyi Tamamla</button></div>'
        );
        document.getElementById('nm-c-close').onclick = closeModal;
        document.getElementById('nm-c-clear').onclick = function () { given = 0; render(); };
        document.getElementById('nm-c-exact').onclick = function () { given = expectedChange; render(); };
        elModalCard.querySelectorAll('[data-add]').forEach(function (b) { b.onclick = function () { given = roundMoney(given + Number(b.getAttribute('data-add'))); render(); }; });
        document.getElementById('nm-c-done').onclick = function () {
          if (Math.abs(given - expectedChange) > 0.01) { sound.error(); showToast('Para üstü eksik veya fazla! Hedef: ' + formatMoney(expectedChange)); return; }
          closeModal(); completeCheckoutSale(co);
        };
      };
      render();
    }

    function openDayEndModal() {
      const ds = state.dayStats;
      const net = roundMoney(ds.revenue + ds.securityBonus - ds.expenses);
      supabase.saveDailyReport({ day: state.day, soldUnits: ds.soldUnits, customersServed: ds.customersServed, revenue: ds.revenue, expenses: ds.expenses, securityBonus: ds.securityBonus }).catch(function () {});
      saveLocal();
      openModal('dayEnd',
        '<h2><span>Gün Sonu Raporu - Gün ' + state.day + '</span></h2>' +
        '<div class="nm-stat-box"><span>Hizmet Verilen Müşteri</span><b>' + ds.customersServed + '</b></div>' +
        '<div class="nm-stat-box"><span>Satılan Ürün Adedi</span><b>' + ds.soldUnits + '</b></div>' +
        '<div class="nm-stat-box"><span>Toplam Ciro</span><b style="color:#7ef7a5;">+' + formatMoney(ds.revenue) + '</b></div>' +
        '<div class="nm-stat-box"><span>Toptancı & Yatırım Gideri</span><b style="color:#f87171;">-' + formatMoney(ds.expenses) + '</b></div>' +
        '<div class="nm-stat-box"><span>Güvenlik Bonusu (' + ds.securityPrevented + ' olay)</span><b style="color:#7cc4fa;">+' + formatMoney(ds.securityBonus) + '</b></div>' +
        '<div class="nm-stat-box"><span>Net Günlük Kâr</span><b style="color:' + (net >= 0 ? '#7ef7a5' : '#f87171') + ';">' + formatMoney(net) + '</b></div>' +
        '<div class="nm-row" style="justify-content:flex-end;margin-top:14px;"><button class="nm-btn" id="nm-next-day">Yeni Güne Başla (Gün ' + (state.day + 1) + ')</button></div>'
      );
      document.getElementById('nm-next-day').onclick = function () {
        customers.slice().forEach(function (c) {
          const hi = extraInteractables.indexOf(c.hitMesh); if (hi !== -1) extraInteractables.splice(hi, 1);
          customersGroup.remove(c.group);
        });
        customers.length = 0;
        Object.keys(checkouts).forEach(function (cid) { checkouts[cid].queue = []; checkouts[cid].activeCustomer = null; clearCheckoutBelt(checkouts[cid]); checkouts[cid].refreshScreen(); });
        securityAlertActive = null; state.day++; state.gameMinutes = opts.startMinutes;
        state.dayStats = { soldUnits: 0, customersServed: 0, revenue: 0, expenses: 0, securityBonus: 0, securityPrevented: 0 };
        closeModal(); updateHud(); saveLocal(); showToast('Gün ' + state.day + ' başladı! Mağazayı açabilirsin.');
      };
    }

    function openMenuModal() {
      openModal('menu',
        '<h2><span>NOVA MARKET - Menü</span><button class="nm-close" id="nm-mn-close">Kapat</button></h2>' +
        '<div class="nm-hint"><b>Kontroller:</b> Sol alt joystick ile yürü, sağ alanı sürükleyerek etrafa bak. Nesnelere doğrudan dokunabilir veya sağ alt aksiyon butonunu kullanabilirsin.</div>' +
        '<div class="nm-grid">' +
          '<button class="nm-btn blue" id="nm-mn-pc">Sipariş / Geliştirme / Supabase Paneli</button>' +
          '<button class="nm-btn gray" id="nm-mn-floor">Zemin Değiştir (' + (state.floorStyle === 'tile' ? 'Seramik → Parke' : 'Parke → Seramik') + ')</button>' +
          '<button class="nm-btn" id="nm-mn-save">Şimdi Yerel Kaydet</button>' +
          '<button class="nm-btn red" id="nm-mn-endday">Günü Bitir ve Raporu Gör</button>' +
        '</div>'
      );
      document.getElementById('nm-mn-close').onclick = closeModal;
      document.getElementById('nm-mn-pc').onclick = function () { pcTab = 'order'; openComputerModal(); };
      document.getElementById('nm-mn-floor').onclick = function () { setFloorStyle(state.floorStyle === 'tile' ? 'wood' : 'tile'); closeModal(); };
      document.getElementById('nm-mn-save').onclick = function () { saveLocal(); showToast('Oyun kaydedildi.'); closeModal(); };
      document.getElementById('nm-mn-endday').onclick = function () { setStoreOpenUnified(false, true); openDayEndModal(); };
    }

    // ---- AKILLI HEDEFLEME & RAYCASTER ----
    const raycaster = new THREE.Raycaster();
    let currentTarget = null;
    let currentFillShelf = null;

    function isObjectEffectivelyVisible(obj) {
      let cur = obj; while (cur) { if (!cur.visible) return false; cur = cur.parent; } return true;
    }

    function getAllInteractables() {
      const list = [];
      marketExt.interactables.forEach(function (o) { if (o && o.userData && o.userData.interactable !== false) list.push(o); });
      extraInteractables.forEach(function (o) { if (o && o.userData && o.userData.interactable !== false && isObjectEffectivelyVisible(o)) list.push(o); });
      return list;
    }

    function resolveTarget() {
      raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
      const hits = raycaster.intersectObjects(getAllInteractables(), false);
      if (hits.length > 0 && hits[0].distance <= 3.9) return hits[0].object;
      if (securityAlertActive && !securityAlertActive.alertResolved && camera.position.distanceTo(securityAlertActive.group.position) < 4.2) {
        return securityAlertActive.hitMesh;
      }
      return null;
    }

    function updateSmartActionButton() {
      currentFillShelf = null;
      const aimed = resolveTarget();
      currentTarget = aimed;
      elActionBtn.classList.remove('ready', 'alert');
      elFillAllBtn.style.display = 'none';

      if (state.carriedBox && !state.carriedBox.opened) {
        elActionBtn.textContent = 'Koliyi Aç'; elActionBtn.classList.add('ready');
        elCrosshair.classList.toggle('active', Boolean(aimed));
        elTargetLabel.textContent = aimed ? aimed.userData.label : ''; elTargetLabel.classList.toggle('show', Boolean(aimed));
        return;
      }

      if (state.carriedBox && state.carriedBox.opened && aimed && aimed.userData.type === 'shelf') {
        const sh = shelves[aimed.userData.shelfId];
        if (sh && sh.productId === state.carriedBox.productId && sh.stock < sh.maxStock) {
          currentFillShelf = sh;
          elActionBtn.textContent = 'Rafa Diz (' + state.carriedBox.count + ')'; elActionBtn.classList.add('ready');
          elFillAllBtn.style.display = 'inline-block';
          elCrosshair.classList.add('active');
          elTargetLabel.textContent = PRODUCTS[sh.productId].shortName + ' Rafı (' + sh.stock + '/' + sh.maxStock + ')';
          elTargetLabel.classList.add('show');
          return;
        }
      }

      if (aimed) {
        const ud = aimed.userData;
        elCrosshair.classList.add('active');
        elTargetLabel.textContent = ud.label || 'Etkileşim'; elTargetLabel.classList.add('show');
        if (ud.type === 'alert_customer') { elActionBtn.textContent = 'Güvenlik Uyarısı'; elActionBtn.classList.add('alert'); }
        else if (ud.type === 'door') { elActionBtn.textContent = 'Kapıyı Aç / Kapat'; elActionBtn.classList.add('ready'); }
        else if (ud.type === 'wh_door') { elActionBtn.textContent = 'Depo Kapısı'; elActionBtn.classList.add('ready'); }
        else if (ud.type === 'open_sign') { elActionBtn.textContent = state.isStoreOpen ? 'Marketi Kapat' : 'Marketi Aç'; elActionBtn.classList.add('ready'); }
        else if (ud.type === 'delivery_box') { elActionBtn.textContent = 'Koliyi Al'; elActionBtn.classList.add('ready'); }
        else if (ud.type === 'computer') { elActionBtn.textContent = 'Bilgisayarı Aç'; elActionBtn.classList.add('ready'); }
        else if (ud.type === 'price_tag' || ud.type === 'shelf') { elActionBtn.textContent = 'Fiyat Düzenle'; elActionBtn.classList.add('ready'); }
        else if (ud.type === 'checkout' || ud.type === 'checkout_pos' || ud.type === 'belt_item') {
          const co = checkouts[ud.checkoutId];
          if (co && co.activeCustomer) {
            elActionBtn.textContent = co.scannedCount < co.activeCustomer.basket.length ? 'Ürünü Okut' : (co.paymentMethod === 'card' ? 'POS Ödeme Al' : 'Nakit Kasa Aç');
            elActionBtn.classList.add('ready');
          } else { elActionBtn.textContent = 'Kasa Boş'; }
        }
      } else {
        elCrosshair.classList.remove('active'); elTargetLabel.classList.remove('show');
        elActionBtn.textContent = state.carriedBox ? 'Rafa Yaklaş' : 'Bak / Yaklaş';
      }
    }

    function triggerPrimaryAction() {
      sound.unlock();
      if (state.modalOpen) return;
      if (state.carriedBox && !state.carriedBox.opened) { openCarriedBox(); return; }
      if (currentTarget && currentTarget.userData && typeof currentTarget.userData.onInteract === 'function') {
        currentTarget.userData.onInteract();
      }
    }

    elActionBtn.addEventListener('click', triggerPrimaryAction);
    elFillAllBtn.addEventListener('click', function () { sound.unlock(); if (currentFillShelf) handleShelfInteract(currentFillShelf, true); });

    function handleTapAt(ndcX, ndcY) {
      sound.unlock();
      if (state.modalOpen) return false;
      raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
      const hits = raycaster.intersectObjects(getAllInteractables(), false);
      if (hits.length > 0 && hits[0].distance <= 4.8) {
        const obj = hits[0].object;
        if (obj.userData && typeof obj.userData.onInteract === 'function') { obj.userData.onInteract(); return true; }
      }
      return false;
    }

    // ---- ANA DÖNGÜ ----
    let saveTimer = 0, bobTimer = 0;
    function update(rawDt, isMoving) {
      const dt = Math.min(0.05, Math.max(0.001, rawDt || 0.016));
      whDoorAngle += ((isWhDoorOpen ? -1.48 : 0) - whDoorAngle) * Math.min(1, dt * 8);
      whDoorPivot.rotation.y = whDoorAngle;

      if (state.carriedBox) {
        const cb = state.carriedBox;
        cb.flapAngle += ((cb.opened ? 1.95 : 0) - cb.flapAngle) * Math.min(1, dt * 9);
        cb.flaps.front.rotation.x = cb.flapAngle; cb.flaps.back.rotation.x = -cb.flapAngle;
        cb.flaps.left.rotation.z = cb.flapAngle; cb.flaps.right.rotation.z = -cb.flapAngle;
        if (isMoving) bobTimer += dt * 10;
        heldBoxRoot.position.y = -0.34 + Math.sin(bobTimer) * (isMoving ? 0.018 : 0.004);
      }

      Object.keys(checkouts).forEach(function (cid) {
        const co = checkouts[cid];
        if (co.scannerFlash > 0) { co.scannerFlash -= dt; if (co.scannerFlash <= 0) co.scannerStrip.material = mats.scannerIdle; }
      });

      if (!state.modalOpen) { updateCustomers(dt); updateDayNight(dt); updateSmartActionButton(); }
      saveTimer += dt; if (saveTimer >= 25) { saveTimer = 0; saveLocal(); }
      elClock.textContent = 'G' + state.day + ' ' + formatClock(state.gameMinutes);
    }

    const loaded = loadLocal();
    updateHud();
    if (loaded) showToast('Kayıtlı oyunun yüklendi! (Gün ' + state.day + ')');

    return {
      state, products: PRODUCTS, shelves, checkouts, sound, supabase,
      update, handleTapAt, triggerPrimaryAction, dropCarriedBox,
      openComputerModal, openMenuModal, setFloorStyle, setStoreOpenUnified,
      saveLocal, loadLocal, unlockAudio: sound.unlock, spawnDeliveryBox: spawnOrganizedBox
    };
  }

  global.NovaMarketSystems = { PRODUCTS: PRODUCTS, create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.NovaMarketSystems;
})(typeof window !== 'undefined' ? window : globalThis);
