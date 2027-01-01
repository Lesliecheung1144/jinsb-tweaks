// DuoBarJS v0.1 - iPhone Duo style combined status glyph, after 34306/DuoBar (jailbreak tweak) logic.
// Hides stock signal/wifi/battery glyphs, draws battery ring + network center in an overlay window.
let enabled = true, colour = null, logged = false, wifiSeen = false, cellSeen = false;
const hidden = [];
function scene() {
  let best = null, most = -1;
  for (const s of cls("UIApplication").sharedApplication().connectedScenes().allObjects()) {
    if (!s.isKindOfClass_(cls("UIWindowScene"))) continue;
    const n = (s.activationState() === 0 ? 1 : 0) + (s.session().role() === "UIWindowSceneSessionRoleApplication" ? 2 : 0);
    if (n > most) { most = n; best = s; }
  }
  return best;
}
const screen = cls("UIScreen").mainScreen().bounds();
const clear = cls("UIColor").clearColor();
const first = scene();
const empty = cls("UIWindow").alloc();
const window = first ? empty.initWithWindowScene_(first) : empty.initWithFrame_(screen);
const page = cls("UIViewController").alloc().init();
window.setFrame_(screen); window.setWindowLevel_(100000001);
window.setBackgroundColor_(clear); window.setUserInteractionEnabled_(false);
page.view().setBackgroundColor_(clear); page.view().setUserInteractionEnabled_(false);
window.setRootViewController_(page);

const SIZE = 22;
const ring = cls("UIView").alloc().initWithFrame_([0, 0, SIZE, SIZE]);
ring.setUserInteractionEnabled_(false);
page.view().addSubview_(ring);
function arcLayer(width, alpha) {
  const l = cls("CAShapeLayer").layer();
  const p = cls("UIBezierPath").bezierPathWithArcCenter_radius_startAngle_endAngle_clockwise_(
    [SIZE/2, SIZE/2], SIZE/2 - 2, -Math.PI/2, Math.PI * 1.5, true);
  l.setPath_(p.CGPath()); l.setFillColor_(clear.CGColor());
  l.setLineWidth_(width); l.setLineCap_("round"); l.setOpacity_(alpha);
  ring.layer().addSublayer_(l); return l;
}
const track = arcLayer(2.5, 0.25), arc = arcLayer(2.5, 1);
const center = cls("UIImageView").alloc().initWithFrame_([SIZE/2 - 6, SIZE/2 - 6, 12, 12]);
center.setContentMode_(1); ring.addSubview_(center);
const bolt = cls("UILabel").alloc().initWithFrame_([SIZE - 9, -3, 10, 10]);
bolt.setText_("⚡"); bolt.setFont_(cls("UIFont").systemFontOfSize_(8)); ring.addSubview_(bolt);

function layout() {
  const w = page.view().bounds()[2];
  const x = w - SIZE - (Number(pref("rightMargin")) || 14);
  ring.setFrame_([x, Number(pref("topOffset")) || 12, SIZE, SIZE]);
}
function paint() {
  const c = colour || cls("UIColor").whiteColor();
  track.setStrokeColor_(c.CGColor()); arc.setStrokeColor_(c.CGColor());
  center.setTintColor_(c);
}
hook("STUIStatusBarStringView", "applyStyleAttributes:", (self, orig, attributes) => {
  orig(attributes);
  try { const c = attributes && attributes.valueForKey_("textColor");
    if (c && (!colour || !c.isEqual_(colour))) { colour = c; paint(); } } catch (e) {}
});
function walk(view, depth) {
  if (!view || depth > 8) return;
  let subs = [];
  try { subs = view.subviews(); } catch (e) { return; }
  for (const sub of subs) {
    try {
      const cn = String(sub.class());
      if (!logged && cn.indexOf("STUIStatusBar") === 0) log("glyph candidate: " + cn);
      const known = cn.indexOf("STUIStatusBar") === 0 &&
        /Battery|Wifi|Cellular|Signal|AirplaneMode/.test(cn);
      if (known) {
        if (/Wifi/.test(cn) && !sub.isHidden()) wifiSeen = true;
        if (/Cellular|Signal/.test(cn) && !sub.isHidden()) cellSeen = true;
        if (enabled && !sub.isHidden()) { sub.setHidden_(true); hidden.push(sub); }
      }
      // battery percent text next to the glyphs
      if (enabled && sub.isKindOfClass_(cls("UILabel"))) {
        const t = sub.text();
        if (typeof t === "string" && /^\d{1,3}%?$/.test(t) && sub.frame()[0] > screen[2] * 0.6) {
          if (!sub.isHidden()) { sub.setHidden_(true); hidden.push(sub); }
        }
      }
    } catch (e) {}
    walk(sub, depth + 1);
  }
}
function scan() {
  if (!enabled) return;
  wifiSeen = false; cellSeen = false;
  for (const v of views("STUIStatusBarStringView")) {
    let host = v;
    for (let i = 0; i < 4; i++) { const s = host.superview(); if (!s) break; host = s; }
    walk(host, 0);
  }
  logged = true;
  // battery
  const dev = cls("UIDevice").currentDevice();
  dev.setBatteryMonitoringEnabled_(true);
  const level = dev.batteryLevel(), state = dev.batteryState();
  arc.setStrokeEnd_(level >= 0 ? Math.max(0.03, level) : 1);
  bolt.setHidden_(!(state === 2 || state === 3));
  const sym = wifiSeen ? "wifi" : (cellSeen ? "antenna.radiowaves.left.and.right" : "wifi.slash");
  try { center.setImage_(cls("UIImage").systemImageNamed_(sym)); } catch (e) {}
  layout(); paint();
}
every(2, scan);
scan(); window.setHidden_(false);
onPrefs(layout);
onSwitch(on => {
  enabled = on; window.setHidden_(!on);
  if (!on) { for (const v of hidden) { try { v.setHidden_(false); } catch (e) {} } hidden.length = 0; }
  else scan();
});
log("DuoBarJS v0.1 loaded");
