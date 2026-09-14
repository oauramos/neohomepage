import type { Theme } from '../config/schema.ts'
import { surfaceLayerCss } from '../../shared/theme-backgrounds.ts'
import {
  ALL_TOKENS,
  DARK_DEFAULTS,
  LIGHT_DEFAULTS,
  resolveTokens,
  THEME_TOKENS,
  type ThemeToken,
} from '../../shared/theme-tokens.ts'

export { DARK_DEFAULTS, LIGHT_DEFAULTS, THEME_TOKENS }
export type { ThemeToken }

/** Theme tokens and the base stylesheet baked into a published generation. */

const KNOWN_TOKENS = new Set<string>(ALL_TOKENS)

/** Only the characters the shipped token values use. */
const VALUE_GRAMMAR = /^[A-Za-z0-9 ,.%#()/"'_+-]+$/

function balanced(value: string, open: string, close: string): boolean {
  let depth = 0
  for (const character of value) {
    if (character === open) depth += 1
    else if (character === close && (depth -= 1) < 0) return false
  }
  return depth === 0
}

function even(value: string, character: string): boolean {
  return [...value].filter((each) => each === character).length % 2 === 0
}

// Token values are interpolated into an inline <style>; `themeSchema` keeps whatever
// `config/theme.json` holds, so an unbalanced quote/paren, `}` or `<` would truncate the
// stylesheet, and url() would make the page fetch a remote resource. Allowlist, not blacklist.
const safe = (name: string, value: string) =>
  KNOWN_TOKENS.has(name) &&
  VALUE_GRAMMAR.test(value) &&
  balanced(value, '(', ')') &&
  even(value, '"') &&
  even(value, "'") &&
  !value.toLowerCase().includes('url(')

function block(selector: string, tokens: Record<string, string>): string {
  const declarations = Object.entries(tokens)
    .filter(([name, value]) => safe(name, value))
    .map(([name, value]) => `--nh-${name}:${value}`)
    .join(';')
  return `${selector}{${declarations}}`
}

// Dropped before the merge so a bad override falls back to the preset value instead of leaving
// the token undefined (the filter in `block` alone would leave e.g. `--nh-accent` unset).
function withoutUnusableOverrides(theme: Theme): Theme {
  const cssVars = Object.fromEntries(
    (['theme', 'light', 'dark'] as const).map((bucket) => [
      bucket,
      Object.fromEntries(
        Object.entries(theme.cssVars[bucket]).filter(([name, value]) => safe(name, value)),
      ),
    ]),
  ) as Theme['cssVars']
  return { ...theme, cssVars }
}

/**
 * Light on bare `:root` as the fallback; dark both under `prefers-color-scheme` (guarded against an
 * explicit light choice) and under `[data-theme="dark"]`, so an explicit choice wins either way.
 */
export function themeVariables(theme: Theme): string {
  const usable = withoutUnusableOverrides(theme)
  const light = resolveTokens(usable, 'light')
  const dark = resolveTokens(usable, 'dark')

  const parts = [block(':root', light)]
  parts.push(
    `@media (prefers-color-scheme: dark){${block(':root:not([data-theme="light"])', dark)}}`,
  )
  parts.push(block(':root[data-theme="dark"]', dark))

  const surface = surfaceLayerCss(theme.surface)
  if (surface !== '') parts.push(surface)
  return parts.join('\n')
}

/** Stylesheet a published page renders with, without JavaScript or the editor bundle. */
export const BASE_STYLESHEET = `
*,*::before,*::after{box-sizing:border-box}
body{margin:0;background:var(--nh-background);color:var(--nh-foreground);
  font-family:var(--nh-font-sans);-webkit-font-smoothing:antialiased}
/* Unbounded, a four-column tile on an ultrawide becomes a metre of button. The cap is a token so
   a preset — or the design panel — can widen it back to none. */
.nh-header,main{max-width:var(--nh-max-width);margin-inline:auto}
/* The navbar is a row of whatever the user put in it: title, text, links, a clock, a search box,
   spacers. It wraps rather than overflows, so a phone gets two rows and never a scrollbar. */
.nh-header{display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px;padding:24px 16px 8px}
.nh-title{margin:0;font-size:calc(1.25rem*var(--nh-font-scale));font-weight:600;letter-spacing:-0.01em}
.nh-nav-text{color:var(--nh-muted-foreground);font-size:calc(0.875rem*var(--nh-font-scale))}
.nh-nav-links{display:flex;flex-wrap:wrap;gap:2px}
.nh-nav-link{display:inline-flex;align-items:center;gap:8px;min-height:36px;padding:6px 10px;
  border-radius:var(--nh-radius-control);text-decoration:none;color:var(--nh-foreground);
  font-size:calc(0.875rem*var(--nh-font-scale))}
.nh-nav-link:hover{background:var(--nh-muted)}
.nh-nav-link:focus-visible{outline:2px solid var(--nh-accent);outline-offset:2px}
.nh-clock{font-variant-numeric:tabular-nums;color:var(--nh-muted-foreground);font-size:calc(0.875rem*var(--nh-font-scale));
  white-space:nowrap}
.nh-search{display:flex;align-items:stretch;flex:1 1 220px;max-width:420px}
.nh-search-input{flex:1;min-width:0;min-height:36px;padding:6px 12px;font:inherit;font-size:calc(0.875rem*var(--nh-font-scale));
  border:var(--nh-border-width) solid var(--nh-border);border-right:0;
  border-radius:var(--nh-radius-control) 0 0 var(--nh-radius-control);
  background:var(--nh-surface);color:var(--nh-surface-foreground)}
.nh-search-input:focus-visible{outline:2px solid var(--nh-accent);outline-offset:-1px}
.nh-search-go{min-height:36px;min-width:44px;font:inherit;cursor:pointer;
  display:inline-flex;align-items:center;justify-content:center;
  border:var(--nh-border-width) solid var(--nh-border);
  border-radius:0 var(--nh-radius-control) var(--nh-radius-control) 0;
  background:var(--nh-link-bg);color:var(--nh-link-color)}
.nh-search-go:hover{background:var(--nh-link-bg-hover)}
.nh-search-go:focus-visible{outline:2px solid var(--nh-accent);outline-offset:2px}
.nh-spacer{flex:1 1 auto}
/* A boxed header item: the same muted box a boxed reading gets, so the two read as one family. */
.nh-header [data-neo-boxed="true"]{background:var(--nh-muted);border-radius:var(--nh-radius-control);
  padding:6px 12px}
.nh-nav-links[data-neo-boxed="true"]{padding:2px 4px}
.nh-title[data-neo-boxed="true"]{padding:4px 12px}
/* A section title is set like a tile title: small caps in the muted colour, so it labels a
   region without competing with the page title. */
.nh-section-title{margin:20px 16px 4px;font-size:calc(var(--nh-title-size)*var(--nh-font-scale));font-weight:600;
  letter-spacing:var(--nh-title-tracking);text-transform:var(--nh-title-transform);
  color:var(--nh-muted-foreground)}
/* Bookmarks: named groups in columns (--nh-bm-cols comes from the page stylesheet, per
   breakpoint), each group a surface like a tile, each link a full-width target. The display
   attribute picks one of four looks; the markup is the same for all four. */
.nh-bookmarks{padding:8px 16px 8px}
.nh-bookmarks>.nh-section-title{margin-inline:0}
.nh-groups{display:grid;grid-template-columns:repeat(var(--nh-bm-cols,1),minmax(0,1fr));gap:12px}
.nh-group{min-width:0;background:var(--nh-surface);color:var(--nh-surface-foreground);
  border:var(--nh-border-width) solid var(--nh-border);border-radius:var(--nh-radius);
  box-shadow:var(--nh-shadow);padding:12px 14px}
.nh-group-title{margin:0 0 8px;font-size:calc(var(--nh-title-size)*var(--nh-font-scale));font-weight:600;
  letter-spacing:var(--nh-title-tracking);text-transform:var(--nh-title-transform);
  color:var(--nh-muted-foreground)}
.nh-group-links{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px}
.nh-bm{display:flex;align-items:center;gap:10px;min-height:32px;padding:4px 6px;
  border-radius:var(--nh-radius-control);text-decoration:none;color:var(--nh-foreground);
  font-size:calc(0.875rem*var(--nh-font-scale))}
.nh-bm:hover{background:var(--nh-muted)}
.nh-bm:focus-visible{outline:2px solid var(--nh-accent);outline-offset:2px}
.nh-bm-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nh-icon{flex:none;width:20px;height:20px;object-fit:contain}
.nh-glyph{display:block}
.nh-icon-mask{display:inline-block;background-color:var(--nh-icon-color,currentColor);
  -webkit-mask:var(--nh-icon-url) center/contain no-repeat;
  mask:var(--nh-icon-url) center/contain no-repeat}
.nh-icon-glyph{display:inline-flex;align-items:center;justify-content:center;
  border-radius:min(6px,var(--nh-radius));background:var(--nh-muted);
  color:var(--nh-muted-foreground);font-size:calc(0.6875rem*var(--nh-font-scale));font-weight:700}
.nh-bookmarks[data-neo-display="list"] .nh-icon{display:none}
.nh-bookmarks[data-neo-display="chips"] .nh-group-links{flex-direction:row;flex-wrap:wrap;gap:6px}
.nh-bookmarks[data-neo-display="chips"] .nh-bm{padding:4px 12px;background:var(--nh-muted);
  border-radius:min(999px,max(var(--nh-radius),2px))}
.nh-bookmarks[data-neo-display="chips"] .nh-bm:hover{background:var(--nh-link-bg-hover)}
.nh-bookmarks[data-neo-display="chips"] .nh-icon{display:none}
.nh-bookmarks[data-neo-display="cards"] .nh-group-links{display:grid;gap:8px;
  grid-template-columns:repeat(auto-fill,minmax(132px,1fr))}
.nh-bookmarks[data-neo-display="cards"] .nh-bm{flex-direction:column;justify-content:center;gap:6px;
  min-height:64px;padding:10px 12px;text-align:center;background:var(--nh-link-bg);
  color:var(--nh-link-color);font-weight:var(--nh-link-weight);border:var(--nh-link-border);
  box-shadow:var(--nh-link-shadow)}
.nh-bookmarks[data-neo-display="cards"] .nh-bm:hover{background:var(--nh-link-bg-hover)}
.nh-bookmarks[data-neo-display="cards"] .nh-bm-label{white-space:normal}
/* A :root token change restyles every tile; containment and content-visibility keep the work
   per-tile. Safe because the grid CSS positions tiles absolutely with fixed heights, so skipping
   one moves nothing. */
.nh-tile{background:var(--nh-surface);color:var(--nh-surface-foreground);
  border:var(--nh-border-width) solid var(--nh-border);border-radius:var(--nh-radius);
  box-shadow:var(--nh-shadow);padding:12px 14px;overflow:hidden;
  contain:layout paint;content-visibility:auto;
  display:flex;flex-direction:column;gap:8px}
/* A left rule so a failing tile reads at a distance, not only from the 11px chip. */
.nh-tile[data-neo-state="error"]{border-color:color-mix(in oklch,var(--nh-bad) 55%,var(--nh-border));
  box-shadow:var(--nh-shadow),inset 3px 0 0 0 var(--nh-bad)}
.nh-tile[data-neo-state="stale"]{box-shadow:var(--nh-shadow),inset 3px 0 0 0 var(--nh-warn)}
.nh-tile[data-neo-state="pending"] .nh-tile-body{opacity:0.7}
/* A link tile has nothing to wait for; dimming it also drops solid-filled buttons under 4.5:1 on
   some presets. */
.nh-tile[data-neo-template="link-tile"][data-neo-state="pending"] .nh-tile-body{opacity:1}
.nh-tile-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.nh-tile-titles{display:flex;align-items:center;gap:8px;min-width:0}
.nh-tile-titles .nh-icon{width:18px;height:18px}
.nh-tile-title{margin:0;font-size:calc(var(--nh-title-size)*var(--nh-font-scale));font-weight:600;
  letter-spacing:var(--nh-title-tracking);text-transform:var(--nh-title-transform);
  color:var(--nh-muted-foreground)}
.nh-tile-body{flex:1;min-height:0;overflow:hidden}
/* A list is the one template whose length the tile cannot predict: ten containers in a two-row
   tile used to stop at four with nothing to say more existed. It scrolls instead, and the fade at
   the bottom edge is the cue that it does. */
.nh-tile[data-neo-template="list"] .nh-tile-body,
.nh-tile[data-neo-template="item-list"] .nh-tile-body{overflow-y:auto;scrollbar-width:thin;
  overscroll-behavior:contain}
.nh-tile[data-neo-template="list"] .nh-tile-body::after,
.nh-tile[data-neo-template="item-list"] .nh-tile-body::after{content:"";position:sticky;bottom:0;
  display:block;height:14px;margin-top:-14px;
  background:linear-gradient(transparent,var(--nh-surface))}
/* min() so a pill stays a pill on rounded themes and squares off on the zero-radius ones. */
.nh-chip{font-size:calc(0.6875rem*var(--nh-font-scale));padding:2px 6px;border-radius:min(999px,max(var(--nh-radius),2px));
  background:var(--nh-muted);color:var(--nh-muted-foreground)}
/* Tone on the ring, fill stays muted: bad-on-muted is the pair theme-contrast.test.ts proves for
   every preset; a tinted fill measured 3.82:1. */
.nh-chip[data-neo-chip="error"]{background:var(--nh-muted);color:var(--nh-bad);
  box-shadow:inset 0 0 0 1px color-mix(in oklch,var(--nh-bad) 50%,transparent)}
.nh-chip[data-neo-chip="stale"]{background:var(--nh-muted);color:var(--nh-warn);
  box-shadow:inset 0 0 0 1px color-mix(in oklch,var(--nh-warn) 50%,transparent)}
.nh-placeholder{margin:0;color:var(--nh-muted-foreground);font-size:calc(0.8125rem*var(--nh-font-scale))}
/* The whole body is the target, not the label; min-height keeps it above WCAG 2.5.8's 24x24. */
.nh-link{display:flex;align-items:center;justify-content:center;min-height:44px;height:100%;
  padding:8px 12px;border-radius:var(--nh-radius-control);text-decoration:none;
  color:var(--nh-link-color);font-weight:var(--nh-link-weight);background:var(--nh-link-bg);
  border:var(--nh-link-border);box-shadow:var(--nh-link-shadow);
  transition:background 180ms ease,box-shadow 180ms ease,transform 180ms ease}
.nh-link:hover{background:var(--nh-link-bg-hover)}
.nh-link:active{transform:translateY(1px)}
.nh-link:focus-visible{outline:2px solid var(--nh-accent);outline-offset:2px}
.nh-stats{margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(84px,1fr));gap:8px}
/* A reading's box and alignment are tokens, so a preset or the design panel sets them for the
   whole dashboard; a widget that chose for itself carries the choice as a data attribute, which
   wins. Boxed readings get the muted fill and the control radius, and centre their label too. */
.nh-stat{min-width:0;background:var(--nh-stat-bg);padding:var(--nh-stat-padding);
  border-radius:var(--nh-radius-control);text-align:var(--nh-stat-align)}
.nh-tile[data-neo-stats="boxed"] .nh-stat{background:var(--nh-muted);padding:8px 10px}
.nh-tile[data-neo-stats="plain"] .nh-stat{background:transparent;padding:0}
.nh-tile[data-neo-align="center"] .nh-stat,.nh-tile[data-neo-align="center"] .nh-status,
.nh-tile[data-neo-align="center"] .nh-placeholder{text-align:center;justify-content:center}
.nh-tile[data-neo-align="start"] .nh-stat,.nh-tile[data-neo-align="start"] .nh-status,
.nh-tile[data-neo-align="start"] .nh-placeholder{text-align:start;justify-content:flex-start}
.nh-stat dt{font-size:calc(0.6875rem*var(--nh-font-scale));color:var(--nh-muted-foreground)}
.nh-stat dd{margin:0;font-size:calc(1.125rem*var(--nh-font-scale));font-weight:600;font-variant-numeric:tabular-nums}
.nh-stat dd[data-neo-tone="ok"]{color:var(--nh-ok)}
.nh-stat dd[data-neo-tone="warn"]{color:var(--nh-warn)}
.nh-stat dd[data-neo-tone="bad"]{color:var(--nh-bad)}
.nh-items{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
.nh-item{display:flex;align-items:baseline;gap:6px;font-size:calc(0.8125rem*var(--nh-font-scale))}
.nh-item-title{font-weight:500}
.nh-item-subtitle{color:var(--nh-muted-foreground);font-size:calc(0.75rem*var(--nh-font-scale))}
.nh-item-badge{margin-left:auto;color:var(--nh-muted-foreground);font-variant-numeric:tabular-nums}
.nh-gauges{display:flex;flex-direction:column;gap:10px}
.nh-gauge{display:grid;grid-template-columns:1fr auto;gap:2px 8px;align-items:center}
.nh-gauge-label{font-size:calc(0.6875rem*var(--nh-font-scale));color:var(--nh-muted-foreground);grid-column:1}
.nh-gauge-track{grid-column:1/-1;display:block;height:8px;width:100%;overflow:hidden;
  border-radius:min(999px,max(var(--nh-radius),2px));background:var(--nh-muted)}
.nh-gauge-fill{display:block;height:100%;background:var(--nh-accent);
  border-radius:inherit;transition:width 320ms ease}
.nh-gauge-fill[data-neo-tone="ok"]{background:var(--nh-ok)}
.nh-gauge-fill[data-neo-tone="warn"]{background:var(--nh-warn)}
.nh-gauge-fill[data-neo-tone="bad"]{background:var(--nh-bad)}
.nh-status{display:flex;align-items:center;gap:8px;font-size:calc(0.875rem*var(--nh-font-scale))}
.nh-status-dot{width:10px;height:10px;border-radius:999px;flex:none;
  background:var(--nh-muted-foreground)}
.nh-status-label{text-transform:capitalize}
.nh-status[data-neo-status="ok"] .nh-status-dot{background:var(--nh-ok);
  box-shadow:0 0 0 4px color-mix(in oklch,var(--nh-ok) 22%,transparent)}
.nh-status[data-neo-status="degraded"] .nh-status-dot{background:var(--nh-warn);
  box-shadow:0 0 0 4px color-mix(in oklch,var(--nh-warn) 22%,transparent)}
.nh-status[data-neo-status="down"] .nh-status-dot{background:var(--nh-bad);
  box-shadow:0 0 0 4px color-mix(in oklch,var(--nh-bad) 22%,transparent)}
.nh-status[data-neo-status="ok"] .nh-status-label{color:var(--nh-ok)}
.nh-status[data-neo-status="degraded"] .nh-status-label{color:var(--nh-warn)}
.nh-status[data-neo-status="down"] .nh-status-label{color:var(--nh-bad)}
.nh-board-empty{margin:16px;padding:28px 24px;border:var(--nh-border-width) dashed var(--nh-border);
  border-radius:var(--nh-radius);color:var(--nh-muted-foreground);text-align:center}
.nh-board-empty strong{display:block;color:var(--nh-foreground);font-size:calc(1rem*var(--nh-font-scale));margin-bottom:4px}
@media (prefers-reduced-motion:reduce){
*,*::before,*::after{transition-duration:0.01ms !important;animation-duration:0.01ms !important}
}
`.trim()
