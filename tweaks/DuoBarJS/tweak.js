// DuoBarJS v1.4 - template-image engine (technique after Lober26 DuoBar):
// ring/wifi/dots rendered as template PNG masks; UIKit tint does the coloring.
// Style: percent on top, charging-green progress arc, wifi center, cellular dots.
let enabled = true, busy = false, logged = false;
let wifi = 3, cellular = 4, battery = -1, charging = false, tint = null, batteryView = null, leadingView = null;
const hidden = [];
let panel = null, inkView = null, chargeView = null, pctLabel = null, lastKey = "";
const W = 34, H = 34, S = 3;

// --- minimal PNG encoder (indexed, 16 alpha levels) ---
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
// --- masks in our design space (436 units, centre 237,211, r 163) ---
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
      // wifi fan: two arcs + dot, centre ~(237,250)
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
let overlay = null;
function makeOverlay() {
  let best = null, most = -1;
  for (const sc of cls("UIApplication").sharedApplication().connectedScenes().allObjects()) {
    if (!sc.isKindOfClass_(cls("UIWindowScene"))) continue;
    const n = (sc.activationState() === 0 ? 1 : 0) +
      (sc.session().role() === "UIWindowSceneSessionRoleApplication" ? 2 : 0);
    if (n > most) { most = n; best = sc; }
  }
  const screen = cls("UIScreen").mainScreen().bounds();
  const empty = cls("UIWindow").alloc();
  overlay = best ? empty.initWithWindowScene_(best) : empty.initWithFrame_(screen);
  const page = cls("UIViewController").alloc().init();
  overlay.setFrame_(screen); overlay.setWindowLevel_(100000001);
  overlay.setBackgroundColor_(cls("UIColor").clearColor());
  overlay.setUserInteractionEnabled_(false);
  page.view().setBackgroundColor_(cls("UIColor").clearColor());
  page.view().setUserInteractionEnabled_(false);
  overlay.setRootViewController_(page);
  page.view().addSubview_(panel);
  overlay.setHidden_(false);
}
function isKnown(cn) {
  return cn.indexOf("STUIStatusBar") === 0 && /Battery|Wifi|Cellular|Signal|AirplaneMode/.test(cn);
}
function walk(view, host, rightEdge, cluster, depth) {
  if (!view || depth > 8) return cluster;
  let subs = []; try { subs = view.subviews(); } catch (e) { return cluster; }
  for (const sub of subs) {
    if (sub === panel) continue;
    try {
      const cn = String(sub.class());
      let r = null;
      try { r = sub.convertRect_toView_(sub.bounds(), host); } catch (e) {}
      if (cn === "STUIStatusBarStringView") {
        try { const t = sub.text();
          if (r && (r[0] + r[2]/2) > rightEdge && typeof t === "string" && /^\d{1,3}%?$/.test(t))
            battery = parseInt(t, 10) / 100;
          if (sub.textColor()) tint = sub.textColor();
        } catch (e) {}
      }
      if (/BatteryView/.test(cn)) batteryView = sub;
      if (/CellularSignalView|WifiSignalIconView/.test(cn) && r && (!leadingView || r[0] < leadingView.x))
        leadingView = { v: sub, x: r[0] };
      const leaf = sub.subviews().length === 0;
      const prefix = /^(STUIStatusBar|_STUIStatusBar|_UIStatusBar|UIStatusBar)/.test(cn);
      const match = isKnown(cn) || (leaf && r && (r[0] + r[2]/2) > rightEdge && prefix && r[2] > 1);
      if (match && enabled) {
        if ((!sub.isHidden() || hidden.indexOf(sub) >= 0) && r) {
          cluster = cluster ? [Math.min(cluster[0], r[0]), Math.min(cluster[1], r[1]),
            Math.max(cluster[0]+cluster[2], r[0]+r[2]) - Math.min(cluster[0], r[0]),
            Math.max(cluster[1]+cluster[3], r[1]+r[3]) - Math.min(cluster[1], r[1])] : r;
        }
        if (!sub.isHidden()) { sub.setHidden_(true); if (hidden.indexOf(sub) < 0) hidden.push(sub); }
      }
    } catch (e) {}
    cluster = walk(sub, host, rightEdge, cluster, depth + 1);
  }
  return cluster;
}
function process(bar) {
  if (!enabled || busy) return;
  busy = true;
  try {
    const host = bar.foregroundView() || bar;
    if (!host || !bar.window()) { busy = false; return; }
    let d = null;
    try { d = bar.currentData() || bar.currentAggregatedData(); } catch (e) {}
    if (d) {
      try { const w = d.wifiEntry(); if (w) wifi = w.isEnabled() ? w.displayValue() : -1; } catch (e) {}
      try { const ce = d.cellularEntry(); if (ce) cellular = ce.isEnabled() ? ce.displayValue() : -1; } catch (e) {}
      try { const st = d.mainBatteryEntry().state(); charging = (st === 1 || st === 2); } catch (e) {}
      if (!logged) { log("data wifi=" + wifi + " cellular=" + cellular); logged = true; }
    }
    try { const c = bar.foregroundColor(); if (c) tint = c; } catch (e) {}
    if (battery < 0) battery = 1;
    if (!panel) makePanel();
    const hb = host.bounds();
    leadingView = null;
    const cluster = walk(host, host, hb[2] * 0.52, null, 0);
    if (!cluster) { busy = false; return; }
    if (!overlay) makeOverlay();
    if (overlay.isHidden()) overlay.setHidden_(false);
    const pct = Math.round(battery * 100);
    const key = [pct, wifi, cellular, charging].join(":");
    if (key !== lastKey) {
      const imgs = masks(pct, wifi, cellular);
      inkView.setImage_(templateImage(imgs[0]));
      chargeView.setImage_(templateImage(imgs[1]));
      pctLabel.setText_(String(pct));
      lastKey = key;
    }
    const t = tint || cls("UIColor").whiteColor();
    inkView.setTintColor_(t);
    pctLabel.setTextColor_(t);
    const colors = cls("UIColor");
    chargeView.setTintColor_(charging ? colors.systemGreenColor()
      : (pct <= 20 ? colors.systemRedColor() : t));
    const scale = Number(pref("scale")) || 1;
    const sw = cls("UIScreen").mainScreen().bounds()[2];
    panel.setTransform_([scale,0,0,scale,0,0]);
    panel.setCenter_([sw - (Number(pref("rightMargin")) || 32), Number(pref("topOffset")) || 28]);
    panel.setHidden_(false);
  } catch (e) { log("DuoBarJS error " + e); }
  busy = false;
}
hook("STUIStatusBar", "layoutSubviews", (self, orig) => { orig(); process(self); });
hook("STUIStatusBarStringView", "applyStyleAttributes:", (self, orig, attributes) => {
  orig(attributes);
  try { const c = attributes && attributes.valueForKey_("textColor");
    if (c) { tint = c;
      if (inkView) { inkView.setTintColor_(c); pctLabel.setTextColor_(c);
        if (!charging && Math.round(battery*100) > 20) chargeView.setTintColor_(c); } }
  } catch (e) {}
});
every(0.25, () => { for (const b of views("STUIStatusBar")) process(b); });
onSwitch(on => {
  enabled = on;
  if (!on) {
    if (panel) panel.setHidden_(true);
    for (const v of hidden) { try { v.setHidden_(false); } catch (e) {} }
    hidden.length = 0;
  }
});
log("DuoBarJS v1.4 loaded");
