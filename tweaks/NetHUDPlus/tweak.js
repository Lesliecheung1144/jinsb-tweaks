// NetHUD+ - restyles the built-in NetHUD line (a UILabel whose text starts with the up arrow):
// colour, x/y offset, font size, weight, opacity, optional translucent backdrop.
const COLORS = {
  "白色": [1, 1, 1], "黑色": [0, 0, 0], "红色": [1, 0.23, 0.19], "橙色": [1, 0.58, 0],
  "黄色": [1, 0.8, 0], "绿色": [0.2, 0.78, 0.35], "青色": [0.35, 0.78, 0.98],
  "蓝色": [0, 0.48, 1], "紫色": [0.69, 0.32, 0.87], "粉色": [1, 0.18, 0.33]
};
let applying = false;
let enabled = true;

function isNetLabel(self) {
  try {
    const t = self.text();
    return typeof t === "string" && t.indexOf("↑") === 0 && t.indexOf("↓") > 0;
  } catch (e) { return false; }
}
function ourColor() {
  const c = COLORS[pref("color")];
  if (!c) return null;
  return cls("UIColor").colorWithRed_green_blue_alpha_(c[0], c[1], c[2], 1);
}
function applyStyle(label) {
  if (!enabled || applying) return;
  applying = true;
  try {
    const size = Number(pref("fontSize")) || 9;
    const weight = pref("bold") ? 0.4 : 0;
    label.setFont_(cls("UIFont").systemFontOfSize_weight_(size, weight));
    const col = ourColor();
    if (col) label.setTextColor_(col);
    label.setAlpha_(Math.max(0.2, Math.min(1, (Number(pref("opacity")) || 100) / 100)));
    label.setClipsToBounds_(false);
    if (pref("background")) {
      label.setBackgroundColor_(cls("UIColor").colorWithRed_green_blue_alpha_(0, 0, 0, 0.35));
      const layer = label.layer();
      layer.setCornerRadius_(size * 0.7);
      layer.setMasksToBounds_(true);
    } else {
      label.setBackgroundColor_(cls("UIColor").clearColor());
      label.layer().setMasksToBounds_(false);
    }
  } catch (e) { log("NetHUD+ style error", String(e)); }
  applying = false;
}
function transformFrame(f) {
  const size = Number(pref("fontSize")) || 9;
  const scale = size / 9;
  const w = f[2] * scale, h = Math.max(f[3], size + 4);
  return [f[0] - (w - f[2]) / 2 + (Number(pref("xOffset")) || 0),
          f[1] + (Number(pref("yOffset")) || 0), w, h];
}
// NetHUD re-centres the line whenever the text changes; shift every frame it sets.
hook("UILabel", "setFrame:", (self, orig, frame) => {
  if (enabled && !applying && isNetLabel(self)) orig(transformFrame(frame));
  else orig(frame);
});
// New text each second: re-apply font/colour (the adaptive colour hook below may fight us).
hook("UILabel", "setText:", (self, orig, text) => {
  orig(text);
  if (enabled && typeof text === "string" && text.indexOf("↑") === 0) applyStyle(self);
});
// Block NetHUD's adaptive colour when a fixed colour is chosen.
hook("UILabel", "setTextColor:", (self, orig, color) => {
  if (enabled && !applying && isNetLabel(self)) {
    const col = ourColor();
    if (col) { orig(col); return; }
  }
  orig(color);
});
function refresh() {
  for (const label of views("UILabel")) {
    if (!isNetLabel(label)) continue;
    applyStyle(label);
    const f = label.frame();
    // Re-centre from the host width, then transform, so slider changes apply at once.
    try {
      const host = label.superview().bounds()[2];
      const baseW = f[2] / ((Number(pref("fontSize")) || 9) / 9);
      label.setFrame_([(host - baseW) / 2, 2, baseW, f[3]]);
    } catch (e) {}
  }
}
refresh();
after(2.5, refresh);
onPrefs(refresh);
onSwitch(on => {
  enabled = on;
  if (on) refresh();
  else for (const label of views("UILabel")) if (isNetLabel(label)) {
    label.setFont_(cls("UIFont").systemFontOfSize_(9));
    label.setAlpha_(1);
    label.setBackgroundColor_(cls("UIColor").clearColor());
  }
});
log("NetHUD+ loaded");
