// DockDuo : le dock à la verticale, sur le bord droit ou gauche, comme sur l'iPhone Duo.
// Le dock reste celui d'iOS : il est placé dans un support tourné, et chaque icône est redressée.
// La grille de l'accueil est resserrée avec les réglages prévus par iOS 27 (les mêmes que dans « home_layout » de Cyanide-terminus).
// Le cercle d'état (batterie, Wi-Fi ou réseau mobile, points de réception) est dessiné ici ; l'idée vient de l'iPhone Duo et de DuoBar (34306), sans reprise de code.
// Par YV5B0. Licence GPLv3.
const W = Math.min(device.width, device.height), H = Math.max(device.width, device.height), MARGE = 10, BORD = 14;
let actif = true, avertis = {}, pose = null, echelles = null;
let redressees = [];                                       // les icônes tournées par nous, pour les remettre si elles quittent le dock
function noter(m) { if (!avertis[m]) { avertis[m] = true; log("DockDuo : " + m); } }
const connait = (o, s) => !!o && !!o.respondsToSelector_(s);
const lire = (o, s) => connait(o, s) ? o.call(s) : null;
const nombre = (cle, bas, haut, defaut) => { const n = Number(pref(cle)); return Math.min(haut, Math.max(bas, Number.isFinite(n) ? n : defaut)); };
const agauche = () => /^Left/.test(pref("cote"));
const proche = (a, b) => !!a && a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 0.01);
const DROIT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

// ======== le dock ========
// Le dock fait un quart de tour : sa gauche va en haut. Chaque icône fait le quart de tour inverse, et reste droite.
const tourne = s => [0, s, -s, 0, 0, 0];
const REDRESSE = [0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
// Le fond du dock dans la vue du dock : c'est lui qu'on aligne
function fondDe(dock) {
  const f = lire(dock, "backgroundView"), b = dock.bounds();
  const r = f ? f.frame() : null;
  return r && r[2] > 100 && r[3] > 30 && r[2] <= b[2] + 1 ? r : [0, 0, b[2], b[3]];
}
function mesurer() {
  const s = nombre("taille", 70, 100, 85) / 100, f = pose.fond, d = pose.cadre, haut = f[2] * s, large = f[3] * s;
  // à 50, l'ensemble cercle, dock et loupe est au milieu exact de l'écran ; 0 le colle sous l'heure, 100 en bas
  const avant = cercleVoulu() ? HEURE + CERCLE + ECART : 0, apres = loupeVoulue() ? CERCLE + ECART : 0, tout = avant + haut + apres;
  const mini = 62 + tout / 2, maxi = H - 44 - tout / 2, centre = maxi > mini ? Math.min(maxi, Math.max(mini, H / 2)) : H / 2, h = nombre("hauteur", 0, 100, 50) / 50;
  const milieu = maxi <= mini ? centre : h < 1 ? mini + (centre - mini) * h : centre + (maxi - centre) * (h - 1), y = milieu + (avant - apres) / 2;
  return { s, large, haut, milieu, x: agauche() ? MARGE + large / 2 : W - MARGE - large / 2, y, ecart: [f[0] + f[2] / 2 - d[2] / 2, f[1] + f[3] / 2 - d[3] / 2] };
}
function placer() {
  const m = mesurer(), t = tourne(m.s), e = m.ecart;
  pose.support.setTransform_(t);
  pose.support.setBounds_(pose.cadre);
  pose.support.setCenter_([m.x - t[0] * e[0] - t[2] * e[1], m.y - t[1] * e[0] - t[3] * e[1]]);
}
// Deux façons de redresser une icône. D'ordinaire c'est la vue elle-même qui est tournée : pour iOS elle est alors droite, et l'app qui se ferme revient bien dedans.
// Pendant la modification de l'accueil, le tremblement d'iOS se sert déjà de cette rotation : on tourne alors seulement le contenu.
const PLAT = [1, 0, 0, 1, 0, 0], QUART = [0, -1, 1, 0, 0, 0];
const enModif = v => !!lire(v, "isEditing") || (v.layer().animationKeys() || []).some(k => /jit|jiggl|wiggl|rotat/i.test(String(k)));
// Sans animation : sinon iOS ferait tourner l'icône sous les yeux
function orienter(v, droite, modif) {
  const c = v.layer(), b = v.bounds(), vue = !droite && !modif && !enModif(v) && Math.abs(b[2] - b[3]) < 1, T = cls("CATransaction");
  const t = vue ? QUART : PLAT, m = droite || vue ? DROIT : REDRESSE;
  // une icône rendue à iOS : on n'enlève que notre quart de tour, pas ses propres effets
  const bouge = droite ? proche(v.transform(), QUART) : !proche(v.transform(), t) && (vue || proche(v.transform(), QUART)), contenu = !proche(c.sublayerTransform(), m);
  if (!bouge && !contenu) return;
  T.begin(); T.setDisableActions_(true);
  try { if (bouge) v.setTransform_(t); if (contenu) c.setSublayerTransform_(m); } finally { T.commit(); }
}
// Une icône vient de changer de place : on la redresse tout de suite, avant qu'elle soit affichée
function changeDePlace(v) {
  if (!actif || !pose) return;
  const p = v.superview(), i = redressees.findIndex(x => x.isEqual_(v));
  if (p && p.isEqual_(pose.liste)) { orienter(v, false); if (i < 0) redressees.push(v); }
  else if (i >= 0 && p) { orienter(v, true); redressees.splice(i, 1); }
}
function redresser() {
  const garde = [];
  for (const v of redressees) { const p = v.superview(); if (!p || !p.isEqual_(pose.liste)) orienter(v, true); else garde.push(v); }
  redressees = garde;
  const C = cls("SBIconView");
  for (const v of pose.liste.subviews()) {
    if (!v.isKindOfClass_(C)) continue;
    orienter(v, false);
    if (!redressees.some(x => x.isEqual_(v))) redressees.push(v);
  }
}
function trouver() {
  for (const r of views("SBRootFolderView")) {
    if (!r.window()) continue;
    const dock = lire(r, "dockView"), liste = lire(r, "dockListView") || lire(dock, "dockListView");
    if (dock && liste) return { racine: r, dock, liste };
  }
  return null;
}
const adresse = v => (String(v).match(/0x[0-9a-f]+/i) || [])[0] || "";
const genre = v => (String(v).match(/^<([^:;> ]+)/) || [])[1] || "?";
function lignee(v) { const n = []; for (let i = 0; v && i < 8; v = v.superview(), i++) n.push(genre(v)); return n.join(" < "); }
function poser() {
  const t = trouver();
  if (!t) { noter("dock introuvable, nouvel essai dans une seconde"); return; }
  const { racine, dock, liste } = t, cadre = dock.frame(), b = racine.bounds(), parent = dock.superview();
  pose = { parent };
  const enFace = accueilEnFace();
  pose = null;
  if (!enFace) { noter("en attente d'une page d'accueil"); return; }
  if (dock.isHidden()) { noter("le dock d'origine est caché : désactivez iPad Dock, puis faites un respring"); return; }
  // le dock est dans la vue de l'accueil, ou dans une vue plein écran posée dedans (iPhone 14 Plus, iOS 27.0)
  const pb = parent ? parent.bounds() : null;
  if (!pb || Math.abs(pb[2] - b[2]) > 2 || Math.abs(pb[3] - b[3]) > 2 || Math.abs(pb[0]) > 2 || Math.abs(pb[1]) > 2) { noter("le dock est rangé ailleurs (" + String(parent).slice(0, 60) + "), rien n'a été changé"); return; }
  if (!dock.translatesAutoresizingMaskIntoConstraints()) { noter("le dock est attaché par des contraintes, rien n'a été changé"); return; }
  if (b[2] > b[3] || cadre[2] < W * 0.8 || cadre[1] + cadre[3] > H + 2) { noter("dock pas encore en place : " + cadre.map(Math.round)); return; }
  const support = cls("UIView").alloc().init(), rang = parent.subviews().findIndex(v => v.isEqual_(dock));
  const acces = parent.subviews().find(v => /ScrollAccessory/.test(genre(v))) || null;
  if (!acces) noter("bouton Recherche introuvable, laissé en place");
  pose = { racine, parent, acces, dock, liste, cadre, fond: null, support, rang };
  pose.fond = fondDe(dock);
  log("DockDuo : dock", cadre.map(Math.round).join(), "- fond", pose.fond.map(Math.round).join(), "- rang", rang, "sur", parent.subviews().length, "- icônes", liste.subviews().length, "- contenu :", dock.subviews().map(v => genre(v) + (v.isHidden() ? " caché" : "") + " " + v.alpha().toFixed(2)).join(", "));
  log("DockDuo : vues", lignee(dock), "- voisines :", parent.subviews().map(genre).join(", "), "- accueil :", racine.subviews().map(genre).join(", "));
  placer();
  parent.addSubview_(support);                             // au-dessus des pages, pour recevoir les touches
  support.addSubview_(dock);
  redresser();
  grille(true);
  essayerCercle();
  essayerLoupe();
}
function retirer() {
  const p = pose;
  try { ranger(); } catch (e) { noter("Recherche : " + e); }
  pose = null;
  for (const v of redressees) try { orienter(v, true); } catch (e) { noter("icône : " + e); }
  redressees = [];
  if (!p) return;
  const c = p.dock.viewWithTag_(TAG);
  if (c) c.removeFromSuperview();
  const g = p.dock.viewWithTag_(TAGL);
  if (g) g.removeFromSuperview();
  cercleFait = loupeFaite = "";
  p.parent.insertSubview_atIndex_(p.dock, Math.max(0, p.rang));
  p.dock.setFrame_(p.cadre);
  p.support.removeFromSuperview();
  p.racine.setNeedsLayout();
}

// ======== le cercle d'état ========
const CERCLE = 50, HEURE = 22, ECART = 14, TAG = 731500;
let cercleFait = "";
const cercleVoulu = () => !!pref("cercle");
const entree = (d, nom) => { const e = lire(d, nom); return e && (!connait(e, "isEnabled") || e.isEnabled()) ? e : null; };
// { avion, wifi : 0 à 3 ou -1, barres : 0 à 4 ou -1, texte : 5G, 4G… }
function reseau() {
  const r = { avion: false, wifi: -1, barres: -1, texte: "" };
  for (const nom of ["STUIStatusBar", "_UIStatusBar"]) for (const b of cls(nom) ? views(nom) : []) {
    const d = lire(b, "currentAggregatedData") || lire(b, "currentData");
    if (!d) continue;
    const a = entree(d, "airplaneModeEntry"), w = entree(d, "wifiEntry"), c = entree(d, "cellularEntry");
    if (a) r.avion = true;
    if (w && connait(w, "displayValue")) r.wifi = Math.max(r.wifi, Number(w.displayValue()));
    if (c && connait(c, "displayValue")) r.barres = Math.max(r.barres, Number(c.displayValue()));
    if (w || c || a) break;
  }
  if (r.wifi <= 0 && !r.avion && cls("STUIStatusBarStringView")) for (const v of views("STUIStatusBarStringView")) {
    const t = String(lire(v, "text") || "").trim();
    if (/^(5G\+?|5G ?UW|5GE|LTE\+?|4G\+?|3G|H\+?|EDGE|E|GPRS)$/.test(t)) { r.texte = t; break; }
  }
  return r;
}
// L'heure, au format de l'iPhone : 11:32 ou 1:48
let douze = null;
function heure() {
  if (douze === null) try { douze = /a/.test(String(cls("NSDateFormatter").call("dateFormatFromTemplate:options:locale:", "j", 0, cls("NSLocale").currentLocale()))); } catch (e) { douze = false; noter("format de l'heure : " + e); }
  const d = new Date(), h = d.getHours();
  return (douze ? h % 12 || 12 : String(h).padStart(2, "0")) + ":" + String(d.getMinutes()).padStart(2, "0");
}
// Une couleur ou un tracé donné par son adresse (CGColor, CGPath) ne vit pas plus longtemps que son objet : sans cette liste, JavaScript peut le libérer
// juste avant qu'iOS s'en serve, et SpringBoard plante.
const TENUS = [];
const tenir = x => { TENUS.push(x); if (TENUS.length > 400) TENUS.splice(0, 200); return x; };
const teinte = (h, a) => cls("UIColor").call("colorWithRed:green:blue:alpha:", (h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255, a);
function arc(vue, de, a, epais, couleur) {
  const c = CERCLE / 2, x = d => (d - 90) * Math.PI / 180, l = cls("CAShapeLayer").layer();
  l.setFrame_([0, 0, CERCLE, CERCLE]); l.setContentsScale_(3);
  l.setPath_(tenir(cls("UIBezierPath").bezierPathWithArcCenter_radius_startAngle_endAngle_clockwise_([c, c], c - 3, x(de), x(a), true)).CGPath());
  l.setFillColor_(null); l.setStrokeColor_(tenir(couleur).CGColor()); l.setLineWidth_(epais); l.setLineCap_("round");
  vue.layer().addSublayer_(l);
}
// Un cercle ou une capsule d'un autre tweak (DuoBar de 34306, DuoBar Ring et Capsule de Lober26…) : une vue simple, marquée, ajoutée à droite de la barre d'état
const MARQUES = [0x44554F, 26083200, 73812041];             // DuoBar ; DuoBar Ring et Capsule ; Volt Capsule
const barreDe = f => { const b = f.superview(); return b && /^STUIStatusBar$/.test(genre(b)) ? b : f; };
function ailleurs() {
  const visible = v => { const b = v.bounds(); return !v.isHidden() && v.alpha() > 0.05 && b[2] >= 18 && b[2] <= 110 && b[3] >= 14 && b[3] <= 60; };
  for (const f of barresAccueil()) {
    const barre = barreDe(f);
    for (const t of MARQUES) { const v = barre.viewWithTag_(t); if (v && visible(v)) return v; }
    for (const h of barre.isEqual_(f) ? [f] : [f, barre]) for (const v of h.subviews())
      if (genre(v) === "UIView" && v.tag() && visible(v) && v.center()[0] > W * 0.5 && (v.subviews().length || (v.layer().sublayers() || []).length)) return v;
  }
  return null;
}
// Sa copie, à la place de notre cercle. Un simple reflet (_UIPortalView) reste vide : la barre d'état est masquée, et dans une autre fenêtre.
// On relit donc ses vues et ses calques, et on les redessine dans le dock ; la copie est refaite dès que l'original change.
const estUn = (o, nom) => { const C = cls(nom); return !!C && o.isKindOfClass_(C); };
const reprendre = (de, vers, noms) => { for (const n of noms) if (connait(de, n)) { const x = de.call(n); if (x !== null && x !== undefined) vers.call("set" + n[0].toUpperCase() + n.slice(1) + ":", x); } };
const ALLURE = ["backgroundColor", "cornerRadius", "masksToBounds", "borderWidth", "borderColor", "opacity"];
const TRAIT = ["path", "strokeColor", "lineWidth", "lineCap", "lineJoin", "strokeStart", "strokeEnd", "lineDashPattern", "fillRule"];
function animations(de, vers) { for (const k of de.animationKeys() || []) { const a = de.animationForKey_(k); if (a && Number(lire(a, "repeatCount")) > 50) vers.addAnimation_forKey_(a, k); } }
function copierCalque(c, suite) {
  const genreC = ["CAShapeLayer", "CAGradientLayer"].find(n => estUn(c, n)) || "CALayer", n = cls(genreC).layer();
  reprendre(c, n, ["anchorPoint", "bounds", "position", "affineTransform", "contentsScale"]);
  reprendre(c, n, ALLURE);
  if (genreC === "CAShapeLayer") { n.setFillColor_(c.fillColor()); reprendre(c, n, TRAIT); }
  else if (genreC === "CAGradientLayer") reprendre(c, n, ["colors", "locations", "startPoint", "endPoint"]);
  else reprendre(c, n, ["contents", "contentsGravity", "contentsRect"]);
  suite.n++;
  if (c.mask()) n.setMask_(copierCalque(c.mask(), suite));
  for (const x of c.sublayers() || []) if (!x.isHidden() && suite.n < 150) n.addSublayer_(copierCalque(x, suite));
  animations(c, n);
  return n;
}
function copierVue(v, suite) {
  const genreV = ["UILabel", "UIImageView"].find(n => estUn(v, n)) || "UIView", n = cls(genreV).alloc().init(), c = v.layer(), d = n.layer();
  n.setUserInteractionEnabled_(false);
  reprendre(v, n, ["bounds", "center", "transform", "alpha", "contentMode", "tintColor"]);
  reprendre(c, d, ALLURE.slice(0, 5));
  suite.n++;
  if (genreV === "UILabel") reprendre(v, n, ["font", "text", "textColor", "textAlignment", "numberOfLines", "adjustsFontSizeToFitWidth", "minimumScaleFactor"]);
  else {
    if (genreV === "UIImageView") { if (v.image()) n.setImage_(v.image()); else reprendre(c, d, ["contents"]); }
    const filles = v.subviews();
    for (const x of c.sublayers() || []) {
      if (x.isHidden() || suite.n >= 150) continue;
      const f = filles.find(y => y.layer().isEqual_(x));
      if (f) n.addSubview_(copierVue(f, suite)); else if (genreV === "UIView") d.addSublayer_(copierCalque(x, suite));
    }
  }
  if (c.mask()) d.setMask_(copierCalque(c.mask(), suite));
  animations(c, d);
  return n;
}
// Ce qui se voit d'une vue, en une phrase : si elle change, la copie est à refaire
function empreinte(v) {
  const l = [adresse(v)];
  const calque = c => { if (l.length > 400) return; l.push(adresse(c), c.isHidden() ? 0 : 1, c.opacity(), c.bounds().map(Math.round), c.position().map(Math.round), estUn(c, "CAShapeLayer") ? [adresse(c.path()), c.strokeEnd(), adresse(c.strokeColor()), adresse(c.fillColor())] : ""); for (const x of c.sublayers() || []) calque(x); };
  const vue = x => { if (l.length > 600) return; if (estUn(x, "UILabel")) l.push(String(x.text()), String(x.textColor())); else if (estUn(x, "UIImageView")) l.push(adresse(x.image()), String(x.tintColor())); for (const y of x.subviews()) vue(y); };
  calque(v.layer()); vue(v);
  return l.join();
}
function copier(vue, source) {
  const b = source.bounds(), k = Math.min(CERCLE / b[3], (b[2] > b[3] * 1.5 ? 76 : CERCLE) / b[2]), suite = { n: 0 }, p = copierVue(source, suite);
  if (suite.n < 2) throw "rien à copier";
  p.setTransform_([1, 0, 0, 1, 0, 0]); p.setAlpha_(1);
  p.setBounds_([b[0], b[1], b[2], b[3]]); p.setCenter_([CERCLE / 2, CERCLE / 2]); p.setTransform_([k, 0, 0, k, 0, 0]);
  vue.addSubview_(p);
  noter("cercle d'un autre tweak : marque " + source.tag() + ", " + b[2] + " x " + b[3] + ", " + suite.n + " éléments copiés");
}
function dessiner(vue, r, charge, branche, texte, autre) {
  const t = cls("UILabel").alloc().init();
  t.setFrame_([-15, -HEURE, CERCLE + 30, 18]); t.setText_(texte); t.setTextAlignment_(1); t.setTextColor_(teinte(0xffffff, 1));
  t.setFont_(cls("UIFont").call("monospacedDigitSystemFontOfSize:weight:", 15, 0.3));
  vue.addSubview_(t);
  if (autre) { copier(vue, autre); return; }
  const DEBUT = -138, TOUR = 276, niveau = Math.max(0, Math.min(1, charge));
  arc(vue, DEBUT, DEBUT + TOUR, 4, teinte(0xffffff, 0.3));
  if (niveau > 0.01) arc(vue, DEBUT, DEBUT + TOUR * niveau, 4, teinte(branche ? 0x30d158 : niveau <= 0.2 ? 0xff453a : 0xffffff, 1));
  // les quatre points de réception, dans l'ouverture du bas
  for (let i = 0; i < 4; i++) {
    const a = (207 - i * 18) * Math.PI / 180, x = CERCLE / 2 + Math.sin(a) * (CERCLE / 2 - 3), y = CERCLE / 2 - Math.cos(a) * (CERCLE / 2 - 3), p = cls("UIView").alloc().init();
    p.setFrame_([x - 2, y - 2, 4, 4]); p.layer().setCornerRadius_(2); p.setBackgroundColor_(teinte(0xffffff, !r.avion && i < r.barres ? 1 : 0.3));
    vue.addSubview_(p);
  }
  if (r.texte) {
    const e = cls("UILabel").alloc().init();
    e.setFrame_([6, CERCLE / 2 - 9, CERCLE - 12, 18]); e.setText_(r.texte); e.setTextAlignment_(1); e.setTextColor_(teinte(0xffffff, 1));
    e.setFont_(cls("UIFont").call("systemFontOfSize:weight:", r.texte.length > 3 ? 10 : 13, 0.4));
    vue.addSubview_(e);
    return;
  }
  const nom = r.wifi > 0 ? "wifi" : r.avion ? "airplane" : r.barres >= 0 ? "antenna.radiowaves.left.and.right" : "wifi.slash", U = cls("UIImage");
  let image = null;
  if (nom === "wifi") try { image = U.call("systemImageNamed:variableValue:withConfiguration:", nom, Math.min(1, r.wifi / 3), null); } catch (e) { noter("wifi : " + e); }
  image = image || U.systemImageNamed_(nom);
  const v = cls("UIImageView").alloc().init();
  v.setContentMode_(1); v.setImage_(image); v.setTintColor_(teinte(0xffffff, 1)); v.setFrame_([CERCLE / 2 - 10, CERCLE / 2 - 10, 20, 20]);
  vue.addSubview_(v);
}
// Le cercle est rangé dans le dock, pour partir et revenir avec lui ; il est donc redressé et remis à sa taille
function cercle() {
  const ancien = pose.dock.viewWithTag_(TAG);
  if (!cercleVoulu()) { if (ancien) ancien.removeFromSuperview(); cercleFait = ""; return; }
  const a = cls("UIDevice").currentDevice();
  a.setBatteryMonitoringEnabled_(true);
  const r = reseau(), charge = Number(a.batteryLevel()), branche = Number(a.batteryState()) >= 2, m = mesurer(), f = pose.fond, texte = heure();
  let autre = null, aspect = "";
  try { autre = ailleurs(); if (autre) aspect = empreinte(autre); } catch (e) { autre = null; noter("autre cercle : " + e); }
  const cle = JSON.stringify(autre ? [texte, aspect, m.s, pose.fond] : [texte, r, Math.round(charge * 100), branche, m.s, pose.fond]);
  if (ancien && cle === cercleFait) return;
  cercleFait = cle;
  if (ancien) ancien.removeFromSuperview();
  const v = cls("UIView").alloc().init(), k = 1 / m.s;
  v.setTag_(TAG); v.setUserInteractionEnabled_(false);
  v.setBounds_([0, 0, CERCLE, CERCLE]);
  v.setCenter_([f[0] + f[2] / 2 + (-m.haut / 2 - ECART - CERCLE / 2) * k, f[1] + f[3] / 2]);
  v.setTransform_([0, -k, k, 0, 0, 0]);
  const o = v.layer(); o.setShadowColor_(tenir(teinte(0, 1)).CGColor()); o.setShadowOpacity_(0.25); o.setShadowRadius_(3); o.setShadowOffset_([0, 0]);
  try { dessiner(v, r, charge, branche, texte, autre); }
  catch (e) { if (!autre) throw e; noter("copie : " + e); for (const x of v.subviews()) x.removeFromSuperview(); dessiner(v, r, charge, branche, texte, null); }
  pose.dock.addSubview_(v);
  noter("cercle : " + JSON.stringify(r) + " " + charge);
}
const essayerCercle = () => { try { cercle(); } catch (e) { noter("cercle : " + e); } };

// ======== la loupe ========
// Le rond en verre n'est qu'un dessin, rangé dans le dock. Le vrai bouton « Recherche » d'iOS est posé dessus, presque invisible : c'est lui qui reçoit le toucher.
const TAGL = 731501, PRESQUE = 0.02, DUREE = 1300;
let porte = null, pause = 0, loupeFaite = "", pages = 1, defile = 0, glisse = null;
const loupeVoulue = () => !!pref("loupe") && (!pose || !!pose.acces);
// La pastille elle-même (SBHSearchPillView), et sa place dans la vue de l'accueil : [x, y, largeur, hauteur]
const vuePastille = a => a.subviews().find(v => /SearchPill/.test(genre(v))) || null;
function pastille() {
  const a = pose.acces, f = a.frame(), v = vuePastille(a);
  if (!v) return f;
  const r = v.convertRect_toView_(v.bounds(), a), b = a.bounds();
  return r[2] > 30 && r[3] > 15 ? [f[0] + r[0] - b[0], f[1] + r[1] - b[1], r[2], r[3]] : f;
}
// Un masque vide : la vue ne se voit plus, verre compris, mais elle reçoit toujours le toucher. Il la suit même quand iOS la reprend pour ouvrir ou fermer la recherche
function invisible(v, oui) {
  const c = v.layer(), deja = !!c.mask();
  if (deja === oui) return;
  if (!oui) { c.setMask_(null); return; }
  const m = cls("CALayer").layer();
  m.setFrame_([0, 0, 0, 0]);
  c.setMask_(m);
}
// Le verre d'iOS ignore la transparence et les masques : il faut l'éteindre lui-même, et empêcher iOS de le rallumer
let verreBloque = null;
const avecVerre = a => { const l = [a]; for (const v of a.subviews()) l.push(v, ...v.subviews()); return l.slice(0, 24); };
function eteindreVerre(a) {
  const C = "SBFolderScrollAccessoryView", S = "setShowsGlassBackground:";
  if (!verreBloque && connait(a, S)) { a.setShowsGlassBackground_(false); verreBloque = always(C, S, 0); noter("verre de Recherche éteint"); }
  const E = cls("UIVisualEffectView");
  for (const v of avecVerre(a)) {
    if (lire(v, "sbh_hasGlass") && connait(v, "sbh_removeGlass")) { v.sbh_removeGlass(); noter("verre retiré de " + genre(v)); }
    if (E && v.isKindOfClass_(E) && v.effect()) { v.setEffect_(null); noter("effet retiré de " + genre(v)); }
  }
}
function rallumerVerre(a) {
  if (typeof verreBloque === "function") { verreBloque(false); a.setShowsGlassBackground_(true); }
  verreBloque = null;
  const r = pose ? pose.racine : null;
  if (connait(r, "updatePageControlConfiguration")) r.updatePageControlConfiguration();
}
// Pour comprendre à distance comment iOS reçoit le toucher
function decrire(a) {
  const U = cls("UIControl");
  return avecVerre(a).map(v => genre(v) + (U && v.isKindOfClass_(U) ? " [bouton]" : "") + ((v.gestureRecognizers() || []).length ? " [" + v.gestureRecognizers().map(genre).join("+") + "]" : "")).join(", ");
}
function dessinerLoupe() {
  const ancien = pose.dock.viewWithTag_(TAGL);
  if (!loupeVoulue()) { if (ancien) ancien.removeFromSuperview(); loupeFaite = ""; return; }
  const m = mesurer(), f = pose.fond, cle = [m.s, m.haut, f].join();
  if (ancien && cle === loupeFaite) return;
  loupeFaite = cle;
  if (ancien) ancien.removeFromSuperview();
  const v = cls("UIView").alloc().init(), k = 1 / m.s;
  v.setTag_(TAGL); v.setUserInteractionEnabled_(false);
  v.setBounds_([0, 0, CERCLE, CERCLE]);
  v.setCenter_([f[0] + f[2] / 2 + (m.haut / 2 + ECART + CERCLE / 2) * k, f[1] + f[3] / 2]);
  v.setTransform_([0, -k, k, 0, 0, 0]);
  try {
    const g = cls("UIVisualEffectView").alloc().initWithEffect_(cls("UIGlassEffect").effectWithStyle_(0));
    g.setFrame_([0, 0, CERCLE, CERCLE]); g.setCornerConfiguration_(cls("UICornerConfiguration").capsuleConfiguration()); g.setUserInteractionEnabled_(false);
    v.addSubview_(g);
  } catch (e) { noter("verre : " + e); v.setBackgroundColor_(teinte(0x808080, 0.35)); v.layer().setCornerRadius_(CERCLE / 2); }
  const i = cls("UIImageView").alloc().init();
  i.setContentMode_(1); i.setImage_(cls("UIImage").systemImageNamed_("magnifyingglass")); i.setTintColor_(teinte(0xffffff, 1)); i.setFrame_([CERCLE / 2 - 11, CERCLE / 2 - 11, 22, 22]);
  v.addSubview_(i);
  pose.dock.addSubview_(v);
}
function ranger() {
  if (!porte) return;
  const p = porte;
  porte = null;
  invisible(p.acces, false);
  rallumerVerre(p.acces);
  const v = vuePastille(p.acces);
  if (v) invisible(v, false);
  p.parent.insertSubview_atIndex_(p.acces, Math.max(0, p.rang));
  p.vue.removeFromSuperview();
}
function loupe() {
  if (!pose) return;
  dessinerLoupe();
  if (!loupeVoulue()) { ranger(); return; }
  if (!porte) {
    const vue = cls("UIView").alloc().init(), rang = pose.parent.subviews().findIndex(v => v.isEqual_(pose.acces));
    if (rang < 0) { noter("bouton Recherche rangé ailleurs, laissé en place"); pose.acces = null; dessinerLoupe(); placer(); return; }
    porte = { vue, rang, acces: pose.acces, parent: pose.parent, cle: "" };
    log("DockDuo : bouton Recherche", pose.acces.frame().map(Math.round).join(), "- pastille", pastille().map(Math.round).join(), "- contenu :", decrire(pose.acces));
    pose.parent.addSubview_(vue);
    vue.addSubview_(pose.acces);
  }
  // pendant la recherche, iOS se sert du bouton pour son animation : on ne le reprend qu'une fois rendu à l'accueil
  const q = porte.acces.superview();
  if (Date.now() < pause) return;
  if (!q || !q.isEqual_(porte.vue)) {
    noter("bouton Recherche utilisé par iOS, rangé dans " + lignee(q));
    if (q && !q.isEqual_(pose.parent)) return;
    porte.vue.addSubview_(porte.acces);
  }
  // pendant le défilement entre plusieurs pages, iOS y montre les points : on le laisse à sa place
  const points = pages > 1 && Date.now() - defile < DUREE, r = points ? porte.acces.frame() : pastille();
  if (!(r[2] > 10 && r[3] > 10)) return;
  const mot = vuePastille(porte.acces);
  if (mot) invisible(mot, true);                            // le mot « Recherche » ne doit pas revenir avec les points
  invisible(porte.acces, !points);
  eteindreVerre(porte.acces);
  const m = mesurer(), cle = [points, r.map(x => x.toFixed(1)), m.x, m.y, m.haut].join();
  if (cle === porte.cle) return;
  porte.cle = cle;
  porte.vue.setTransform_(points ? [1, 0, 0, 1, 0, 0] : [CERCLE / r[2], 0, 0, CERCLE / r[3], 0, 0]);
  porte.vue.setBounds_(r);
  // comme sur l'iPhone Duo : les points tout en bas, centrés sous les icônes et non sur l'écran
  const cote = MARGE + m.large + BORD;
  porte.vue.setCenter_(points ? [(agauche() ? W - BORD + cote : W - cote + BORD) / 2, H - 40] : [m.x, m.y + m.haut / 2 + ECART + CERCLE / 2]);
  porte.vue.setAlpha_(points ? 1 : PRESQUE);
}
// Juste avant l'ouverture de la recherche : le bouton retourne au milieu de l'écran, pour que la barre en parte comme d'habitude
function avantRecherche(c) {
  if (!actif || !pose || !porte || pause > Date.now() || !loupeVoulue() || !c.isDescendantOfView_(porte.acces)) return;
  const q = porte.acces.superview();
  if (!q || !q.isEqual_(porte.vue)) return;
  const r = porte.acces.frame();
  noter("recherche ouverte par " + genre(c));
  pause = Date.now() + 1200;
  porte.cle = "";
  porte.vue.setTransform_(PLAT); porte.vue.setBounds_(r); porte.vue.setCenter_([r[0] + r[2] / 2, r[1] + r[3] / 2]);
}
const essayerLoupe = () => { try { loupe(); } catch (e) { noter("loupe : " + e); } };
function guetterDefilement() {
  if (!porte || pages < 2) return;
  const d = pose.parent.subviews().find(v => connait(v, "contentOffset"));
  if (!d) return;
  const x = d.contentOffset()[0];
  if (glisse !== null && Math.abs(x - glisse) > 1) { const debut = Date.now() - defile > DUREE; defile = Date.now(); if (debut) essayerLoupe(); }
  glisse = x;
}

// ======== les icônes d'état du haut ========
// Sur l'accueil, la barre d'état est masquée : le cercle donne déjà l'heure, le réseau et la batterie. Les apps et l'écran verrouillé gardent la leur.
let masquees = [];
function surAccueil() {
  const a = cls("UIApplication").sharedApplication(), q = ["sb_frontmostApplication", "_accessibilityFrontMostApplication"].find(x => connait(a, x));
  const app = q ? a.call(q) : null, L = cls("SBLockScreenManager"), m = L ? lire(L, "sharedInstanceIfExists") || lire(L, "sharedInstance") : null;
  return (!app || String(app.bundleIdentifier()) === "com.apple.springboard") && !(m && lire(m, "isUILocked"));
}
const AILLEURS = /Application|Scene(View|Host)|Switcher|Deck|CoverSheet|^CS|^CCUI|ControlCenter|Notification/;
function barresAccueil() {
  return views("STUIStatusBarForegroundView").filter(f => {
    const b = f.bounds();
    if (!f.window() || b[2] < W * 0.9 || b[2] > W + 2) return false;
    for (let v = f, i = 0; v && i < 14; v = v.superview(), i++) if (AILLEURS.test(genre(v))) return false;
    noter("barre d'état de l'accueil : " + lignee(f));
    return true;
  });
}
function rendreBarres() { for (const f of masquees.splice(0)) try { f.layer().setMask_(null); } catch (e) { noter("barre d'état : " + e); } }
function barres() {
  if (!pose || !actif || !cercleVoulu() || !pref("icones") || !surAccueil()) { rendreBarres(); return; }
  if (masquees.length && masquees.every(f => f.window() && f.layer().mask())) return;
  rendreBarres();
  for (const f of barresAccueil()) {
    const m = cls("CALayer").layer();                       // un masque vide : rien ne se voit
    m.setFrame_([0, 0, 0, 0]);
    const barre = barreDe(f);
    barre.layer().setMask_(m);
    masquees.push(barre);
  }
  if (!masquees.length) noter("barre d'état de l'accueil introuvable : " + views("STUIStatusBarForegroundView").map(lignee).join(" | "));
}
const essayerBarres = () => { try { barres(); } catch (e) { noter("barre d'état : " + e); } };

// ======== la grille de l'accueil ========
const marges = {};                                         // les marges d'iOS, par configuration
// Un grand widget prend toute la largeur : sa page doit être réduite pour laisser la place au dock. Les autres gardent de grandes icônes
function aDesWidgets(l) {
  const C = cls("SBWidgetIcon"), i = lire(l, "icons") || lire(lire(l, "model"), "icons") || l.subviews().map(v => lire(v, "icon")).filter(x => x);
  return !!C && i.some(x => x.isKindOfClass_(C));
}
function grille(vraiment) {
  const m = vraiment ? mesurer() : null;
  let faites = 0, vues = 0;
  for (const l of views("SBIconListView")) try {
    if (!/^SBIconLocationRoot/.test(String(l.iconLocation() || ""))) continue;
    if (!["setAdditionalLayoutInsets:", "additionalLayoutInsets", "setIconContentScale:", "iconContentScale", "layoutIconsNow"].every(s => connait(l, s))) { noter("la grille ne peut pas être resserrée sur cette version d'iOS"); return; }
    vues++;
    let plus = [0, 0, 0, 0], taille = 1;
    if (vraiment) {
      const c = lire(lire(l, "layout"), "layoutConfiguration"), i = c && connait(c, "portraitLayoutInsets") ? c.portraitLayoutInsets() : null;
      if (!i) { noter("marges de la grille introuvables"); return; }
      const g = i[1], d = i[3], place = MARGE + m.large + BORD;                                  // la place du dock
      taille = Math.max(0.6, Math.min(1, (W - place - BORD) / (W - g - d)));
      const choisie = nombre("icone", 75, 100, 100) / 100;
      taille = aDesWidgets(l) ? Math.min(taille, choisie) : choisie;
      // « Center » : au milieu de l'ensemble cercle, dock et loupe ; 14 points de plus en bas pour le nom des apps
      // l'ancien dock, et Recherche si elle est sous le dock, laissent de la place en bas : les icônes peuvent y descendre
      const jeu = Math.max(0, loupeVoulue() ? i[2] - 70 : Math.min(50, i[2] - 70)), ou = String(pref("grille"));
      const bas = Math.round(/^Bottom/.test(ou) ? jeu : /^Center/.test(ou) ? Math.max(0, Math.min(jeu, m.milieu - (i[0] + H - i[2] + 14) / 2)) : 0);
      plus = agauche() ? [bas, place - g, -bas, BORD - d] : [bas, BORD - g, -bas, place - d];
      noter("grille : marges d'iOS " + i.map(x => x.toFixed(1)) + " - ajout " + plus.map(x => x.toFixed(1)) + " - taille " + taille.toFixed(3));
    }
    if (proche(l.additionalLayoutInsets(), plus) && Math.abs(l.iconContentScale() - taille) < 0.001) continue;
    l.setAdditionalLayoutInsets_(plus);
    l.setIconContentScale_(taille);
    l.layoutIconsNow();
    faites++;
  } catch (e) { noter("grille : " + e); }
  if (vues) pages = vues;
  if (faites) noter("pages resserrées : " + faites);
}

// ======== suivi ========
// iOS pousse le dock sur le côté avec la page Bibliothèque : une fois tourné, il partirait vers le haut ou le bas.
// Sa place de repos est donc celle qu'il a quand une page d'accueil est bien en face ; ailleurs, il s'efface.
function accueilEnFace() {
  for (const l of views("SBIconListView")) {
    if (!/^SBIconLocationRoot/.test(String(l.iconLocation() || "")) || !l.window()) continue;
    const r = l.convertRect_toView_(l.bounds(), pose.parent);
    if (Math.abs(r[0] + r[2] / 2 - W / 2) < 3) return true;
  }
  return false;
}
function suivreAccueil() {
  const f = pose.dock.frame();
  if (f.every((x, i) => Math.abs(x - pose.cadre[i]) < 1) || f[1] + f[3] > H + 2 || !accueilEnFace()) return;
  log("DockDuo : place du dock", pose.cadre.map(Math.round).join(), "->", f.map(Math.round).join());
  pose.cadre = f; pose.fond = fondDe(pose.dock);
  placer(); essayerCercle(); essayerLoupe();
}
function effacer() {
  if (!actif || !pose) return;
  try {
    guetterDefilement();
    const d = Math.abs(pose.dock.frame()[0] - pose.cadre[0]), a = d < 1 ? 1 : Math.max(0, 1 - d / 140);
    if (Math.abs(pose.support.alpha() - a) > 0.02) pose.support.setAlpha_(a);
    if (porte && porte.vue.isHidden() !== a < 0.5) porte.vue.setHidden_(a < 0.5);
  } catch (e) { noter("effacement : " + e); }
}
function suivre() {
  if (!actif) return;
  try {
    if (pose && !pose.dock.window()) { noter("l'accueil a été refait"); const p = pose; if (porte) { porte.vue.removeFromSuperview(); porte = null; } pose = null; redressees = []; p.support.removeFromSuperview(); }
    if (!pose) poser();
    if (!pose) return;
    const s = pose.dock.superview();
    if (!s || !s.isEqual_(pose.support)) { noter("iOS a repris le dock"); pose.support.addSubview_(pose.dock); }
    suivreAccueil();
    if (porte) eteindreVerre(porte.acces);
    if (porte) { const q = porte.acces.superview(); if (!porte.cle || !q || !q.isEqual_(porte.vue)) essayerLoupe(); }
    redresser();
  } catch (e) { noter("suivi : " + e); }
}
function demarrer() {
  // iOS n'agrandit ou ne réduit les icônes d'une page que si cette question répond oui ; à la taille 1 cela ne change rien
  if (cls("SBIconListViewLayoutMetrics")) echelles = always("SBIconListViewLayoutMetrics", "adjustedIconContentScaleToFit", 1);
  suivre();
  every(0.5, suivre);
  every(0.15, effacer);
  every(0.3, essayerBarres);
  const h = ["didMoveToSuperview", "didMoveToWindow"].map(m => !!hook("SBIconView", m, (v, orig) => { orig(); try { changeDePlace(v); } catch (e) { noter("déplacement : " + e); } }));
  // le doigt se lève sur la loupe ; iOS replace les icônes du dock ; l'accueil passe en modification
  h.push(!!hook("UIControl", "sendAction:to:forEvent:", (c, orig, a, b, e) => { if (porte) try { avantRecherche(c); } catch (x) { noter("recherche : " + x); } return orig(a, b, e); }));
  h.push(!!hook("SBIconListView", "layoutIconsNow", (l, orig) => { orig(); if (actif && pose && l.isEqual_(pose.liste)) try { redresser(); } catch (e) { noter("dock replacé : " + e); } }));
  h.push(!!hook("SBIconView", "setEditing:animated:", (v, orig, oui, anime) => { if (actif && pose && oui) try { const p = v.superview(); if (p && p.isEqual_(pose.liste)) orienter(v, false, true); } catch (e) { noter("modification : " + e); } return orig(oui, anime); }));
  log("DockDuo : crochets", h.join(" "));
  every(2, () => { if (actif && pose) { grille(true); essayerCercle(); essayerLoupe(); } });
}
onPrefs(() => { if (actif && pose) try { placer(); redresser(); grille(true); essayerCercle(); essayerLoupe(); essayerBarres(); } catch (e) { noter("réglages : " + e); } });
onSwitch(etat => {
  actif = etat; avertis = {};
  try { if (etat) { suivre(); if (pose) { grille(true); essayerCercle(); } } else { retirer(); rendreBarres(); grille(false); log("DockDuo : dock d'origine remis"); } } catch (e) { noter("interrupteur : " + e); }
});
after(4, demarrer);                                       // laisse l'injection se terminer
