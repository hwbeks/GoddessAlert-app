// Zakelijke stijl (december 2026): navy, lichtgrijs en wit. Zie ../CLAUDE.md en het ontwerp-canvas.
// Frisser sinds 2026-12-12 (feedback testgebruiker: navy leek op de telefoon bijna zwart): knoppen, actieve
// tab en links in helder blauw; navy blijft voor tekst. Plus één signaalkleur (oranje) voor "hier ligt
// iets voor jou". Rood alleen nog voor fouten en verwijderen. Contrast op wit: blauw 5,9:1, signalText 5,2:1.
// De sleutelnamen zijn gelijk gebleven aan het oude donkere thema, zodat bestaande componenten blijven werken.
export const T = {
  bg: "#EEF1F5",          // lichtgrijze achtergrond
  card: "#FFFFFF",        // kaarten
  border: "#D9DEE7",      // lijnen
  accent: "#1F5BD8",      // helder blauw: primaire knoppen, koppen, actieve tab
  accentSoft: "#E8EFFC",  // zachte vlakken, geselecteerde staat
  onAccent: "#FFFFFF",    // tekst op blauw
  blue: "#1F5BD8",        // voortgang, links, iconen
  navySoft: "#DCE6FA",    // zachte tekst op blauwe kaarten
  signal: "#E8590C",      // signaal: stippen, balken, randen (niet voor kleine tekst)
  signalText: "#C2410C",  // signaal als tekstkleur
  signalSoft: "#FDEEE4",  // signaal als zacht vlak
  red: "#B42318",         // alleen fouten en verwijderen
  green: "#1E7B4F",
  text: "#0F1E3A",
  muted: "#5B6577",
  faint: "#8A93A3",       // inactieve tab, chevrons
  premium: "#1F5BD8",
  font: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif",
  serif: "'Source Serif 4', Georgia, serif", // alleen voor de Romeinse cijfers van The Code
};

export const css = {
  app: { background: T.bg, minHeight: "100vh", fontFamily: T.font, color: T.text, display: "flex", flexDirection: "column", alignItems: "center" },
  page: { width: "100%", maxWidth: 420, minHeight: "100vh", display: "flex", flexDirection: "column", padding: "0 20px", boxSizing: "border-box" },
  input: { width: "100%", background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: "14px 16px", color: T.text, fontSize: 15, fontFamily: T.font, boxSizing: "border-box", outline: "none", marginBottom: 12, colorScheme: "light", accentColor: T.accent },
  btn: { width: "100%", background: T.accent, color: T.onAccent, border: "none", borderRadius: 12, padding: "15px", fontWeight: 600, fontSize: 15, cursor: "pointer", fontFamily: T.font },
  btnGhost: { width: "100%", background: T.card, color: T.text, border: `1px solid ${T.border}`, borderRadius: 12, padding: "14px", fontSize: 14, fontWeight: 500, cursor: "pointer", fontFamily: T.font },
  btnDanger: { width: "100%", background: "transparent", color: T.red, border: `1px solid ${T.red}`, borderRadius: 12, padding: "14px", fontSize: 14, cursor: "pointer", fontFamily: T.font, fontWeight: 600 },
  label: { fontSize: 12, color: T.muted, fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 8, display: "block" },
  card: { background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: "16px 18px", marginBottom: 10 },
  cardAccent: { background: T.card, border: `2px solid ${T.accent}`, borderRadius: 16, padding: "15px 17px", marginBottom: 10 },
  cardSignal: { background: T.card, border: `2px solid ${T.signal}`, borderRadius: 16, padding: "15px 17px", marginBottom: 10 },
  cardNavy: { background: T.accent, color: T.onAccent, borderRadius: 16, padding: "18px 20px", marginBottom: 10 },
  sectionTitle: { fontSize: 12, color: T.muted, fontWeight: 600, letterSpacing: 0.7, textTransform: "uppercase", marginBottom: 10, padding: "0 4px" },
  nav: { position: "fixed", bottom: 0, left: 0, right: 0, background: T.card, borderTop: `1px solid ${T.border}`, display: "flex", justifyContent: "space-around", padding: "10px 0 calc(14px + env(safe-area-inset-bottom, 0px))", zIndex: 100 },
  modal: { position: "fixed", inset: 0, background: "rgba(15, 30, 58, 0.45)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 200 },
  modalBox: { background: T.card, borderRadius: "24px 24px 0 0", padding: "28px 24px 48px", width: "100%", maxWidth: 420, boxSizing: "border-box" },
};
