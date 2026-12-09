/* مقر برمجاوي — مشهد المكتب ثلاثي الأبعاد (three.js) */
window.Office3D = (function () {
  'use strict';
  var THREE = window.THREE;
  var api = { available: false, init: init, refresh: refresh, setActive: setActive, focusDept: focusDept, overview: overview };

  if (!THREE) return api;

  var host, renderer, scene, camera, raycaster;
  var world = null;
  var pickables = [];
  var avatars = [];
  var boardTex = null, boardCanvas = null;
  var active = false, raf = null;
  var cam = { theta: -0.62, phi: 0.86, radius: 34, tx: 0, ty: 1.1, tz: 0.8 };
  var goal = null;
  var pointers = {}, drag = null, pinchStart = 0, radiusStart = 0;
  var zonePos = {};
  var SLOTS = [[-8.6, -6.0], [1.6, -6.0], [-8.6, 2.0], [1.6, 2.0], [10.8, -6.0], [10.8, 2.0]];
  var ZW = 9, ZD = 6.4;

  /* shared geometry */
  var G = {};
  function initGeo() {
    G.body = new THREE.CapsuleGeometry(0.5, 0.95, 6, 14);
    G.head = new THREE.SphereGeometry(0.4, 20, 16);
    G.ring = new THREE.RingGeometry(0.66, 0.82, 28);
    G.orb = new THREE.OctahedronGeometry(0.2);
    G.deskTop = new THREE.BoxGeometry(4.2, 0.18, 1.4);
    G.leg = new THREE.BoxGeometry(0.12, 0.95, 0.12);
    G.screen = new THREE.BoxGeometry(1.4, 0.85, 0.08);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function makeLabel(text, opts) {
    opts = opts || {};
    var fs = opts.font || 56;
    var pad = 26;
    var c = document.createElement('canvas');
    var ctx = c.getContext('2d');
    var font = '600 ' + fs + 'px system-ui, "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.font = font;
    var w = Math.ceil(ctx.measureText(text).width) + pad * 2;
    c.width = Math.max(80, w);
    c.height = Math.round(fs + pad * 1.5);
    ctx = c.getContext('2d');
    ctx.direction = 'rtl';
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (opts.bg !== false) {
      roundRect(ctx, 2, 2, c.width - 4, c.height - 4, 18);
      ctx.fillStyle = opts.bg || 'rgba(21,10,43,0.8)';
      ctx.fill();
      ctx.strokeStyle = opts.border || 'rgba(168,85,247,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = opts.color || '#ffffff';
    ctx.fillText(text, c.width / 2, c.height / 2 + 2);
    var tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    var s = opts.scale || 1;
    sp.scale.set((c.width / c.height) * 0.95 * s, 0.95 * s, 1);
    sp.userData.ownTex = tex;
    return sp;
  }

  function makeFlatLabel(text, opts) {
    opts = opts || {};
    var fs = 64, pad = 18;
    var c = document.createElement('canvas');
    var ctx = c.getContext('2d');
    var font = '700 ' + fs + 'px system-ui, "Segoe UI", Tahoma, Arial, sans-serif';
    ctx.font = font;
    var w = Math.ceil(ctx.measureText(text).width) + pad * 2;
    c.width = Math.max(64, w);
    c.height = Math.round(fs * 1.5);
    ctx = c.getContext('2d');
    ctx.direction = 'rtl';
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = opts.color || '#ffffff';
    ctx.fillText(text, c.width / 2, c.height / 2 + 2);
    var tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    var width = opts.width || 5;
    var geo = new THREE.PlaneGeometry(width, width * (c.height / c.width));
    var mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    mesh.rotation.set(-Math.PI / 2, 0, 0);
    mesh.userData.ownTex = tex;
    return mesh;
  }

  /* ---------- static room ---------- */
  function addLights() {
    scene.add(new THREE.HemisphereLight(0x9a7bff, 0x0a0414, 1.0));
    var d = new THREE.DirectionalLight(0xffffff, 0.85);
    d.position.set(14, 26, 16);
    scene.add(d);
    var p1 = new THREE.PointLight(0xa855f7, 0.9, 60);
    p1.position.set(-10, 8, -4);
    scene.add(p1);
    var p2 = new THREE.PointLight(0x4dd4ff, 0.7, 60);
    p2.position.set(12, 7, 6);
    scene.add(p2);
    var p3 = new THREE.PointLight(0xe6ff00, 0.35, 40);
    p3.position.set(0, 6, 14);
    scene.add(p3);
  }

  function buildStatic() {
    var floorMat = new THREE.MeshStandardMaterial({ color: 0x120826, roughness: 0.92, metalness: 0.15 });
    var floor = new THREE.Mesh(new THREE.BoxGeometry(36, 0.5, 26), floorMat);
    floor.position.y = -0.25;
    scene.add(floor);

    // neon edge strips around the platform
    var edgeMat = new THREE.MeshBasicMaterial({ color: 0x7c3aed });
    function strip(w, d, x, z) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), edgeMat);
      m.position.set(x, 0.05, z);
      scene.add(m);
    }
    strip(36, 0.16, 0, -13); strip(36, 0.16, 0, 13); strip(0.16, 26, -18, 0); strip(0.16, 26, 18, 0);

    // back wall
    var wallMat = new THREE.MeshStandardMaterial({ color: 0x170b2e, roughness: 0.9, metalness: 0.2 });
    var wall = new THREE.Mesh(new THREE.BoxGeometry(36, 7.8, 0.5), wallMat);
    wall.position.set(0, 3.9, -13.2);
    scene.add(wall);
    var leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6.8, 26), wallMat);
    leftWall.position.set(-18.2, 3.4, 0);
    scene.add(leftWall);
    var glow = new THREE.Mesh(new THREE.BoxGeometry(36, 0.1, 0.14), new THREE.MeshBasicMaterial({ color: 0xa855f7 }));
    glow.position.set(0, 7.75, -12.95);
    scene.add(glow);

    var sign = makeLabel('برمجاوي', { font: 92, color: '#e6ff00', bg: 'rgba(10,4,20,0.92)', border: 'rgba(230,255,0,0.7)', scale: 1.7 });
    sign.position.set(0, 6.55, -12.8);
    scene.add(sign);

    // task board panel on the wall
    boardCanvas = document.createElement('canvas');
    boardCanvas.width = 1400; boardCanvas.height = 560;
    boardTex = new THREE.CanvasTexture(boardCanvas);
    boardTex.anisotropy = 4;
    var panel = new THREE.Mesh(new THREE.PlaneGeometry(13, 5.2), new THREE.MeshBasicMaterial({ map: boardTex }));
    panel.position.set(0, 2.8, -12.9);
    panel.userData = { kind: 'board', id: 'board' };
    scene.add(panel);
    pickables.push(panel);
    drawBoard();

    // reception
    var deskMat = new THREE.MeshStandardMaterial({ color: 0x2a1650, roughness: 0.6, metalness: 0.3 });
    var reception = new THREE.Mesh(new THREE.BoxGeometry(6, 1.1, 1.7), deskMat);
    reception.position.set(-7.2, 0.55, 8.6);
    scene.add(reception);
    var recLabel = makeLabel('الاستقبال', { font: 44, color: '#e3d9f7', scale: 1.5 });
    recLabel.position.set(-7.2, 2.4, 8.6);
    scene.add(recLabel);

    // meeting room floor + outline
    var meetColor = new THREE.Color('#7c5cff');
    var meetFloor = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.1, 7.4),
      new THREE.MeshStandardMaterial({ color: meetColor, transparent: true, opacity: 0.14, roughness: 0.9, emissive: meetColor, emissiveIntensity: 0.12 }));
    meetFloor.position.set(7.5, 0.06, 9.4);
    meetFloor.userData = { kind: 'meeting', id: 'meeting' };
    scene.add(meetFloor);
    var meetEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(8.8, 0.1, 7.4)),
      new THREE.LineBasicMaterial({ color: meetColor, transparent: true, opacity: 0.85 }));
    meetEdges.position.copy(meetFloor.position);
    scene.add(meetEdges);

    // meeting room
    var table = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.18, 32), deskMat);
    table.position.set(7.5, 0.95, 9.4);
    scene.add(table);
    var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.95, 12), deskMat);
    leg.position.set(7.5, 0.47, 9.4);
    scene.add(leg);
    var chairGeo = new THREE.BoxGeometry(0.8, 0.55, 0.8);
    for (var i = 0; i < 5; i++) {
      var a = (i / 5) * Math.PI * 2;
      var ch = new THREE.Mesh(chairGeo, new THREE.MeshStandardMaterial({ color: 0x241147, roughness: 0.8 }));
      ch.position.set(7.5 + Math.cos(a) * 2.9, 0.28, 9.4 + Math.sin(a) * 2.9);
      scene.add(ch);
    }
    var meetLabel = makeFlatLabel('غرفة الاجتماعات', { color: '#c3a8ff', width: 4.2 });
    meetLabel.position.set(7.5, 0.17, 11.9);
    scene.add(meetLabel);
  }

  function drawBoard() {
    if (!boardCanvas) return;
    var d = window.OfficeData ? window.OfficeData() : { tasks: [] };
    var ctx = boardCanvas.getContext('2d');
    var W = boardCanvas.width, H = boardCanvas.height;
    ctx.clearRect(0, 0, W, H);
    roundRect(ctx, 0, 0, W, H, 30);
    ctx.fillStyle = '#0f0722';
    ctx.fill();
    ctx.strokeStyle = '#432875';
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f2f2f2';
    ctx.font = '700 62px system-ui, Tahoma, Arial, sans-serif';
    ctx.fillText('لوحة المهام', W - 46, 84);
    ctx.font = '400 30px system-ui, Tahoma, Arial, sans-serif';
    ctx.fillStyle = '#b7a6d9';
    ctx.fillText('برمجاوي · خمسة شورتس كل يوم من ١٠ لـ ٦', W - 46, 132);

    var cols = [
      { label: 'جديدة', color: '#a855f7', key: 'new' },
      { label: 'قيد التنفيذ', color: '#4dd4ff', key: 'doing' },
      { label: 'مراجعة', color: '#d4b36a', key: 'review' },
      { label: 'مكتملة', color: '#73c9a9', key: 'done' }
    ];
    var tasks = (d.tasks || []);
    var pad = 46, gap = 26, top = 168;
    var bw = (W - pad * 2 - gap * 3) / 4;
    var bh = H - top - 34;
    cols.forEach(function (c, i) {
      var x = W - pad - bw - i * (bw + gap);
      roundRect(ctx, x, top, bw, bh, 22);
      ctx.fillStyle = 'rgba(36,17,71,0.95)';
      ctx.fill();
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 5;
      ctx.stroke();

      roundRect(ctx, x + 12, top + 12, bw - 24, 68, 16);
      ctx.fillStyle = 'rgba(15,7,34,0.92)';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = c.color;
      ctx.font = '700 40px system-ui, Tahoma, Arial, sans-serif';
      ctx.fillText(c.label, x + bw / 2, top + 60);

      var list = tasks.filter(function (t) { return t.status === c.key; });
      ctx.fillStyle = '#f2f2f2';
      ctx.font = '700 54px system-ui, Tahoma, Arial, sans-serif';
      ctx.fillText(String(list.length), x + bw / 2, top + 152);

      ctx.font = '500 25px system-ui, Tahoma, Arial, sans-serif';
      ctx.fillStyle = '#cbbce6';
      list.slice(0, 3).forEach(function (t, k) {
        var txt = t.title.length > 21 ? t.title.slice(0, 21) + '…' : t.title;
        ctx.fillText(txt, x + bw / 2, top + 202 + k * 62);
      });
      if (list.length > 3) {
        ctx.fillStyle = '#8f7fb5';
        ctx.fillText('+' + (list.length - 3) + ' كمان', x + bw / 2, top + 202 + 3 * 62);
      }
    });
    boardTex.needsUpdate = true;
  }

  /* ---------- dynamic content ---------- */
  function disposeWorld() {
    if (!world) return;
    world.traverse(function (o) {
      if (o.isSprite && o.userData.ownTex) o.userData.ownTex.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); });
        else o.material.dispose();
      }
    });
    scene.remove(world);
    world = null;
  }

  function build() {
    disposeWorld();
    pickables = [];
    avatars = [];
    zonePos = {};
    world = new THREE.Group();
    scene.add(world);

    var d = window.OfficeData ? window.OfficeData() : { members: [], depts: [], tasks: [] };
    var depts = d.depts || [];

    depts.forEach(function (dept, i) {
      var slot = SLOTS[i % SLOTS.length];
      var zx = slot[0], zz = slot[1];
      zonePos[dept.id] = { x: zx, z: zz };
      var color = new THREE.Color(dept.color || '#7c5cff');

      var rug = new THREE.Mesh(
        new THREE.BoxGeometry(ZW, 0.1, ZD),
        new THREE.MeshStandardMaterial({ color: color, transparent: true, opacity: 0.16, roughness: 0.9, emissive: color, emissiveIntensity: 0.12 })
      );
      rug.position.set(zx, 0.06, zz);
      rug.userData = { kind: 'dept', id: dept.id };
      world.add(rug);
      pickables.push(rug);

      var edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(ZW, 0.1, ZD)),
        new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: 0.85 })
      );
      edges.position.copy(rug.position);
      world.add(edges);

      // desk
      var desk = new THREE.Group();
      var top = new THREE.Mesh(G.deskTop, new THREE.MeshStandardMaterial({ color: 0x2a1650, roughness: 0.6, metalness: 0.3 }));
      top.position.y = 1.0;
      desk.add(top);
      [[-2, 0], [2, 0], [-2, 1.1], [2, 1.1]].forEach(function (p) {
        var l = new THREE.Mesh(G.leg, new THREE.MeshStandardMaterial({ color: 0x1a0d33, roughness: 0.8 }));
        l.position.set(p[0], 0.5, p[1] - 0.55);
        desk.add(l);
      });
      var screen = new THREE.Mesh(G.screen, new THREE.MeshStandardMaterial({ color: 0x0f0722, emissive: color, emissiveIntensity: 0.9 }));
      screen.position.set(0, 1.6, -0.35);
      desk.add(screen);
      desk.position.set(zx, 0, zz - 1.9);
      world.add(desk);

      var lw = Math.min(4.4, Math.max(2.3, 4.9 - dept.name.length * 0.2));
      var lbl = makeFlatLabel(dept.name, { color: dept.color || '#ffffff', width: lw });
      lbl.position.set(zx, 0.18, zz + 2.55);
      world.add(lbl);
    });

    // avatars
    var byDept = {};
    (d.members || []).forEach(function (m) {
      (byDept[m.dept] = byDept[m.dept] || []).push(m);
    });

    Object.keys(byDept).forEach(function (deptId) {
      var pos = zonePos[deptId];
      if (!pos) return;
      var list = byDept[deptId];
      list.forEach(function (m, idx) {
        var n = list.length;
        var ox = (idx - (n - 1) / 2) * 2.5;
        var oz = 1.2;
        var g = makeAvatar(m);
        g.position.set(pos.x + ox, 0, pos.z + oz);
        world.add(g);
        avatars.push(g);
      });
    });

    drawBoard();
  }

  function makeAvatar(m) {
    var color = new THREE.Color(m.color || '#7c5cff');
    var g = new THREE.Group();
    var body = new THREE.Mesh(G.body, new THREE.MeshStandardMaterial({
      color: color, roughness: 0.5, metalness: 0.2, emissive: color, emissiveIntensity: 0.25
    }));
    body.position.y = 1.15;
    body.userData = { kind: 'member', id: m.id };
    var head = new THREE.Mesh(G.head, new THREE.MeshStandardMaterial({ color: 0xf2e9ff, roughness: 0.7 }));
    head.position.y = 2.2;
    head.userData = { kind: 'member', id: m.id };
    var ring = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.14;
    ring.userData = { kind: 'member', id: m.id };
    g.add(body); g.add(head); g.add(ring);
    pickables.push(body); pickables.push(head); pickables.push(ring);

    var lbl = makeLabel(m.name, { font: 48, color: '#ffffff', bg: 'rgba(10,4,20,0.85)', scale: 1.1 });
    lbl.position.set(0, 2.9, 0);
    g.add(lbl);

    if (m.type === 'ai') {
      var orb = new THREE.Mesh(G.orb, new THREE.MeshBasicMaterial({ color: 0x4dd4ff }));
      orb.position.set(0.62, 2.7, 0);
      g.add(orb);
      g.userData.orb = orb;
    }
    g.userData.phase = Math.random() * 6.28;
    g.userData.ring = ring;
    return g;
  }

  /* ---------- camera + controls ---------- */
  function updateCamera() {
    var sp = Math.sin(cam.phi), cp = Math.cos(cam.phi);
    camera.position.set(
      cam.tx + cam.radius * sp * Math.sin(cam.theta),
      cam.ty + cam.radius * cp,
      cam.tz + cam.radius * sp * Math.cos(cam.theta)
    );
    camera.lookAt(cam.tx, cam.ty, cam.tz);
  }

  function resize() {
    if (!renderer || !host) return;
    var w = host.clientWidth || 360;
    var h = host.clientHeight || 270;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function bindControls(canvas) {
    canvas.addEventListener('pointerdown', function (e) {
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var n = Object.keys(pointers).length;
      if (n === 1) drag = { x: e.clientX, y: e.clientY, moved: 0 };
      if (n === 2) { pinchStart = pinchDist(); radiusStart = cam.radius; drag = null; }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!pointers[e.pointerId]) return;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (Object.keys(pointers).length === 2) {
        var d = pinchDist();
        if (pinchStart > 0) cam.radius = clamp(radiusStart * (pinchStart / d), 12, 52);
        return;
      }
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.x = e.clientX; drag.y = e.clientY;
      cam.theta -= dx * 0.007;
      cam.phi = clamp(cam.phi - dy * 0.005, 0.32, 1.28);
    });
    canvas.addEventListener('pointerup', function (e) {
      var wasTap = drag && drag.moved < 12;
      delete pointers[e.pointerId];
      if (Object.keys(pointers).length < 2) pinchStart = 0;
      if (Object.keys(pointers).length === 0) drag = null;
      if (wasTap) pick(e);
    });
    canvas.addEventListener('pointercancel', function (e) {
      delete pointers[e.pointerId];
      drag = null; pinchStart = 0;
    });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      cam.radius = clamp(cam.radius + e.deltaY * 0.02, 12, 52);
    }, { passive: false });
  }

  function pinchDist() {
    var k = Object.keys(pointers);
    if (k.length < 2) return 0;
    var a = pointers[k[0]], b = pointers[k[1]];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function pick(e) {
    if (!raycaster || !host) return;
    var rect = host.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    var hits = raycaster.intersectObjects(pickables, false);
    for (var i = 0; i < hits.length; i++) {
      var u = hits[i].object.userData;
      if (!u || !u.kind) continue;
      if (u.kind === 'member' && window.OfficeUI) window.OfficeUI.openMember(u.id);
      if (u.kind === 'dept' && window.OfficeUI) window.OfficeUI.openDept(u.id);
      if (u.kind === 'board' && window.OfficeUI && window.OfficeUI.openBoard) window.OfficeUI.openBoard();
      return;
    }
  }

  function focusDept(id) {
    var p = zonePos[id];
    if (!p) return;
    goal = { theta: cam.theta, phi: 0.82, radius: 20, tx: p.x, ty: 0.9, tz: p.z };
  }
  function overview() {
    goal = { theta: -0.62, phi: 0.86, radius: 34, tx: 0, ty: 1.1, tz: 0.8 };
  }

  function tick() {
    raf = requestAnimationFrame(tick);
    var t = performance.now() / 1000;
    if (goal) {
      var k = 0.12;
      cam.theta += (goal.theta - cam.theta) * k;
      cam.phi += (goal.phi - cam.phi) * k;
      cam.radius += (goal.radius - cam.radius) * k;
      cam.tx += (goal.tx - cam.tx) * k;
      cam.ty += (goal.ty - cam.ty) * k;
      cam.tz += (goal.tz - cam.tz) * k;
      if (Math.abs(goal.radius - cam.radius) < 0.05 && Math.abs(goal.tx - cam.tx) < 0.03) goal = null;
    }
    avatars.forEach(function (g) {
      g.position.y = Math.sin(t * 1.5 + g.userData.phase) * 0.05;
      if (g.userData.orb) {
        g.userData.orb.rotation.y = t * 1.6;
        g.userData.orb.position.y = 2.7 + Math.sin(t * 2 + g.userData.phase) * 0.07;
      }
      if (g.userData.ring) g.userData.ring.material.opacity = 0.45 + 0.35 * Math.abs(Math.sin(t * 1.2 + g.userData.phase));
    });
    updateCamera();
    renderer.render(scene, camera);
  }

  function setActive(on) {
    active = !!on;
    if (active) {
      resize();
      if (!raf) raf = requestAnimationFrame(tick);
    } else if (raf) {
      cancelAnimationFrame(raf);
      raf = null;
    }
  }

  function refresh() {
    if (!scene) return;
    if (!world) return;
    build();
  }

  function showFallback(msg) {
    if (!host) return;
    var f = document.createElement('div');
    f.className = 'fallback';
    f.textContent = msg || 'المتصفح ده مش قادر يشغّل العرض ثلاثي الأبعاد. استخدم «عرض 2D» — فيه نفس الشغل كله.';
    host.appendChild(f);
  }

  function init() {
    host = document.getElementById('stage');
    if (!host) return;
    try {
      var canvas = document.createElement('canvas');
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      host.insertBefore(canvas, host.firstChild);
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(50, 1, 0.5, 240);
      raycaster = new THREE.Raycaster();
      initGeo();
      addLights();
      buildStatic();
      build();
      bindControls(canvas);
      resize();
      if (window.ResizeObserver) { new ResizeObserver(function () { resize(); }).observe(host); }
      window.addEventListener('resize', resize);
      api.available = true;
      updateCamera();
      renderer.render(scene, camera);
      setActive(true);
    } catch (e) {
      api.available = false;
      showFallback();
    }
  }

  return api;
})();
