// DuoBarJS v1.5 - template-image engine
let enabled = true, busy = false, logged = false;
let wifi = 3, cellular = 4, battery = -1, charging = false, tint = null;
let batteryView = null, lastBar = null;
let panel = null, inkView = null, chargeView = null, pctLabel = null, lastKey = "";
let overlay = null, leadingView = null, cluster = null;
const hidden = [];
const W = 34, H = 34, S = 3;

function word(n) { return [n>>>24, n>>>16&255, n>>>8&255, n&255]; }
function chunk(type, bytes) {
  const body = Array.from(type, c => c.charCodeAt(0)).concat(bytes);
  let crc = -1;
  for (const b of body) { crc ^= b; for (let j = 0; j < 8; j++) crc = (crc>>>1) ^ ((crc&1) ? 0xedb88320 : 0); }
  return word(bytes.length).concat(body, word(~crc));
}
function b64(bytes) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]<<16) | (bytes[i+1]<<8) | bytes[i+2];
    s += A[n>>>18] + A[n>>>12&63] + (i+1 < bytes.length ? A[n>>>6&63] : '=') + (i+2 < bytes.length ? A[n&63] : '=');
  }
  return s;
}
function png(rows) {
  let a = 1, b = 0;
  for (const byte of rows) { a = (a+byte)%65521; b = (b+a)%65521; }
  const n = rows.length;
  const z = [120,1,1,n&255,n>>8,~n&255,(~n>>8)&255].concat(rows, word((b<<16)|a));
  const header = word(W*S).concat(word(H*S), [8,3,0,0,0]);
  return b64([137,80,78,71,13,10,26,10].concat(chunk('IHDR', header),
    chunk('PLTE', Array(48).fill(255)),
    chunk('tRNS', Array.from({length:16}, (_,i) => 17*i)),
    chunk('IDAT', z), chunk('IEND', [])));
}
function masks(pct, wifiLv, cell) {
  const ink = [], charge = [];
  const cov = d => Math.min(1, Math.max(0, .5 - S*d));
  const lvl = pct / 100, progEnd = 151.5 + 237 * lvl;
  const leftEnd = pct >= 100 ? 231 : 236, rightStart = pct >= 100 ? 309 : 304;
  const dotx = [143,202,272,331], doty = [342,372,372,342];
  for (let j = 0; j < H*S; j++) {
    ink.push(0); charge.push(0);
    for (let i = 0; i < W*S; i++) {
      const x = (i+.5)/S, y = (j+.5)/S;
      const dx = (x - W/2) / (W/436), dy = (y - H/2) / (H/436);
      const px = 237 + dx, py = 211 + dy;
      const dist = Math.sqrt(dx*dx + dy*dy);
      let ang = Math.atan2(dy, dx) * 180/Math.PI; if (ang < 0) ang += 360;
      const ringBand = cov(Math.abs(dist - 163) * (W/436) - 10 * (W/436));
      const inTrack = (ang >= 151.5 && ang <= leftEnd) || (ang >= rightStart || ang <= 28.5);
      let aInk = inTrack ? ringBand * 0.33 : 0;
      const inProg = (ang >= 151.5 && ang <= Math.min(progEnd, leftEnd)) ||
                     (progEnd > rightStart && (ang >= rightStart || ang <= progEnd - 360));
      let aCharge = inProg ? ringBand : 0;
      if (wifiLv >= 0) {
        const wd = Math.sqrt((px-237)*(px-237) + (py-285)*(py-285));
        const wang = Math.atan2(py-285, px-237) * 180/Math.PI;
        if (wang < -35 && wang > -145) {
          if (Math.abs(wd - 105) < 11) aInk = Math.max(aInk, wifiLv >= 2 ? 1 : 0.33);
          if (Math.abs(wd - 68) < 11) aInk = Math.max(aInk, wifiLv >= 1 ? 1 : 0.33);
        }
        if (Math.sqrt((px-237)*(px-237) + (py-262)*(py-262)) < 17) aInk = 1;
      }
      for (let k = 0; k < 4; k++) {
        const dd = Math.sqrt((px-dotx[k])*(px-dotx[k]) + (py-doty[k])*(py-doty[k]));
        if (dd < 18) aInk = Math.max(aInk, cell > k ? 1 : 0.33);
      }
      ink.push(Math.round(aInk * 15));
      charge.push(Math.round(aCharge * 15));
    }
  }
  return [png(ink), png(charge)];
}
function templateImage(data) {
  const bytes = cls("NSData").alloc().initWithBase64EncodedString_options_(data, 0);
  return cls("UIImage").imageWithData_scale_(bytes, S).imageWithRenderingMode_(2);
}
function makePanel() {
  panel = cls("UIView").alloc().initWithFrame_([0,0,W,H]);
  panel.setUserInteractionEnabled_(false);
  inkView = cls("UIImageView").alloc().initWithFrame_([0,0,W,H]);
  chargeView = cls("UIImageView").alloc().initWithFrame_([0,0,W,H]);
  panel.addSubview_(inkView); panel.addSubview_(chargeView);
  pctLabel = cls("UILabel").alloc().initWithFrame_([6,0,22,10]);
  pctLabel.setTextAlignment_(1);
  pctLabel.setFont_(cls("UIFont").boldSystemFontOfSize_(8.6));
  pctLabel.setAdjustsFontSizeToFitWidth_(true);
  panel.addSubview_(pctLabel);
}
function makeOverlay() {
  if (overlay) return;
  if (!panel) makePanel();
  let best = null, most = -1;
  try {
    const scenes = cls("UIApplication").sharedApplication().connectedScenes().allObjects();
    for (const sc of scenes) {
      if (!sc.isKindOfClass_(cls("UIWindowScene"))) continue;
      const n = (sc.activationState() === 0 ? 1 : 0) +
        (String(sc.session().role()).indexOf("Application") >= 0 ? 2 : 0);
      if (n > most) { most = n; best = sc; }
    }
  } catch (e) {}
  const bounds = cls("UIScreen").mainScreen().bounds();
  const empty = cls("UIWindow").alloc();
  try {
    overlay = best ? empty.initWithWindowScene_(best) : empty.initWithFrame_(bounds);
  } catch (e) {
    try { overlay = empty.initWithFrame_(bounds); } catch (e2) { return; }
  }
  if (!overlay) return;
  const page = cls("UIViewController").alloc().init();
  overlay.setFrame_(bounds);
  overlay.setWindowLevel_(100000001);
  overlay.setBackgroundColor_(cls("UIColor").clearColor());
  overlay.setUserInteractionEnabled_(false);
  try { page.view().setBackgroundColor_(cls("UIColor").clearColor()); } catch (e) {}
  try { page.view().setUserInteractionEnabled_(false); } catch (e) {}
  overlay.setRootViewController_(page);
  page.view().addSubview_(panel);
  overlay.setHidden_(false);
}
function isKnown(cn) {
  return cn.indexOf("STUIStatusBar") === 0 && /Battery|Wifi|Cellular|Signal|AirplaneMode/.test(cn);
}
function hideView(v) {
  try {
    if (!v.isHidden()) {
      v.setHidden_(true);
      if (hidden.indexOf(v) < 0) hidden.push(v);
    }
  } catch (e) {}
}
function walk(view, host, rightEdge, depth) {
  if (!view || depth > 8) return;
  let subs = [];
  try { subs = view.subviews(); } catch (e) { return; }
  for (const sub of subs) {
    if (!sub || sub === panel) continue;
    try {
      const cn = String(sub.class());
      let r = null;
      try { r = sub.convertRect_toView_(sub.bounds(), host); } catch (e) {}
      if (cn.indexOf("BatteryView") >= 0) batteryView = sub;
      if (cn === "STUIStatusBarStringView") {
        try { const c = sub.textColor(); if (c) tint = c; } catch (e) {}
      }
      let childCount = 0;
      try { childCount = sub.subviews().length; } catch (e) {}
      const leaf = childCount === 0;
      const prefix = /^(STUIStatusBar|_STUIStatusBar|_UIStatusBar|UIStatusBar)/.test(cn);
      const rightLeaf = leaf && r && (r[0] + r[2]/2) > rightEdge && prefix && r[2] > 1;
      if ((isKnown(cn) || rightLeaf) && r) {
        if (!cluster) cluster = r.slice();
        else {
          const x0 = Math.min(cluster[0], r[0]), y0 = Math.min(cluster[1], r[1]);
          cluster = [x0, y0, Math.max(cluster[0]+cluster[2], r[0]+r[2])-x0,
                     Math.max(cluster[1]+cluster[3], r[1]+r[3])-y0];
        }
        if (/CellularSignalView|WifiSignalIconView/.test(cn) &&
            (!leadingView || r[0] < leadingView.x)) leadingView = { v: sub, x: r[0] };
        hideView(sub);
      }
    } catch (e) {}
    walk(sub, host, rightEdge, depth + 1);
  }
}
function scan(host) {
  if (!host) return;
  let hb = null;
  try { hb = host.bounds(); } catch (e) { return; }
  const rightEdge = hb ? hb[2] * 0.52 : 0;
  leadingView = null; cluster = null;
  walk(host, host, rightEdge, 0);
}
function readData(bar) {
  if (!bar) return;
  let d = null;
  try { d = bar.currentData() || bar.currentAggregatedData(); } catch (e) {}
  if (!d) return;
  try {
    const w = d.wifiEntry();
    if (w) wifi = w.isEnabled() ? Number(w.displayValue()) : -1;
  } catch (e) {}
  try {
    const ce = d.cellularEntry();
    if (ce) cellular = ce.isEnabled() ? Number(ce.displayValue()) : -1;
  } catch (e) {}
  try {
    const be = d.mainBatteryEntry();
    if (be) { const st = Number(be.state()); charging = (st === 1 || st === 2); }
  } catch (e) {}
}
function readBattery() {
  if (!batteryView) return;
  try {
    const p = Number(batteryView.chargePercent());
    if (isFinite(p) && p >= 0) battery = Math.max(0, Math.min(1, p));
  } catch (e) {}
}
function pnum(key, def, min) {
  let v;
  try { v = pref(key); } catch (e) { return def; }
  if (v === null || v === undefined || v === '') return def;
  v = Number(v);
  if (!isFinite(v) || v < min) return def;
  return v;
}
let pin = null, positionMode = "";
function unpin() {
  if (!pin) return;
  for (const r of pin.rules) try { r.setActive_(false); } catch (e) {}
  try { panel.setTranslatesAutoresizingMaskIntoConstraints_(true); } catch (e) {}
  pin = null;
}
function islandGuide(bar, bw) {
  let fg = null; try { fg = bar.foregroundView(); } catch (e) {}
  for (const host of fg ? [bar, fg] : [bar]) {
    let guides = []; try { guides = host.layoutGuides() || []; } catch (e) {}
    for (const g of guides) {
      let id = ""; try { id = g.identifier() || ""; } catch (e) {}
      if (!/island|aperture|avoidance|sensorhousing|cutout/i.test(id)) continue;
      let rect = null; try { rect = g.layoutFrame(); } catch (e) {}
      if (!rect) continue;
      const r = host === bar ? rect : host.convertRect_toView_(rect, bar);
      if (r[2] > 40 && r[0] < bw/2 && r[0]+r[2] > bw/2 && r[0]+r[2] < bw-30)
        return { anchor: g, edge: r[0]+r[2], mode: "island" };
    }
  }
  return null;
}
function movingHost(leading, battery, bar, bw) {
  let host = leading.superview();
  for (let i = 0; host && i < 8 && !host.isEqual_(bar); i++, host = host.superview()) {
    const w = host.bounds()[2];
    if (w <= 0 || w > bw*.65 || host.isHidden() || !battery.isDescendantOfView_(host)) continue;
    if (!host.clipsToBounds() && !/StackView/.test(String(host).split(":")[0])) return host;
  }
  return null;
}
function position(bar, battery, leading, left, right, cy) {
  const bw = bar.bounds()[2], bh = bar.bounds()[3];
  const scale = Math.min(pnum("scale", 0.9, 0.1), 2*cy/H, 2*(bh-cy)/H);
  const limit = bw - 18, gap = 6;
  let link = null;
  try { link = islandGuide(bar, bw); } catch (e) {}
  if (!link && leading) link = { anchor: leading, edge: left, mode: "signals" };
  if (link && link.mode === "signals") {
    try {
      const host = movingHost(leading, battery, bar, bw);
      if (host) {
        const half = W*scale/2;
        const x = Math.min(limit-half, left+gap+half);
        const point = bar.convertPoint_toView_([x, cy], host);
        unpin();
        if (!panel.superview() || !panel.superview().isEqual_(host)) host.addSubview_(panel);
        panel.setTransform_([scale,0,0,scale,0,0]);
        const old = panel.center();
        if (!old || Math.abs(old[0]-point[0]) >= .25 || Math.abs(old[1]-point[1]) >= .25)
          panel.setCenter_(point);
        if (positionMode !== "group") log("DuoBarJS anchor=group");
        positionMode = "group";
        return;
      }
    } catch (e) { log("DuoBarJS group error " + e); }
  }
  if (link) {
    const factor = Math.min(scale, (limit-link.edge)/W);
    if (factor >= .68) {
      try {
        const half = W*factor/2, dx = gap + half;
        if (!panel.superview() || !panel.superview().isEqual_(bar)) bar.addSubview_(panel);
        if (pin && pin.mode === link.mode && pin.anchor.isEqual_(link.anchor)) {
          if (pin.dx !== dx) { pin.x.setConstant_(dx); pin.bound.setConstant_(-18-half); pin.dx = dx; }
        } else {
          unpin();
          const origin = link.mode === "island" ? link.anchor.rightAnchor() : link.anchor.leftAnchor();
          const x = panel.centerXAnchor().constraintEqualToAnchor_constant_(origin, dx);
          const bound = panel.centerXAnchor().constraintLessThanOrEqualToAnchor_constant_(bar.rightAnchor(), -18-half);
          const y = panel.centerYAnchor().constraintEqualToAnchor_(battery.centerYAnchor());
          x.setPriority_(248); y.setPriority_(248); bound.setPriority_(249);
          const rules = [panel.widthAnchor().constraintEqualToConstant_(W),
                         panel.heightAnchor().constraintEqualToConstant_(H), x, y, bound];
          pin = { anchor: link.anchor, mode: link.mode, rules, x, bound, dx };
          panel.setTranslatesAutoresizingMaskIntoConstraints_(false);
          panel.setCenter_([Math.min(link.edge+dx, limit-half), cy]);
          for (const r of rules) r.setActive_(true);
          log("DuoBarJS anchor=" + link.mode);
        }
        panel.setTransform_([factor,0,0,factor,0,0]);
        positionMode = link.mode;
        return;
      } catch (e) { log("DuoBarJS pin error " + e); }
    }
  }
  unpin();
  if (!panel.superview() || !panel.superview().isEqual_(bar)) bar.addSubview_(panel);
  panel.setTransform_([scale,0,0,scale,0,0]);
  panel.setCenter_([(left+right)/2, cy]);
  positionMode = "center";
}
function render() {
  if (!enabled) return;
  if (!panel) makePanel();
  const pct = Math.max(0, Math.min(100, Math.round((battery < 0 ? 1 : battery) * 100)));
  const maskKey = pct + ":" + wifi + ":" + cellular;
  if (maskKey !== lastKey) {
    const imgs = masks(pct, wifi, cellular);
    inkView.setImage_(templateImage(imgs[0]));
    chargeView.setImage_(templateImage(imgs[1]));
    pctLabel.setText_(String(pct));
    lastKey = maskKey;
  }
  const colors = cls("UIColor");
  const t = tint || colors.whiteColor();
  inkView.setTintColor_(t);
  pctLabel.setTextColor_(t);
  chargeView.setTintColor_(charging ? colors.systemGreenColor()
    : (pct <= 20 ? colors.systemRedColor() : t));
  panel.setHidden_(false);
}
function process(bar) {
  if (!enabled || busy) return;
  busy = true;
  try {
    if (bar) {
      lastBar = bar;
      readData(bar);
      try { const c = bar.foregroundColor(); if (c) tint = c; } catch (e) {}
      let host = null;
      try { host = bar.foregroundView() || bar; } catch (e) {}
      if (host) scan(host);
    }
    if (batteryView) readBattery();
    if (battery < 0) battery = 1;
    render();
    if (bar && batteryView && cluster) {
      // cluster is in foregroundView coords; convert to bar coords
      let left = cluster[0], right = cluster[0]+cluster[2], cy = cluster[1]+cluster[3]/2;
      try {
        const fg = bar.foregroundView();
        if (fg && !fg.isEqual_(bar)) {
          const o = fg.convertRect_toView_([0,0,0,0], bar);
          left += o[0]; right += o[0]; cy += o[1];
        }
      } catch (e) {}
      position(bar, batteryView, leadingView ? leadingView.v : null, left, right, cy);
    }
    if (!logged) { log("DuoBarJS data wifi=" + wifi + " cellular=" + cellular); logged = true; }
  } catch (e) { log("DuoBarJS error " + e); }
  busy = false;
}
function pickBar() {
  let arr = null;
  try { arr = views("STUIStatusBar"); } catch (e) {}
  if (arr) {
    let best = null, bestScore = -1, first = null;
    try {
      for (const b of arr) {
        if (!first) first = b;
        let score = 0;
        try {
          const w = b.window();
          if (w) {
            score += 2;
            try { if (!w.isHidden()) score += 2; } catch (e) {}
            try {
              const sc = w.windowScene();
              if (sc && sc.activationState() === 0) score += 4;
            } catch (e) {}
          }
        } catch (e) {}
        if (score > bestScore) { bestScore = score; best = b; }
      }
    } catch (e) {}
    if (best) return best;
    if (first) return first;
  }
  return lastBar;
}
hook("STUIStatusBar", "layoutSubviews", (self, orig) => {
  orig();
  process(self);
});
hook("STUIStatusBarStringView", "applyStyleAttributes:", (self, orig, attributes) => {
  orig(attributes);
  try {
    const c = attributes && attributes.valueForKey_("textColor");
    if (c) {
      tint = c;
      if (enabled && inkView) {
        inkView.setTintColor_(c);
        pctLabel.setTextColor_(c);
        if (chargeView) {
          const pct = Math.round((battery < 0 ? 1 : battery) * 100);
          chargeView.setTintColor_(charging ? cls("UIColor").systemGreenColor()
            : (pct <= 20 ? cls("UIColor").systemRedColor() : c));
        }
      }
    }
  } catch (e) {}
});
every(0.25, () => {
  if (!enabled) return;
  process(pickBar());
});
onSwitch(on => {
  enabled = !!on;
  if (!enabled) {
    try { unpin(); if (panel) panel.removeFromSuperview(); } catch (e) {}
    try { if (overlay) overlay.setHidden_(true); } catch (e) {}
    for (const v of hidden) { try { v.setHidden_(false); } catch (e) {} }
    hidden.length = 0;
    lastKey = "";
  } else {
    lastKey = "";
    process(pickBar());
  }
});
log("DuoBarJS v1.5 loaded");
