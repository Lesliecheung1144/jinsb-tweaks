// ChunYaNoAds v0.2 - GDT (优量汇) confirmed present in v0.1 log; others absent.
// Adds: more GDT entry points + presentation logging to identify the 2nd ad.
const targets = [
  ["GDTSplashAd", "loadAdAndShowInWindow:"],
  ["GDTSplashAd", "loadAdAndShowInWindow:withBottomView:"],
  ["GDTSplashAd", "loadAdAndShowInWindow:withLogoImage:skipView:"],
  ["GDTSplashAd", "loadAd"],
  ["GDTUnifiedInterstitialAd", "loadAd"],
  ["GDTUnifiedInterstitialAd", "presentAdFromRootViewController:"],
  ["GDTUnifiedNativeAd", "loadAdWithAdCount:"],
  ["GDTNativeExpressAd", "loadAd:"],
];
const turns = targets.map(([c, sel]) => always(c, sel, 0));
// Identify whatever presents the second ad: log presented view-controller classes.
hook("UIViewController", "presentViewController:animated:completion:", (self, orig, vc, animated, completion) => {
  try { log("present: " + String(vc.class())); } catch (e) {}
  orig(vc, animated, completion);
});
hook("UIViewController", "viewDidAppear:", (self, orig, animated) => {
  orig(animated);
  try {
    const n = String(self.class());
    if (/ad|splash|popup|gdt|banner|interstitial/i.test(n)) log("appeared: " + n);
  } catch (e) {}
});
log("ChunYaNoAds v0.2 loaded");
onSwitch(on => { for (const t of turns) t(on); });
