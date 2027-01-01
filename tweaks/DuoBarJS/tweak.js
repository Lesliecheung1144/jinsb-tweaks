// DuoBarJS v0.9 - faithful JS port of 34306/DuoBar logic:
// hook STUIStatusBar layoutSubviews, read wifi/cellular from status bar data,
// hide stock glyphs in foregroundView, draw Duo ring in place.
let enabled = true, busy = false, logged = false;
let wifi = 3, cellular = 4, battery = -1, charging = false, tint = null;
const hidden = [];
let ring = null, layers = null, pctLabel = null, lastSize = 30, batteryView = null, pinnedTo = null, pinRules = [];

function makeRing() {
  const v = cls("UIView").alloc().initWithFrame_([0, 0, 30, 30]);
  v.setUserInteractionEnabled_(false); v.setBackgroundColor_(cls("UIColor").clearColor());
  const L = {};
  const mk = () => { const l = cls("CAShapeLayer").layer();
    l.setFillColor_(cls("UIColor").clearColor().CGColor()); l.setLineCap_("round");
    v.layer().addSublayer_(l); return l; };
  L.trackL = mk(); L.trackR = mk(); L.arcL = mk(); L.arcR = mk();
  L.wifi1 = mk(); L.wifi2 = mk();
  L.dot = cls("CAShapeLayer").layer(); v.layer().addSublayer_(L.dot);
  L.dots = [mk(), mk(), mk(), mk()];
  for (const d of L.dots) d.setStrokeColor_(cls("UIColor").clearColor().CGColor());
  pctLabel = cls("UILabel").alloc().init();
  pctLabel.setTextAlignment_(1); v.addSubview_(pctLabel);
  layers = L; return v;
}
function draw(size, tint) {
  lastSize = size;
  try { cls("CATransaction").begin(); cls("CATransaction").setDisableActions_(true); } catch (e) {}
  const s = size / 436, X = v => size/2 + (v - 237) * s, Y = v => size/2 + (v - 211) * s;
  const cx = X(237), cy = Y(211), r = 163 * s, ringW = 26 * s;
  let lum = 1;
  try { const c = tint.CGColor(); const comps = cls("CIColor").colorWithCGColor_(c);
    lum = 0.299*comps.red() + 0.587*comps.green() + 0.114*comps.blue(); } catch (e) {}
  const inactive = cls("UIColor").colorWithWhite_alpha_(lum < 0.5 ? 0 : 1, 0.33);
  let bcol = tint;
  const pct = Math.round(battery * 100);
  if (charging) bcol = cls("UIColor").colorWithRed_green_blue_alpha_(52/255, 199/255, 89/255, 1);
  else if (pct <= 20) bcol = cls("UIColor").colorWithRed_green_blue_alpha_(1, 59/255, 48/255, 1);
  const arcPath = (a0, a1) => cls("UIBezierPath").bezierPathWithArcCenter_radius_startAngle_endAngle_clockwise_(
    [cx, cy], r, a0 * Math.PI/180, a1 * Math.PI/180, true).CGPath();
  const setArc = (l, a0, a1, col) => { l.setPath_(arcPath(a0, a1)); l.setLineWidth_(ringW);
    l.setStrokeColor_(col.CGColor()); l.setHidden_(a1 <= a0); };
  const full = pct >= 100, leftEnd = full ? 231 : 236, rightStart = full ? 309 : 304;
  setArc(layers.trackL, 151.5, leftEnd, inactive);
  setArc(layers.trackR, rightStart, 388.5, inactive);
  const progEnd = 151.5 + 237 * Math.max(0, Math.min(1, battery));
  setArc(layers.arcL, 151.5, Math.min(progEnd, leftEnd), bcol);
  setArc(layers.arcR, rightStart, Math.min(progEnd, 388.5), bcol);
  pctLabel.setText_(String(pct));
  pctLabel.setFont_(cls("UIFont").boldSystemFontOfSize_(Math.max(7, 92 * s)));
  pctLabel.setTextColor_(tint);
  pctLabel.setFrame_([cx - 90*s, Y(60) - 70*s, 180*s, 140*s]); pctLabel.setHidden_(false);
  // cellular dots
  const dotx = [143, 202, 272, 331], doty = [342, 372, 372, 342];
  for (let i = 0; i < 4; i++) {
    const p = cls("UIBezierPath").bezierPathWithArcCenter_radius_startAngle_endAngle_clockwise_(
      [X(dotx[i]), Y(doty[i])], 18*s, 0, Math.PI*2, true);
    layers.dots[i].setPath_(p.CGPath());
    layers.dots[i].setFillColor_((cellular > i ? tint : inactive).CGColor());
  }
  // wifi fan
  const wifiPath = (x0,y0,x1,y1,cx0,cy0,cx1,cy1) => {
    const p = cls("UIBezierPath").bezierPath();
    p.moveToPoint_([X(x0), Y(y0)]);
    p.addCurveToPoint_controlPoint1_controlPoint2_([X(x1), Y(y1)], [X(cx0), Y(cy0)], [X(cx1), Y(cy1)]);
    return p.CGPath();
  };
  const showWifi = wifi >= 0;
  layers.wifi1.setHidden_(!showWifi); layers.wifi2.setHidden_(!showWifi); layers.dot.setHidden_(!showWifi);
  if (showWifi) {
    layers.wifi1.setPath_(wifiPath(171,194,304,194,205,160,269,160));
    layers.wifi1.setLineWidth_(21*s);
    layers.wifi1.setStrokeColor_((wifi >= 2 ? tint : inactive).CGColor());
    layers.wifi2.setPath_(wifiPath(199,224,277,224,220,203,256,203));
    layers.wifi2.setLineWidth_(21*s);
    layers.wifi2.setStrokeColor_((wifi >= 1 ? tint : inactive).CGColor());
    const dp = cls("UIBezierPath").bezierPathWithArcCenter_radius_startAngle_endAngle_clockwise_(
      [X(237), Y(262)], 17*s, 0, Math.PI*2, true);
    layers.dot.setPath_(dp.CGPath()); layers.dot.setFillColor_(tint.CGColor());
  }
  try { cls("CATransaction").commit(); } catch (e) {}
}
function isKnown(cn) {
  return cn.indexOf("STUIStatusBar") === 0 && /Battery|Wifi|Cellular|Signal|AirplaneMode/.test(cn);
}
function walk(view, host, rightEdge, cluster, depth) {
  if (!view || depth > 8) return cluster;
  let subs = []; try { subs = view.subviews(); } catch (e) { return cluster; }
  for (const sub of subs) {
    if (sub === ring) continue;
    try {
      const cn = String(sub.class());
      let r = null;
      try { r = sub.convertRect_toView_(sub.bounds(), host); } catch (e) {}
      const leaf = sub.subviews().length === 0;
      const prefix = /^(STUIStatusBar|_STUIStatusBar|_UIStatusBar|UIStatusBar)/.test(cn);
      if (cn === "STUIStatusBarStringView") {
        try { const t = sub.text();
          if (r && (r[0] + r[2]/2) > rightEdge && typeof t === "string" && /^\d{1,3}%?$/.test(t))
            battery = parseInt(t, 10) / 100;
          if (sub.textColor()) tint = sub.textColor();
        } catch (e) {}
      }
      if (/BatteryView/.test(cn)) batteryView = sub;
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
    // data model
    let d = null;
    try { d = bar.currentData() || bar.currentAggregatedData(); } catch (e) {}
    if (d) {
      try { const w = d.wifiEntry(); if (w) wifi = w.isEnabled() ? w.displayValue() : -1; } catch (e) {}
      try { const ce = d.cellularEntry(); if (ce) cellular = ce.isEnabled() ? ce.displayValue() : -1; } catch (e) {}
      for (const name of ["batteryEntry","mainBatteryEntry","batteryPercentEntry","batteryLevelEntry"]) {
        try { const b = d[name]();
          if (b) { if (!logged) log(name + " enabled=" + b.isEnabled() + " value=" + b.displayValue());
            if (b.isEnabled()) { const v = b.displayValue(); if (v >= 0 && v <= 100) battery = v / 100; } break; }
        } catch (e) { if (!logged) log(name + " no"); }
      }
      if (!logged) log("data wifi=" + wifi + " cellular=" + cellular + " battery=" + battery);
    } else if (!logged) log("no status bar data");
    logged = true;
    // charging state via UIDevice (read-only state, no monitoring enable)
    try { const dev = cls("UIDevice").currentDevice();
      const st = dev.batteryState(); charging = (st === 2 || st === 3);
      if (battery < 0) { const lv = dev.batteryLevel(); if (lv >= 0) battery = lv; }
    } catch (e) {}
    if (battery < 0) battery = 1;
    if (!ring) ring = makeRing();
    const hb = host.bounds();
    const cluster = walk(host, host, hb[2] * 0.52, null, 0);
    // Pin to the battery glyph with low-priority constraints: UIKit layout
    // then carries the ring through swipe-home like a native glyph.
    if (ring.superview() !== host) { host.addSubview_(ring); pinnedTo = null; }
    const size = 30 * (Number(pref("scale")) || 1);
    const cx = cluster[0] + cluster[2]/2, cy = cluster[1] + cluster[3]/2;
    let pinned = false;
    if (batteryView) {
      try {
        if (!pinnedTo || !pinnedTo.isEqual_(batteryView)) {
          for (const r of pinRules) r.setActive_(false);
          pinRules = [];
          const br = batteryView.convertRect_toView_(batteryView.bounds(), host);
          const dx = cx - (br[0] + br[2]/2);
          ring.setTranslatesAutoresizingMaskIntoConstraints_(false);
          const x = ring.centerXAnchor().constraintEqualToAnchor_constant_(batteryView.centerXAnchor(), dx);
          const y = ring.centerYAnchor().constraintEqualToAnchor_(batteryView.centerYAnchor());
          x.setPriority_(248); y.setPriority_(248);
          pinRules = [ring.widthAnchor().constraintEqualToConstant_(size),
                      ring.heightAnchor().constraintEqualToConstant_(size), x, y];
          for (const r of pinRules) r.setActive_(true);
          pinnedTo = batteryView;
          log("DuoBarJS pinned dx=" + Math.round(dx));
        }
        pinned = true;
      } catch (e) { log("DuoBarJS pin error " + e); }
    }
    if (!pinned) {
      ring.setTranslatesAutoresizingMaskIntoConstraints_(true);
      ring.setFrame_([Math.round(cx - size/2), Math.round(cy - size/2), size, size]);
    }
    host.bringSubviewToFront_(ring);
    draw(size, tint || cls("UIColor").whiteColor());
  } catch (e) { log("DuoBarJS error " + e); }
  busy = false;
}
hook("STUIStatusBar", "layoutSubviews", (self, orig) => { orig(); process(self); });
hook("STUIStatusBarStringView", "applyStyleAttributes:", (self, orig, attributes) => {
  orig(attributes);
  try { const c = attributes && attributes.valueForKey_("textColor");
    if (c && (!tint || !c.isEqual_(tint))) { tint = c; if (ring && !ring.isHidden()) draw(lastSize, tint); } } catch (e) {}
});
every(0.25, () => { for (const b of views("STUIStatusBar")) process(b); });
onSwitch(on => {
  enabled = on;
  if (!on) {
    if (ring) ring.setHidden_(true);
    for (const v of hidden) { try { v.setHidden_(false); } catch (e) {} }
    hidden.length = 0;
  }
});
log("DuoBarJS v0.9 loaded");
