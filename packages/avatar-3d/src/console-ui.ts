/**
 * Mixel v3.0 Console-Grade Game UI Kit (`@mixel/avatar-3d`):
 * - Zero-asset WebAudio Console Foley Synthesizer (hover / select / confirm / back / tab / unlock)
 * - Instant Frame-0 Stylized Toy & Blind-Box Character Portrait SVG Renderer (zero SaaS color bars!)
 * - Works 100% offline inside strict `sandbox="allow-scripts allow-pointer-lock"` iframes and Next.js pages.
 */

export class MixelUiAudio {
  private ctx: AudioContext | null = null;
  private lastHoverAt = 0;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  /** Subtle mechanical console tick on focus/hover (throttled so fast sweeping stays silky). */
  public playHover(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastHoverAt < 48) return;
    this.lastHoverAt = nowMs;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== "running") return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1180, t);
    osc.frequency.exponentialRampToValueAtTime(1640, t + 0.022);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.045, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.036);
  }

  /** Tactile cast-iron / vinyl click when picking a character, gear slot, or menu option. */
  public playSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = "sine";
    body.frequency.setValueAtTime(340, t);
    body.frequency.exponentialRampToValueAtTime(150, t + 0.065);
    bodyGain.gain.setValueAtTime(0.09, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    body.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    body.start(t);
    body.stop(t + 0.075);

    const click = ctx.createOscillator();
    const clickGain = ctx.createGain();
    click.type = "triangle";
    click.frequency.setValueAtTime(1480, t);
    click.frequency.exponentialRampToValueAtTime(920, t + 0.035);
    clickGain.gain.setValueAtTime(0.055, t);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    click.connect(clickGain);
    clickGain.connect(ctx.destination);
    click.start(t);
    click.stop(t + 0.044);
  }

  /** Crisp cartridge-switch snap when changing console tabs or poses. */
  public playTab(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(860, t + 0.048);
    gain.gain.setValueAtTime(0.065, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  /** Resonant console deploy/confirm chime (Play, Save Loadout, Start Trial). */
  public playConfirm(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const freqs = [523.25, 783.99, 1046.5];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? "sine" : "triangle";
      const start = t + idx * 0.032;
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.095 : 0.06, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  /** Smooth descending latch sound when closing panels or backing out to Title. */
  public playBack(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(290, t + 0.085);
    gain.gain.setValueAtTime(0.075, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  /** Sparkling upward reward arpeggio when unlocking or upgrading gear. */
  public playUnlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const start = t + idx * 0.055;
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.075, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.28);
    });
  }
}

/**
 * Generates an instant, zero-latency illustrated 2.5D character / blind-box / gear portrait SVG data URL
 * so wardrobe carousels & in-game selectors show authentic console character tiles immediately on frame 0.
 */
export function renderToyPortraitDataUrl(
  rawItemId: string,
  swatch = "#38bdf8",
  accent = "#f59e0b",
): string {
  const HEAD_ALIAS: Record<string, string> = {
    "head-default-human": "starter-mint",
    "head-cyber-neko": "starter-cyber-neko",
    "head-frost-axolotl": "starter-frost-axolotl",
    "head-orbbot": "starter-orbbot",
    "head-holo-cube": "starter-holo-cube",
    "head-moss-frog": "starter-moss-frog",
    "head-tv-pixel": "starter-tv-pixel",
    "head-shark-rook": "look-rook-shark",
    "head-prism-gem": "look-prism-gem",
  };
  const itemId = HEAD_ALIAS[rawItemId] ?? rawItemId;
  const esc = (s: string) => s.replace(/[^#a-zA-Z0-9(),.% -]/g, "");
  const c1 = esc(swatch);
  const c2 = esc(accent);

  let bodySvg = "";
  let bgGrad = `<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1c2233"/><stop offset="100%" stop-color="#0b0e17"/></linearGradient>`;

  if (itemId === "starter-holo-cube" || itemId === "holo-cube") {
    bgGrad = `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#0f172a"/></linearGradient>
      <linearGradient id="holo" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e0f7ff"/><stop offset="35%" stop-color="#f5d0fe"/><stop offset="70%" stop-color="#fef08a"/><stop offset="100%" stop-color="#a7f3d0"/></linearGradient>`;
    bodySvg = `
      <path d="M22 100 Q50 84 78 100 L82 110 L18 110 Z" fill="#e2e8f0" stroke="#0f172a" stroke-width="2.5"/>
      <line x1="42" y1="89" x2="42" y2="108" stroke="#334155" stroke-width="2.5"/>
      <line x1="58" y1="89" x2="58" y2="108" stroke="#334155" stroke-width="2.5"/>
      <rect x="21" y="18" width="58" height="58" rx="16" fill="url(#holo)" stroke="#ffffff" stroke-width="2.5"/>
      <ellipse cx="39" cy="46" rx="5.5" ry="10.5" transform="rotate(-11 39 46)" fill="#0b0f19"/>
      <ellipse cx="61" cy="46" rx="5.5" ry="10.5" transform="rotate(11 61 46)" fill="#0b0f19"/>
      <circle cx="37" cy="41" r="2.2" fill="#ffffff"/><circle cx="59" cy="41" r="2.2" fill="#ffffff"/>
    `;
  } else if (itemId === "starter-moss-frog" || itemId === "moss-frog") {
    bodySvg = `
      <path d="M22 100 Q50 84 78 100 L82 110 L18 110 Z" fill="#475569" stroke="#0f172a" stroke-width="2.5"/>
      <circle cx="34" cy="30" r="14" fill="#4b8f2e" stroke="#1e3a12" stroke-width="2.5"/>
      <circle cx="66" cy="30" r="14" fill="#4b8f2e" stroke="#1e3a12" stroke-width="2.5"/>
      <circle cx="34" cy="30" r="9" fill="#f8fafc"/><circle cx="66" cy="30" r="9" fill="#f8fafc"/>
      <circle cx="36" cy="28" r="5" fill="#0b1019"/><circle cx="68" cy="28" r="5" fill="#0b1019"/>
      <ellipse cx="50" cy="57" rx="34" ry="23" fill="#4b8f2e" stroke="#1e3a12" stroke-width="2.5"/>
      <ellipse cx="50" cy="65" rx="22" ry="10" fill="#65a30d" opacity="0.45"/>
    `;
  } else if (itemId === "look-rook-shark" || itemId === "rook-shark") {
    bodySvg = `
      <path d="M22 100 Q50 84 78 100 L82 110 L18 110 Z" fill="#334155" stroke="#0f172a" stroke-width="2.5"/>
      <path d="M46 8 Q62 12 58 28 L42 26 Z" fill="#1e293b" stroke="#475569" stroke-width="2"/>
      <path d="M24 54 Q22 22 50 22 Q78 22 76 54 L85 78 L66 74 L50 78 L34 74 L15 78 Z" fill="#1e293b" stroke="#64748b" stroke-width="2.2"/>
      <rect x="31" y="47" width="14" height="4.5" rx="2.2" transform="rotate(-5 38 49)" fill="#f8fafc"/>
      <rect x="55" y="47" width="14" height="4.5" rx="2.2" transform="rotate(5 62 49)" fill="#f8fafc"/>
    `;
  } else if (itemId === "starter-tv-pixel" || itemId === "tv-pixel") {
    bodySvg = `
      <line x1="40" y1="26" x2="29" y2="10" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
      <line x1="60" y1="26" x2="71" y2="10" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
      <circle cx="29" cy="10" r="4" fill="#38f2dc"/><circle cx="71" cy="10" r="4" fill="#f59e0b"/>
      <path d="M22 100 Q50 84 78 100 L82 110 L18 110 Z" fill="#232938" stroke="#0f172a" stroke-width="2.5"/>
      <rect x="17" y="25" width="66" height="52" rx="12" fill="#cbd5e1" stroke="#475569" stroke-width="2.5"/>
      <rect x="24" y="32" width="52" height="38" rx="7" fill="#090f19"/>
      <path d="M33 45 L42 50 L33 55" fill="none" stroke="#38f2dc" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M67 45 L58 50 L67 55" fill="none" stroke="#38f2dc" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M44 60 Q50 65 56 60" fill="none" stroke="#38f2dc" stroke-width="3" stroke-linecap="round"/>
    `;
  } else if (itemId === "look-prism-gem" || itemId === "prism-gem") {
    bgGrad = `<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2e1065"/><stop offset="100%" stop-color="#0f0a1f"/></linearGradient>
      <linearGradient id="gem" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f0abfc"/><stop offset="50%" stop-color="#a855f7"/><stop offset="100%" stop-color="#6d28d9"/></linearGradient>`;
    bodySvg = `
      <path d="M22 100 Q50 84 78 100 L82 110 L18 110 Z" fill="#1d1b2e" stroke="#0f172a" stroke-width="2.5"/>
      <polygon points="50,12 80,48 50,84 20,48" fill="url(#gem)" stroke="#f5d0fe" stroke-width="2.2"/>
      <polyline points="50,12 58,48 50,84" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2"/>
      <path d="M35 44 L43 49 L35 54" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M56 49 L68 49 M62 43 L62 55" stroke="#fef08a" stroke-width="3" stroke-linecap="round"/>
    `;
  } else if (itemId === "starter-orbbot" || itemId === "orb-smith") {
    bodySvg = `
      <path d="M22 100 Q50 84 78 100 L82 110 L18 110 Z" fill="#262b36" stroke="#ff5e3a" stroke-width="2.2"/>
      <circle cx="50" cy="48" r="29" fill="#e2e8f0" stroke="#475569" stroke-width="2.5"/>
      <rect x="26" y="34" width="48" height="28" rx="14" fill="#0b1118" stroke="#38f2dc" stroke-width="1.5"/>
      <path d="M35 43 L43 48 L35 53" fill="none" stroke="#38f2dc" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M65 43 L57 48 L65 53" fill="none" stroke="#38f2dc" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="19" cy="46" r="5" fill="#ff5e3a"/><circle cx="81" cy="46" r="5" fill="#ff5e3a"/>
    `;
  } else if (itemId === "starter-mint" || itemId === "mint-street" || itemId === "hero-wolf-cyber") {
    bodySvg = `
      <path d="M20 100 Q50 82 80 100 L84 110 L16 110 Z" fill="#2b303c" stroke="#0f172a" stroke-width="2.4"/>
      <path d="M36 88 L42 108 M64 88 L58 108" stroke="#141822" stroke-width="4"/>
      <rect x="44" y="94" width="12" height="7" rx="2" fill="#22d3ee"/>
      <circle cx="50" cy="56" r="22" fill="#f0c7a4" stroke="#1e293b" stroke-width="2"/>
      <path d="M22 52 L28 24 L40 31 L50 18 L60 30 L72 23 L78 52 L71 45 L62 50 L50 43 L38 50 L29 45 Z" fill="#141720" stroke="#0b0f19" stroke-width="1.8"/>
      <rect x="27" y="30" width="20" height="12" rx="4" fill="#0e1726" stroke="#22d3ee" stroke-width="2"/>
      <rect x="53" y="30" width="20" height="12" rx="4" fill="#0e1726" stroke="#22d3ee" stroke-width="2"/>
      <line x1="47" y1="36" x2="53" y2="36" stroke="#22d3ee" stroke-width="2.5"/>
      <ellipse cx="41" cy="58" rx="3.2" ry="4.4" fill="#111827"/><ellipse cx="59" cy="58" rx="3.2" ry="4.4" fill="#111827"/>
      <circle cx="40" cy="56.5" r="1.3" fill="#38bdf8"/><circle cx="58" cy="56.5" r="1.3" fill="#38bdf8"/>
      <path d="M44 68 Q52 71 58 66" fill="none" stroke="#18181b" stroke-width="2.4" stroke-linecap="round"/>
    `;
  } else if (itemId === "starter-cyber-neko" || itemId === "hero-cyber-neko") {
    bgGrad = `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#31102f"/><stop offset="100%" stop-color="#0b1020"/></linearGradient>`;
    bodySvg = `
      <path d="M20 100 Q50 82 80 100 L84 110 L16 110 Z" fill="#1f2433" stroke="#f43f5e" stroke-width="2.2"/>
      <polygon points="24,34 30,12 44,28" fill="#1f2433" stroke="#22d3ee" stroke-width="2.2"/>
      <polygon points="76,34 70,12 56,28" fill="#1f2433" stroke="#f43f5e" stroke-width="2.2"/>
      <circle cx="50" cy="56" r="22" fill="#f5cdb0" stroke="#1e293b" stroke-width="2"/>
      <path d="M21 56 L27 25 L50 22 L73 25 L79 56 L72 68 L66 48 L50 43 L34 48 L28 68 Z" fill="#141720"/>
      <path d="M27 56 L32 68 L37 52 M73 56 L68 68 L63 52" stroke="#f43f5e" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="40" cy="56" r="4.5" fill="#111827"/><circle cx="60" cy="56" r="4.5" fill="#111827"/>
      <circle cx="40" cy="55" r="2.2" fill="#22d3ee"/><circle cx="60" cy="55" r="2.2" fill="#f472b6"/>
      <path d="M44 67 Q50 71 56 66" fill="none" stroke="#18181b" stroke-width="2.2" stroke-linecap="round"/>
    `;
  } else if (itemId === "starter-frost-axolotl" || itemId === "hero-frost-axolotl") {
    bgGrad = `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#0b1220"/></linearGradient>`;
    bodySvg = `
      <path d="M20 100 Q50 82 80 100 L84 110 L16 110 Z" fill="#475569" stroke="#0f172a" stroke-width="2.4"/>
      <path d="M26 36 L14 22 L34 28 Z" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
      <path d="M74 36 L86 22 L66 28 Z" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
      <path d="M20 48 L10 42 L22 56 Z M80 48 L90 42 L78 56 Z" fill="#38f2dc"/>
      <rect x="24" y="24" width="52" height="52" rx="20" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="2.4"/>
      <rect x="34" y="47" width="11" height="5" rx="2.5" fill="#0f172a"/>
      <rect x="55" y="47" width="11" height="5" rx="2.5" fill="#0f172a"/>
      <circle cx="38" cy="49.5" r="1.6" fill="#38f2dc"/><circle cx="59" cy="49.5" r="1.6" fill="#38f2dc"/>
      <path d="M44 62 Q50 66 56 62" fill="none" stroke="#334155" stroke-width="2.4" stroke-linecap="round"/>
    `;
  } else if (itemId === "look-galaxy-overlord" || itemId === "hero-galaxy-overlord") {
    bgGrad = `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b0764"/><stop offset="100%" stop-color="#09071a"/></linearGradient>`;
    bodySvg = `
      <path d="M20 100 Q50 82 80 100 L84 110 L16 110 Z" fill="#1e1040" stroke="#a855f7" stroke-width="2.4"/>
      <polygon points="32,26 38,10 50,20 62,10 68,26" fill="#c084fc" stroke="#38f2dc" stroke-width="2"/>
      <circle cx="50" cy="54" r="22" fill="#e6d8e8" stroke="#4c1d95" stroke-width="2"/>
      <path d="M24 50 L30 26 L50 20 L70 26 L76 50 L64 42 L50 47 L36 42 Z" fill="#e2e8f0" stroke="#a855f7" stroke-width="1.6"/>
      <path d="M32 58 L68 58 L62 74 L38 74 Z" fill="#141828" stroke="#38f2dc" stroke-width="1.8"/>
      <rect x="35" y="48" width="10" height="4" rx="2" fill="#38f2dc"/>
      <rect x="55" y="48" width="10" height="4" rx="2" fill="#38f2dc"/>
    `;
  } else if (itemId === "look-crimson-blade" || itemId === "crimson-ronin") {
    bodySvg = `
      <path d="M22 100 Q50 84 78 100 L82 110 L18 110 Z" fill="#1f242d" stroke="#ff5e2b" stroke-width="2.2"/>
      <circle cx="50" cy="54" r="24" fill="#f2c6a0" stroke="#1e293b" stroke-width="2"/>
      <path d="M22 46 L34 20 L48 30 L58 16 L68 32 L78 44 L70 48 L30 48 Z" fill="#18181b"/>
      <path d="M36 22 L44 33 L58 18 L63 32" fill="none" stroke="#ff5e2b" stroke-width="3.5" stroke-linecap="round"/>
      <rect x="29" y="48" width="18" height="11" rx="3" fill="#090d16" stroke="#84ff2e" stroke-width="1.8"/>
      <rect x="53" y="48" width="18" height="11" rx="3" fill="#090d16" stroke="#84ff2e" stroke-width="1.8"/>
      <line x1="47" y1="53" x2="53" y2="53" stroke="#84ff2e" stroke-width="2.2"/>
      <path d="M44 67 Q52 69 58 64" fill="none" stroke="#18181b" stroke-width="2.4" stroke-linecap="round"/>
    `;
  } else if (itemId === "look-sunset-skater") {
    bgGrad = `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#0f172a"/></linearGradient>`;
    bodySvg = `
      <path d="M20 100 Q50 83 80 100 L84 110 L16 110 Z" fill="#2563eb" stroke="#0f172a" stroke-width="2.2"/>
      <path d="M38 89 L43 108 M62 89 L57 108" stroke="#fde047" stroke-width="2.6"/>
      <rect x="28" y="34" width="44" height="44" rx="16" fill="#f6d2b6" stroke="#1e293b" stroke-width="2"/>
      <path d="M23 49 Q26 19 50 18 Q74 19 77 49 L71 58 L67 43 Q50 36 33 43 L29 58 Z" fill="#f97316" stroke="#9a3412" stroke-width="1.6"/>
      <path d="M35 27 Q50 22 65 27" fill="none" stroke="#fdba74" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>
      <ellipse cx="41" cy="56" rx="3.1" ry="4.2" fill="#18181b"/><ellipse cx="59" cy="56" rx="3.1" ry="4.2" fill="#18181b"/>
      <circle cx="40" cy="54.5" r="1.2" fill="#ffffff"/><circle cx="58" cy="54.5" r="1.2" fill="#ffffff"/>
      <path d="M44 66 Q50 70 56 65" fill="none" stroke="#18181b" stroke-width="2.3" stroke-linecap="round"/>
    `;
  } else if (itemId === "look-snow-fox" || itemId === "snow-fox") {
    bodySvg = `
      <path d="M22 100 Q50 84 78 100 L82 110 L18 110 Z" fill="#e8d2b7" stroke="#8bc1e8" stroke-width="2.5"/>
      <polygon points="24,42 30,12 44,32" fill="#ebd7bc" stroke="#7bdcff" stroke-width="2"/>
      <polygon points="76,42 70,12 56,32" fill="#ebd7bc" stroke="#7bdcff" stroke-width="2"/>
      <circle cx="50" cy="52" r="27" fill="#ebd7bc" stroke="#8bc1e8" stroke-width="2.2"/>
      <circle cx="50" cy="54" r="19" fill="#fad9c8"/>
      <ellipse cx="43" cy="54" rx="3" ry="4" fill="#1e3a8a"/><ellipse cx="57" cy="54" rx="3" ry="4" fill="#1e3a8a"/>
      <path d="M45 64 Q50 68 55 64" fill="none" stroke="#18181b" stroke-width="2.2" stroke-linecap="round"/>
    `;
  } else if (itemId === "look-solar-forge") {
    bodySvg = `
      <path d="M22 100 Q50 84 78 100 L82 110 L18 110 Z" fill="#1f2433" stroke="#f97316" stroke-width="2.5"/>
      <polygon points="32,32 38,14 50,24 62,14 68,32" fill="#fbbf24" stroke="#b45309" stroke-width="2"/>
      <circle cx="50" cy="54" r="24" fill="#f7d4b8" stroke="#1e293b" stroke-width="2"/>
      <path d="M26 44 Q50 28 74 44 L72 34 L28 34 Z" fill="#262335"/>
      <ellipse cx="41" cy="54" rx="3.4" ry="4.5" fill="#fb923c"/><ellipse cx="59" cy="54" rx="3.4" ry="4.5" fill="#fb923c"/>
      <path d="M43 66 Q50 70 57 65" fill="none" stroke="#18181b" stroke-width="2.4" stroke-linecap="round"/>
    `;
  } else if (itemId.startsWith("back-")) {
    bodySvg = itemId === "back-none"
      ? `<circle cx="50" cy="50" r="24" fill="none" stroke="#64748b" stroke-width="4" stroke-dasharray="6 6"/><line x1="34" y1="34" x2="66" y2="66" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>`
      : itemId === "back-galaxy-wings"
        ? `<polygon points="48,54 8,16 18,54 34,62" fill="#7c3aed" stroke="#38f2dc" stroke-width="2.2"/><polygon points="52,54 92,16 82,54 66,62" fill="#7c3aed" stroke="#38f2dc" stroke-width="2.2"/><polygon points="46,60 16,80 40,70" fill="#c084fc" stroke="#f0abfc" stroke-width="1.5"/><polygon points="54,60 84,80 60,70" fill="#c084fc" stroke="#f0abfc" stroke-width="1.5"/><circle cx="24" cy="36" r="2.5" fill="#fef08a"/><circle cx="76" cy="36" r="2.5" fill="#fef08a"/>`
        : itemId === "back-greatblade"
          ? `<polygon points="74,16 82,24 38,68 28,60" fill="#262a33" stroke="${c1}" stroke-width="3"/><line x1="24" y1="54" x2="44" y2="74" stroke="#cbd5e1" stroke-width="5" stroke-linecap="round"/><line x1="20" y1="78" x2="34" y2="64" stroke="#94a3b8" stroke-width="6" stroke-linecap="round"/>`
          : itemId === "back-crystal-wings"
            ? `<polygon points="48,54 14,24 22,58" fill="${c1}" opacity="0.88" stroke="#e0f2fe" stroke-width="2"/><polygon points="52,54 86,24 78,58" fill="${c1}" opacity="0.88" stroke="#e0f2fe" stroke-width="2"/><polygon points="46,60 22,76 42,68" fill="${c2}"/><polygon points="54,60 78,76 58,68" fill="${c2}"/>`
            : `<rect x="28" y="26" width="18" height="40" rx="8" fill="${c2}" stroke="#475569" stroke-width="2"/><rect x="54" y="26" width="18" height="40" rx="8" fill="${c2}" stroke="#475569" stroke-width="2"/><polygon points="32,68 42,68 37,86" fill="${c1}"/><polygon points="58,68 68,68 63,86" fill="${c1}"/>`;
  } else if (itemId.startsWith("pet-")) {
    bodySvg = itemId === "pet-none"
      ? `<circle cx="50" cy="50" r="24" fill="none" stroke="#64748b" stroke-width="4" stroke-dasharray="6 6"/><line x1="34" y1="34" x2="66" y2="66" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>`
      : `<circle cx="50" cy="50" r="26" fill="${c2}" stroke="${c1}" stroke-width="3"/><circle cx="42" cy="48" r="4" fill="#0f172a"/><circle cx="58" cy="48" r="4" fill="#0f172a"/><circle cx="50" cy="50" r="32" fill="none" stroke="${c1}" stroke-opacity="0.35" stroke-width="3"/>`;
  } else {
    // Trails & generic emblem
    bodySvg = itemId === "trail-none"
      ? `<circle cx="50" cy="50" r="24" fill="none" stroke="#64748b" stroke-width="4" stroke-dasharray="6 6"/><line x1="34" y1="34" x2="66" y2="66" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>`
      : `<path d="M18 76 Q46 64 56 44 Q64 26 84 20" fill="none" stroke="${c1}" stroke-width="10" stroke-linecap="round" opacity="0.45"/><path d="M18 76 Q46 64 56 44 Q64 26 84 20" fill="none" stroke="${c2}" stroke-width="4" stroke-linecap="round"/><circle cx="80" cy="22" r="7" fill="${c2}"/><circle cx="44" cy="58" r="4" fill="${c1}"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${bgGrad}</defs><rect width="100" height="100" fill="url(#bg)"/>${bodySvg}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
