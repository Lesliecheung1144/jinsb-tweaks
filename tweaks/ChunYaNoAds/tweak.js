// ChunYaNoAds v0.1 - diagnostic + splash/popup ad block for com.zyx.xuncha (大师兄)
// always() on a class/method that does not exist only logs "does not exist",
// so the log after Inject tells us which ad SDKs this app actually contains.
const targets = [
  // 穿山甲 CSJ
  ["BUSplashAdView", "loadAdData"],
  ["BUNativeExpressSplashView", "loadAdData"],
  // 优量汇 GDT
  ["GDTSplashAd", "loadAdAndShowInWindow:"],
  ["GDTSplashAd", "loadAdAndShowInWindow:withBottomView:"],
  // 快手 KSAd
  ["KSSplashAdView", "loadAdData"],
  // 百度
  ["BaiduMobAdSplash", "loadAndDisplayUsingKeyWindow:"],
  // Sigmob
  ["WindSplashAd", "loadAdAndShowWithWindow:"],
  // GroMore
  ["ABUSplashAdView", "loadAdData"],
  // TopOn / AnyThink
  ["ATAdManager", "loadADWithPlacementID:extra:delegate:"],
];
const turns = targets.map(([c, sel]) => always(c, sel, 0));
log("ChunYaNoAds v0.1 loaded");
onSwitch(on => { for (const t of turns) t(on); });
