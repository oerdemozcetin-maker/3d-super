/**
 * NOVA MARKET - Aşama 1: Dış Cephe, Sokak, Vitrin, Etkileşimli Kapı ve Teslimat Alanı
 * ------------------------------------------------------------------------------------
 * Ölçek: 1 birim = 1 metre
 * Koordinat Sistemi:
 *   - Market ön cam duvarı : z = 0
 *   - Sokak / kaldırım     : z > 0 (+Z yönü dışarısı)
 *   - Market iç mekânı     : z < 0 (-Z yönü içerisi, 0 ile -12 m arası)
 *   - Kaldırım / iç zemin  : y = 0 (asfalt yol y = -0.15 m)
 *
 * Kullanım:
 *   1. index.html dosyasına Three.js <script> etiketinden hemen sonra ekle:
 *        <script src="market-exterior.js?v=1"></script>
 *   2. Sahne (scene) oluştuktan sonra çalıştır:
 *        const marketExt = MarketExterior.createMarketExterior(scene, {
 *          floorStyle: 'wood', // 'wood' (parke) veya 'tile' (gri seramik)
 *          onStatusChange: (acikMi) => console.log('Market:', acikMi ? 'AÇIK' : 'KAPALI'),
 *          onBoxInteract: (koliMesh) => console.log('Koli:', koliMesh.userData)
 *        });
 *   3. Oyun döngüsünde (animate / requestAnimationFrame):
 *        marketExt.update(deltaSeconds);
 *   4. FPS çarpışma kontrolünde:
 *        if (!marketExt.collidesAt(yeniX, yeniZ, 0.35)) { ... }
 *   5. Raycaster dokunma / tıklama kontrolünde:
 *        const hits = raycaster.intersectObjects(marketExt.interactables, false);
 *        if (hits.length > 0 && hits[0].object.userData.onInteract) {
 *          hits[0].object.userData.onInteract();
 *        }
 */

(function (global) {
  'use strict';

  // ---- ORTAK TASARIM VE ÖLÇÜ AYARLARI (Sonraki aşamalar da burayı okuyabilir) ----
  const MARKET_CONFIG = {
    brandName: 'NOVA MARKET',
    storeWidth: 12.0,          // Market ön cephe genişliği (m)
    storeDepth: 12.0,          // Market iç derinliği (m)
    storeHeight: 3.6,          // İç tavan yüksekliği (m)
    doorWidth: 1.3,            // Giriş kapısı genişliği (m)
    doorHeight: 2.3,           // Giriş kapısı yüksekliği (m)
    sidewalkDepth: 4.0,        // Kaldırım derinliği (m)
    roadDepth: 9.0,            // Asfalt yol genişliği (m)
    floorStyle: 'wood',        // 'wood' (sıcak parke) veya 'tile' (açık gri seramik)
    includeInteriorShell: true,// Vitrin arkasının boş görünmemesi için geçici iç kabuk
    quality: 'mobile',         // 'mobile' (telefon dostu gölge) veya 'high'
    colors: {
      brandRed: '#9e262b',     // Tabela ve kurumsal vurgu rengi
      frameDark: '#2c3138',    // Vitrin doğramaları, kapı ve metal aksam
      centerStone: '#c5beb4',  // Market binasının üst kat taş cephesi
      leftBrick: '#a45b47',    // Sol yan bina tuğla tonu
      rightPlaster: '#c6ba9f', // Sağ yan bina sıva tonu
      wallCream: '#e8e5dc',    // İç duvar rengi
      woodFloor: '#b68553',    // İç ahşap parke rengi
      tileFloor: '#d8dce0',    // Alternatif gri seramik zemin rengi
      asphalt: '#3e4247',      // Asfalt rengi
      sidewalk: '#b8b7b2'      // Kaldırım taşı rengi
    }
  };

  // Three.js eski (r128) ve yeni (r152+) sürümlerinde renk uzayı uyumluluğu
  function applySRGB(tex, THREE) {
    if (THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    } else if (THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    return tex;
  }

  function makeCanvas(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return { canvas, ctx: canvas.getContext('2d') };
  }

  // ---- PROSEDÜREL DOKU (CANVAS TEXTURE) ÜRETİCİLERİ ----
  function createBrickTexture(THREE, baseHex, mortarHex, repeatX, repeatY) {
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = mortarHex;
    ctx.fillRect(0, 0, 256, 256);

    const rows = 8;
    const cols = 4;
    const bh = 256 / rows;
    const bw = 256 / cols;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw / 2);
      for (let c = -1; c <= cols; c++) {
        // Hafif ton farklarıyla doğal tuğla görüntüsü
        const shade = ((r * 13 + c * 29) % 18) - 9;
        ctx.fillStyle = shiftHex(baseHex, shade);
        ctx.fillRect(c * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    return applySRGB(tex, THREE);
  }

  function createTileTexture(THREE, baseHex, lineHex, repeatX, repeatY, noiseAmount) {
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);

    // Hafif doku tanecikleri
    const count = noiseAmount || 400;
    for (let i = 0; i < count; i++) {
      const x = (i * 73) % 256;
      const y = (i * 151) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(x, y, 3, 3);
    }

    ctx.strokeStyle = lineHex;
    ctx.lineWidth = 4;
    const step = 128;
    for (let p = 0; p <= 256; p += step) {
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    return applySRGB(tex, THREE);
  }

  function createWoodFloorTexture(THREE, baseHex, repeatX, repeatY) {
    const { canvas, ctx } = makeCanvas(256, 256);
    const planks = 8;
    const ph = 256 / planks;

    for (let r = 0; r < planks; r++) {
      const shade = ((r * 19) % 16) - 8;
      ctx.fillStyle = shiftHex(baseHex, shade);
      ctx.fillRect(0, r * ph, 256, ph);

      // İnce ahşap damar çizgileri
      ctx.fillStyle = 'rgba(65,38,15,0.08)';
      ctx.fillRect(0, r * ph + ph * 0.35, 256, 2);
      ctx.fillRect(0, r * ph + ph * 0.72, 256, 1.5);

      // Parke birleşim çizgisi
      ctx.strokeStyle = 'rgba(60,35,15,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, r * ph); ctx.lineTo(256, r * ph); ctx.stroke();
      const jointX = ((r * 97) % 200) + 28;
      ctx.beginPath(); ctx.moveTo(jointX, r * ph); ctx.lineTo(jointX, (r + 1) * ph); ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    return applySRGB(tex, THREE);
  }

  function createAsphaltTexture(THREE, baseHex) {
    const { canvas, ctx } = makeCanvas(512, 256);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 256);

    for (let i = 0; i < 1200; i++) {
      const x = (i * 197) % 512;
      const y = (i * 113) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y, 2, 2);
    }

    // Kesik beyaz orta yol şeridi
    ctx.fillStyle = '#dfe3e6';
    ctx.fillRect(40, 122, 180, 12);
    ctx.fillRect(296, 122, 180, 12);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(4, 1);
    return applySRGB(tex, THREE);
  }

  function createSignTexture(THREE, text, bgHex, textHex, w, h, fontSize) {
    const { canvas, ctx } = makeCanvas(w || 1024, h || 160);
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Hafif üst/alt gölge şeridi
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, canvas.height - 10, canvas.width, 10);

    ctx.fillStyle = textHex;
    ctx.font = 'bold ' + (fontSize || 92) + 'px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

    return applySRGB(new THREE.CanvasTexture(canvas), THREE);
  }

  function createDeliveryPadTexture(THREE) {
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = 'rgba(185,184,178,0.15)';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#e1b83b';
    ctx.lineWidth = 10;
    ctx.setLineDash([24, 16]);
    ctx.strokeRect(10, 10, 236, 236);
    ctx.setLineDash([]);
    ctx.fillStyle = '#e1b83b';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TESLİMAT', 128, 114);
    ctx.fillText('ALANI', 128, 148);
    return applySRGB(new THREE.CanvasTexture(canvas), THREE);
  }

  function createCardboardTexture(THREE) {
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = '#b99363';
    ctx.fillRect(0, 0, 256, 256);
    // Koli bandı
    ctx.fillStyle = '#d3b68c';
    ctx.fillRect(110, 0, 36, 256);
    // Küçük kargo etiketi
    ctx.fillStyle = '#f2f2ee';
    ctx.fillRect(28, 36, 66, 46);
    ctx.fillStyle = '#222';
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(36 + i * 6, 56, i % 3 === 0 ? 3 : 2, 18);
    }
    return applySRGB(new THREE.CanvasTexture(canvas), THREE);
  }

  function shiftHex(hex, delta) {
    const n = parseInt(hex.replace('#', ''), 16);
    const clamp = (v) => Math.max(0, Math.min(255, v));
    const r = clamp(((n >> 16) & 255) + delta);
    const g = clamp(((n >> 8) & 255) + delta);
    const b = clamp((n & 255) + delta);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  // ---- ANA KURULUM FONKSİYONU ----
  function createMarketExterior(scene, userOptions) {
    const THREE = global.THREE;
    if (!THREE) {
      throw new Error('MarketExterior: Three.js (global THREE) yüklenmemiş görünüyor.');
    }

    const opts = Object.assign({}, MARKET_CONFIG, userOptions || {});
    opts.colors = Object.assign({}, MARKET_CONFIG.colors, (userOptions && userOptions.colors) || {});

    const rootGroup = new THREE.Group();
    rootGroup.name = 'MarketExteriorRoot';
    scene.add(rootGroup);

    const interiorShellGroup = new THREE.Group();
    interiorShellGroup.name = 'TempInteriorShell';
    rootGroup.add(interiorShellGroup);

    // Oyuncu çarpışma kutuları (FPS hareketinde duvarlardan geçmemek için)
    const colliders = [];
    // Tıklama / dokunma (Raycaster) ile etkileşime girilebilen nesneler
    const interactables = [];
    // Kaldırımda bulunan teslimat kolileri
    const deliveryBoxes = [];

    function addBoxCollider(cx, cy, cz, w, h, d, name) {
      const box = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(cx, cy, cz),
        new THREE.Vector3(w, h, d)
      );
      const col = { box: box, active: true, name: name || 'wall' };
      colliders.push(col);
      return col;
    }

    function addBoxMesh(parent, w, h, d, mat, x, y, z, shadowCast, shadowRecv) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = shadowCast !== false;
      mesh.receiveShadow = shadowRecv !== false;
      parent.add(mesh);
      return mesh;
    }

    // ---- PAYLAŞILAN MATERYALLER (Mobil performans için tek seferde oluşturulur) ----
    const mats = {
      frameDark: new THREE.MeshStandardMaterial({
        color: opts.colors.frameDark, roughness: 0.45, metalness: 0.5
      }),
      chrome: new THREE.MeshStandardMaterial({
        color: '#d4d8dc', roughness: 0.25, metalness: 0.85
      }),
      glass: new THREE.MeshStandardMaterial({
        color: '#dcebf2', transparent: true, opacity: 0.28,
        roughness: 0.08, metalness: 0.15, depthWrite: false, side: THREE.DoubleSide
      }),
      darkWindow: new THREE.MeshStandardMaterial({
        color: '#232f3a', roughness: 0.18, metalness: 0.4
      }),
      centerStone: new THREE.MeshStandardMaterial({
        map: createBrickTexture(THREE, opts.colors.centerStone, '#9d978d', 4, 5),
        roughness: 0.88
      }),
      leftBrick: new THREE.MeshStandardMaterial({
        map: createBrickTexture(THREE, opts.colors.leftBrick, '#7d736b', 4, 7),
        roughness: 0.9
      }),
      rightPlaster: new THREE.MeshStandardMaterial({
        color: opts.colors.rightPlaster, roughness: 0.92
      }),
      oppositeFacade: new THREE.MeshStandardMaterial({
        color: '#b8b2a6', roughness: 0.92
      }),
      sidewalk: new THREE.MeshStandardMaterial({
        map: createTileTexture(THREE, opts.colors.sidewalk, '#8e8d87', 12, 2, 350),
        roughness: 0.86
      }),
      curb: new THREE.MeshStandardMaterial({ color: '#9c9b95', roughness: 0.9 }),
      asphalt: new THREE.MeshStandardMaterial({
        map: createAsphaltTexture(THREE, opts.colors.asphalt),
        roughness: 0.94
      }),
      soil: new THREE.MeshStandardMaterial({ color: '#4d3b2b', roughness: 0.98 }),
      bark: new THREE.MeshStandardMaterial({ color: '#5c4636', roughness: 0.95 }),
      leaf1: new THREE.MeshStandardMaterial({ color: '#4c7c39', roughness: 0.85 }),
      leaf2: new THREE.MeshStandardMaterial({ color: '#619344', roughness: 0.85 }),
      cardboard: new THREE.MeshStandardMaterial({
        map: createCardboardTexture(THREE), roughness: 0.9
      }),
      wallCream: new THREE.MeshStandardMaterial({
        color: opts.colors.wallCream, roughness: 0.9, side: THREE.DoubleSide
      }),
      ceilingWhite: new THREE.MeshStandardMaterial({
        color: '#f2f3f0', roughness: 0.88
      }),
      interiorFloor: opts.floorStyle === 'tile'
        ? new THREE.MeshStandardMaterial({
            map: createTileTexture(THREE, opts.colors.tileFloor, '#b2b8be', 6, 6, 200),
            roughness: 0.35
          })
        : new THREE.MeshStandardMaterial({
            map: createWoodFloorTexture(THREE, opts.colors.woodFloor, 5, 5),
            roughness: 0.55
          })
    };

    // ---- 1. SOKAK, KALDIRIMLAR VE YOL ----
    const streetGroup = new THREE.Group();
    streetGroup.name = 'StreetAndSidewalk';
    rootGroup.add(streetGroup);

    // Ana kaldırım (üst yüzey tam y = 0)
    addBoxMesh(streetGroup, 36, 0.15, opts.sidewalkDepth, mats.sidewalk, 0, -0.075, opts.sidewalkDepth / 2, false, true);
    // Kaldırım bordür taşı
    addBoxMesh(streetGroup, 36, 0.15, 0.22, mats.curb, 0, -0.075, opts.sidewalkDepth + 0.11, false, true);
    // Asfalt yol (y = -0.15)
    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(36, opts.roadDepth), mats.asphalt);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(0, -0.15, opts.sidewalkDepth + 0.22 + opts.roadDepth / 2);
    roadMesh.receiveShadow = true;
    streetGroup.add(roadMesh);
    // Karşı kaldırım
    const oppSidewalkZ = opts.sidewalkDepth + 0.22 + opts.roadDepth + 1.5;
    addBoxMesh(streetGroup, 36, 0.15, 3.0, mats.sidewalk, 0, -0.075, oppSidewalkZ, false, true);
    // Karşı taraf basit şehir blokları (oyuncu arkaya döndüğünde boşluk görmemesi için)
    const oppBuildingZ = oppSidewalkZ + 3.5;
    addBoxMesh(streetGroup, 14, 11, 4, mats.oppositeFacade, -10, 5.5, oppBuildingZ, false, true);
    addBoxMesh(streetGroup, 11, 9, 4, mats.leftBrick, 3, 4.5, oppBuildingZ, false, true);
    addBoxMesh(streetGroup, 10, 12, 4, mats.rightPlaster, 13.5, 6.0, oppBuildingZ, false, true);

    // ---- 2. MARKET ÖN CEPHESİ, VİTRİN VE TABELA ----
    const facadeGroup = new THREE.Group();
    facadeGroup.name = 'MarketFacade';
    rootGroup.add(facadeGroup);

    const halfW = opts.storeWidth / 2;       // 6.0 m
    const halfDoor = opts.doorWidth / 2;     // 0.65 m
    const sideBayW = halfW - halfDoor;       // 5.35 m
    const leftBayCX = -(halfDoor + sideBayW / 2);
    const rightBayCX = halfDoor + sideBayW / 2;

    // Alt tuğla/antrasit duvar eteği (vitrin camlarının altında)
    addBoxMesh(facadeGroup, sideBayW, 0.55, 0.24, mats.frameDark, leftBayCX, 0.275, 0);
    addBoxMesh(facadeGroup, sideBayW, 0.55, 0.24, mats.frameDark, rightBayCX, 0.275, 0);
    addBoxCollider(leftBayCX, 1.8, 0, sideBayW, 3.6, 0.28, 'front_left_wall');
    addBoxCollider(rightBayCX, 1.8, 0, sideBayW, 3.6, 0.28, 'front_right_wall');

    // Sol ve sağ geniş vitrin camları
    const glassL = new THREE.Mesh(new THREE.PlaneGeometry(sideBayW, 2.3), mats.glass);
    glassL.position.set(leftBayCX, 1.7, 0);
    facadeGroup.add(glassL);

    const glassR = new THREE.Mesh(new THREE.PlaneGeometry(sideBayW, 2.3), mats.glass);
    glassR.position.set(rightBayCX, 1.7, 0);
    facadeGroup.add(glassR);

    // Kapı üstü pencere camı (transom)
    const transom = new THREE.Mesh(new THREE.PlaneGeometry(opts.doorWidth, 0.55), mats.glass);
    transom.position.set(0, 2.575, 0);
    facadeGroup.add(transom);

    // Vitrin dikey ve yatay çerçeve profilleri (mullions)
    const mullionXs = [-6.0, -4.2, -2.4, -halfDoor, halfDoor, 2.4, 4.2, 6.0];
    mullionXs.forEach((mx) => {
      addBoxMesh(facadeGroup, 0.1, 2.85, 0.14, mats.frameDark, mx, 1.425, 0.02);
    });
    // Kapı üst eşiği
    addBoxMesh(facadeGroup, opts.doorWidth + 0.1, 0.09, 0.16, mats.frameDark, 0, opts.doorHeight, 0.02);
    // Tüm vitrin boyunca üst yatay kasa
    addBoxMesh(facadeGroup, opts.storeWidth + 0.1, 0.12, 0.2, mats.frameDark, 0, 2.85, 0.02);

    // Kırmızı-bordo ana tabela bandı ("NOVA MARKET")
    const signTex = createSignTexture(THREE, opts.brandName, opts.colors.brandRed, '#ffffff', 1024, 160, 96);
    const signRedMat = new THREE.MeshStandardMaterial({ color: opts.colors.brandRed, roughness: 0.55 });
    const signFrontMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 });
    const signMaterials = [signRedMat, signRedMat, signRedMat, signRedMat, signFrontMat, signRedMat];
    addBoxMesh(facadeGroup, opts.storeWidth + 0.2, 0.85, 0.30, signMaterials, 0, 3.275, 0.20, true, false);

    // ---- 3. ETKİLEŞİMLİ CAM GİRİŞ KAPISI (Dışarı doğru açılır) ----
    const doorPivot = new THREE.Group();
    doorPivot.name = 'EntranceDoorPivot';
    // Menteşe sağ kenarda (+0.65); kapı kanadı sola (-1.30) doğru uzanır
    doorPivot.position.set(halfDoor, 0, 0.02);
    facadeGroup.add(doorPivot);

    const doorLeaf = new THREE.Group();
    doorPivot.add(doorLeaf);

    const dW = opts.doorWidth - 0.08; // Menteşe payı
    const dH = opts.doorHeight - 0.04;
    // Kapı metal çerçevesi
    addBoxMesh(doorLeaf, 0.08, dH, 0.06, mats.frameDark, -0.04, dH / 2, 0);          // Sağ kenar
    addBoxMesh(doorLeaf, 0.08, dH, 0.06, mats.frameDark, -dW + 0.04, dH / 2, 0);     // Sol kenar
    addBoxMesh(doorLeaf, dW, 0.14, 0.06, mats.frameDark, -dW / 2, 0.07, 0);          // Alt etek
    addBoxMesh(doorLeaf, dW, 0.1, 0.06, mats.frameDark, -dW / 2, dH - 0.05, 0);      // Üst başlık
    // Kapı camı
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(dW - 0.16, dH - 0.24, 0.02), mats.glass);
    doorGlass.position.set(-dW / 2, dH / 2 + 0.02, 0);
    doorLeaf.add(doorGlass);
    // Kapı kolu (iç ve dış yüzde)
    const handleOut = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), mats.chrome);
    handleOut.position.set(-dW + 0.16, 1.05, 0.06);
    doorLeaf.add(handleOut);
    const handleIn = handleOut.clone();
    handleIn.position.z = -0.06;
    doorLeaf.add(handleIn);

    const doorCollider = addBoxCollider(0, dH / 2, 0.02, opts.doorWidth, dH, 0.16, 'entrance_door');

    let isDoorOpen = false;
    let doorAngle = 0;

    function setDoorOpen(open) {
      isDoorOpen = Boolean(open);
      doorCollider.active = !isDoorOpen;
    }

    function toggleDoor() {
      setDoorOpen(!isDoorOpen);
      return isDoorOpen;
    }

    // Raycaster tıklamalarını yakalamak için kapının tüm parçalarına etiket ekle
    doorLeaf.traverse((child) => {
      if (child.isMesh) {
        child.userData.interactable = true;
        child.userData.type = 'door';
        child.userData.label = 'Kapıyı Aç / Kapat';
        child.userData.onInteract = toggleDoor;
        interactables.push(child);
      }
    });

    // ---- 4. ETKİLEŞİMLİ AÇIK / KAPALI TABELASI ----
    let isStoreOpen = false;
    const openTex = createSignTexture(THREE, 'AÇIK', '#1f7a3d', '#ffffff', 256, 128, 62);
    const closedTex = createSignTexture(THREE, 'KAPALI', '#9e262b', '#ffffff', 256, 128, 52);
    const statusMatFront = new THREE.MeshStandardMaterial({ map: closedTex, roughness: 0.4 });
    const statusMatBack = new THREE.MeshStandardMaterial({ map: closedTex, roughness: 0.4 });
    const statusSign = addBoxMesh(
      facadeGroup,
      0.56, 0.28, 0.03,
      [mats.frameDark, mats.frameDark, mats.frameDark, mats.frameDark, statusMatFront, statusMatBack],
      -1.35, 1.62, 0.07, false, false
    );

    function setStoreOpen(open) {
      isStoreOpen = Boolean(open);
      const tex = isStoreOpen ? openTex : closedTex;
      statusMatFront.map = tex;
      statusMatBack.map = tex;
      statusMatFront.needsUpdate = true;
      statusMatBack.needsUpdate = true;
      if (typeof opts.onStatusChange === 'function') {
        opts.onStatusChange(isStoreOpen);
      }
      return isStoreOpen;
    }

    statusSign.userData.interactable = true;
    statusSign.userData.type = 'open_sign';
    statusSign.userData.label = 'Market Açık / Kapalı';
    statusSign.userData.onInteract = () => setStoreOpen(!isStoreOpen);
    interactables.push(statusSign);

    // ---- 5. ÜST KATLAR VE YAN ŞEHİR BİNALARI ----
    const buildingsGroup = new THREE.Group();
    buildingsGroup.name = 'UrbanBuildings';
    rootGroup.add(buildingsGroup);

    // Market binasının üst apartman cephesi (3 kat)
    addBoxMesh(buildingsGroup, opts.storeWidth, 9.6, 0.45, mats.centerStone, 0, 8.5, -0.06, true, true);
    // Çatı kornişi
    addBoxMesh(buildingsGroup, opts.storeWidth + 0.3, 0.35, 0.65, mats.frameDark, 0, 13.4, 0.05);

    // Üst kat pencerelerini oluşturan yardımcı fonksiyon
    function addBuildingWindows(parent, xCoords, floorYs, frontZ, winW, winH) {
      floorYs.forEach((fy) => {
        xCoords.forEach((wx) => {
          addBoxMesh(parent, winW + 0.16, winH + 0.16, 0.08, mats.frameDark, wx, fy, frontZ, false, false);
          addBoxMesh(parent, winW, winH, 0.05, mats.darkWindow, wx, fy, frontZ + 0.03, false, false);
          // Pencere altı denizlik
          addBoxMesh(parent, winW + 0.28, 0.09, 0.18, mats.curb, wx, fy - winH / 2 - 0.08, frontZ + 0.05, false, false);
        });
      });
    }

    // Orta bina pencereleri + basit metal yangın merdiveni detayı
    addBuildingWindows(buildingsGroup, [-4.2, -1.4, 1.4, 4.2], [5.4, 8.4, 11.4], 0.18, 1.15, 1.75);
    [4.45, 7.45, 10.45].forEach((by) => {
      addBoxMesh(buildingsGroup, 2.8, 0.08, 0.72, mats.frameDark, 0, by, 0.52);
      addBoxMesh(buildingsGroup, 2.8, 0.72, 0.05, mats.frameDark, 0, by + 0.4, 0.86);
    });

    // Sol tuğla bina
    addBoxMesh(buildingsGroup, 12, 13.3, 4.0, mats.leftBrick, -12, 6.65, -2.0, true, true);
    addBoxMesh(buildingsGroup, 11.0, 2.8, 0.14, mats.frameDark, -12, 1.4, 0.03);
    addBoxMesh(buildingsGroup, 10.2, 2.2, 0.06, mats.darkWindow, -12, 1.45, 0.08);
    addBuildingWindows(buildingsGroup, [-16.0, -13.3, -10.6, -7.9], [5.4, 8.4, 11.4], 0.02, 1.15, 1.7);
    addBoxCollider(-12, 6.65, -0.05, 12, 13.3, 0.3, 'left_building');

    // Sağ bej bina
    addBoxMesh(buildingsGroup, 12, 13.3, 4.0, mats.rightPlaster, 12, 6.65, -2.0, true, true);
    addBoxMesh(buildingsGroup, 11.0, 2.8, 0.14, mats.curb, 12, 1.4, 0.03);
    addBoxMesh(buildingsGroup, 10.0, 2.1, 0.06, mats.darkWindow, 12, 1.45, 0.08);
    addBuildingWindows(buildingsGroup, [7.9, 10.6, 13.3, 16.0], [5.4, 8.4, 11.4], 0.02, 1.15, 1.7);
    addBoxCollider(12, 6.65, -0.05, 12, 13.3, 0.3, 'right_building');

    // Sağ binada dikey dekoratif şehir tabelası
    const sideSignTex = createSignTexture(THREE, 'KAFE', '#394652', '#f3ede1', 160, 420, 48);
    const sideSignMat = new THREE.MeshStandardMaterial({ map: sideSignTex, roughness: 0.5 });
    addBoxMesh(buildingsGroup, 0.55, 1.8, 0.14, [sideSignMat, sideSignMat, mats.frameDark, mats.frameDark, sideSignMat, sideSignMat], 15.8, 6.4, 0.45);

    // ---- 6. KALDIRIM DETAYLARI: AĞAÇLAR, ÇÖP KUTUSU, BİSİKLET PARKI, DİREK ----
    const propsGroup = new THREE.Group();
    propsGroup.name = 'StreetProps';
    rootGroup.add(propsGroup);

    function addStreetTree(tx, tz) {
      const tg = new THREE.Group();
      tg.position.set(tx, 0, tz);
      propsGroup.add(tg);

      // Toprak alan ve alçak metal çit
      addBoxMesh(tg, 1.65, 0.05, 1.65, mats.soil, 0, 0.02, 0, false, true);
      addBoxMesh(tg, 1.7, 0.32, 0.05, mats.frameDark, 0, 0.16, 0.84);
      addBoxMesh(tg, 1.7, 0.32, 0.05, mats.frameDark, 0, 0.16, -0.84);
      addBoxMesh(tg, 0.05, 0.32, 1.7, mats.frameDark, 0.84, 0.16, 0);
      addBoxMesh(tg, 0.05, 0.32, 1.7, mats.frameDark, -0.84, 0.16, 0);

      // Gövde
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 3.1, 7), mats.bark);
      trunk.position.y = 1.55;
      trunk.castShadow = true;
      tg.add(trunk);

      // Yaprak kümeleri (telefon performansı için düşük poligonlu dodecahedron)
      const foliageOffsets = [
        [0, 3.9, 0, 1.65, mats.leaf1],
        [-0.95, 3.45, 0.55, 1.15, mats.leaf2],
        [0.9, 3.5, -0.35, 1.2, mats.leaf2],
        [0.2, 4.75, 0.25, 1.1, mats.leaf1]
      ];
      foliageOffsets.forEach(([fx, fy, fz, rad, mat]) => {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), mat);
        bush.position.set(fx, fy, fz);
        bush.castShadow = true;
        bush.receiveShadow = true;
        tg.add(bush);
      });

      addBoxCollider(tx, 1.0, tz, 0.7, 2.0, 0.7, 'tree_trunk');
    }

    // Mağaza tabelasının önünü kapatmadan çerçeveleyen iki şehir ağacı
    addStreetTree(-7.2, 3.0);
    addStreetTree(7.4, 3.0);

    // Sokak çöp kutusu
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.82, 10), mats.frameDark);
    bin.position.set(4.8, 0.41, 3.1);
    bin.castShadow = true;
    bin.receiveShadow = true;
    propsGroup.add(bin);
    addBoxCollider(4.8, 0.41, 3.1, 0.58, 0.82, 0.58, 'trash_bin');

    // Sokak lambası
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 5.2, 8), mats.frameDark);
    lampPost.position.set(-4.8, 2.6, 3.55);
    lampPost.castShadow = true;
    propsGroup.add(lampPost);
    addBoxMesh(propsGroup, 0.12, 0.1, 0.85, mats.frameDark, -4.8, 5.15, 3.9);
    const lampBulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.08, 0.35),
      new THREE.MeshBasicMaterial({ color: '#fff6d6' })
    );
    lampBulb.position.set(-4.8, 5.08, 4.2);
    propsGroup.add(lampBulb);
    addBoxCollider(-4.8, 1.5, 3.55, 0.28, 3.0, 0.28, 'lamp_post');

    // Basit bisiklet park demiri
    [-0.4, 0.4].forEach((offset) => {
      addBoxMesh(propsGroup, 0.06, 0.72, 0.06, mats.frameDark, 5.45, 0.36, 0.95 + offset);
    });
    addBoxMesh(propsGroup, 0.06, 0.06, 0.86, mats.frameDark, 5.45, 0.72, 0.95);

    // ---- 7. OYNANABİLİR TESLİMAT ALANI (Sipariş bilgisayarı buraya koli indirir) ----
    const deliverySpot = new THREE.Vector3(2.4, 0, 1.9);
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 1.3),
      new THREE.MeshBasicMaterial({
        map: createDeliveryPadTexture(THREE),
        transparent: true,
        depthWrite: false
      })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(deliverySpot.x, 0.015, deliverySpot.z);
    propsGroup.add(pad);

    /**
     * Kaldırımdaki teslimat alanına yeni etkileşimli koli ekler.
     * İleride Aşama 5 sipariş bilgisayarı bu fonksiyonu çağıracak.
     */
    function spawnDeliveryBox(boxOptions) {
      const cfg = Object.assign({ productId: 'urun', count: 12 }, boxOptions || {});
      const idx = deliveryBoxes.length;
      const col = idx % 3;
      const layer = Math.floor(idx / 3);

      const bxW = 0.52;
      const bxH = 0.38;
      const bxD = 0.42;

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(bxW, bxH, bxD), mats.cardboard);
      mesh.position.set(
        deliverySpot.x - 0.56 + col * 0.56,
        bxH / 2 + layer * bxH,
        deliverySpot.z + (layer % 2) * 0.06
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = {
        interactable: true,
        type: 'delivery_box',
        productId: cfg.productId,
        count: cfg.count,
        label: 'Kargo Kolisi (' + cfg.productId + ' x' + cfg.count + ')',
        onInteract: function () {
          if (typeof opts.onBoxInteract === 'function') {
            opts.onBoxInteract(mesh);
          }
        }
      };

      propsGroup.add(mesh);
      deliveryBoxes.push(mesh);
      interactables.push(mesh);
      return mesh;
    }

    // Görsel atmosferi test etmek için başlangıçta 2 örnek teslimat kolisi koy
    spawnDeliveryBox({ productId: 'tahil_kutu', count: 10 });
    spawnDeliveryBox({ productId: 'sut_kutu', count: 12 });

    // ---- 8. VİTRİN ARKASI İÇİN GEÇİCİ İÇ MEKÂN KABUĞU (Aşama 2'de genişletilecek) ----
    if (opts.includeInteriorShell) {
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(opts.storeWidth, opts.storeDepth),
        mats.interiorFloor
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0.005, -opts.storeDepth / 2);
      floor.receiveShadow = true;
      interiorShellGroup.add(floor);

      // Sol, sağ, arka duvar ve tavan
      addBoxMesh(interiorShellGroup, 0.2, opts.storeHeight, opts.storeDepth, mats.wallCream, -halfW, opts.storeHeight / 2, -opts.storeDepth / 2, false, true);
      addBoxMesh(interiorShellGroup, 0.2, opts.storeHeight, opts.storeDepth, mats.wallCream, halfW, opts.storeHeight / 2, -opts.storeDepth / 2, false, true);
      addBoxMesh(interiorShellGroup, opts.storeWidth, opts.storeHeight, 0.2, mats.wallCream, 0, opts.storeHeight / 2, -opts.storeDepth, false, true);
      addBoxMesh(interiorShellGroup, opts.storeWidth, 0.15, opts.storeDepth, mats.ceilingWhite, 0, opts.storeHeight + 0.075, -opts.storeDepth / 2, false, false);

      // Tavanda hafif LED şerit lambalar (ağır dinamik ışık kullanmadan aydınlık görünüm)
      const ledMat = new THREE.MeshBasicMaterial({ color: '#f9fbff' });
      [-3.0, 3.0].forEach((lx) => {
        [-3.5, -8.0].forEach((lz) => {
          const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 2.2), ledMat);
          panel.rotation.x = Math.PI / 2;
          panel.position.set(lx, opts.storeHeight - 0.02, lz);
          interiorShellGroup.add(panel);
        });
      });

      addBoxCollider(-halfW, 1.8, -opts.storeDepth / 2, 0.25, 3.6, opts.storeDepth, 'interior_left_wall');
      addBoxCollider(halfW, 1.8, -opts.storeDepth / 2, 0.25, 3.6, opts.storeDepth, 'interior_right_wall');
      addBoxCollider(0, 1.8, -opts.storeDepth, opts.storeWidth, 3.6, 0.25, 'interior_back_wall');
    }

    // ---- 9. DÖNGÜ VE DIŞA AKTARILAN API ----
    function update(dt) {
      const targetAngle = isDoorOpen ? 1.52 : 0; // +1.52 rad ≈ 87° dışarı açılır
      const step = Math.min(1, (dt || 0.016) * 8);
      doorAngle += (targetAngle - doorAngle) * step;
      doorPivot.rotation.y = doorAngle;
    }

    /**
     * Bir nokta ve yarıçap için aktif çarpışma olup olmadığını kontrol eder (FPS yürüme için).
     */
    function collidesAt(posX, posZ, radius) {
      const r = radius || 0.35;
      for (let i = 0; i < colliders.length; i++) {
        const col = colliders[i];
        if (!col.active) continue;
        const b = col.box;
        if (
          posX + r > b.min.x && posX - r < b.max.x &&
          posZ + r > b.min.z && posZ - r < b.max.z
        ) {
          return true;
        }
      }
      return false;
    }

    return {
      rootGroup: rootGroup,
      interiorShellGroup: interiorShellGroup,
      colliders: colliders,
      interactables: interactables,
      deliverySpot: deliverySpot,
      deliveryBoxes: deliveryBoxes,
      config: opts,
      update: update,
      setDoorOpen: setDoorOpen,
      toggleDoor: toggleDoor,
      setStoreOpen: setStoreOpen,
      spawnDeliveryBox: spawnDeliveryBox,
      collidesAt: collidesAt
    };
  }

  global.MarketExterior = {
    MARKET_CONFIG: MARKET_CONFIG,
    createMarketExterior: createMarketExterior
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = global.MarketExterior;
  }
})(typeof window !== 'undefined' ? window : globalThis);
