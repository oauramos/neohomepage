import { useEffect, useMemo, useRef, useState } from 'react'
import type { Field } from '@neohomepage/catalog-schema'
import type { ResolvedWidget } from '../../shared/resolved.ts'
import { FieldForm, type FieldValues } from '../form/FieldForm.tsx'
import type { DashboardState } from '../state.ts'
import { AddWidget, rank, type CatalogEntry } from './AddWidget.tsx'

/**
 * The Widgets tab is the library: what is on the page on the left, with inline editors, and every
 * widget the catalog directory offers on the right. One search box and one kind filter narrow both
 * sides, so "sonarr" shows the Sonarr you placed next to the Sonarr you could add.
 */

export const WIDGET_KINDS = [
  { id: 'widget', label: 'Readings', blurb: 'Things that show a reading.' },
  { id: 'bookmark', label: 'Bookmarks', blurb: 'Things that open a link.' },
  { id: 'tool', label: 'Tools', blurb: 'Things you act on.' },
] as const

export type WidgetKind = (typeof WIDGET_KINDS)[number]['id']

/**
 * A resolved widget carries only its type; a type the catalog no longer knows falls under Widgets
 * so it stays removable.
 */
export function kindOf(type: string, catalog: ReadonlyMap<string, CatalogEntry>): WidgetKind {
  const kind = catalog.get(type)?.kind
  return kind === 'bookmark' || kind === 'tool' ? kind : 'widget'
}

const STATS = [
  { id: 'inherit', label: 'Default' },
  { id: 'plain', label: 'Plain' },
  { id: 'boxed', label: 'Boxed' },
] as const

/**
 * A manifest names its layouts by template; these are the words for them. A template with no entry
 * here is still offered, under its own name.
 */
const LAYOUT_LABELS: Record<string, string> = {
  'stat-grid': 'Counts',
  list: 'List',
  'item-list': 'List',
  'gauge-set': 'Gauges',
  'status-badge': 'Status',
  'link-tile': 'Link',
}

const ALIGNS = [
  { id: 'inherit', label: 'Default' },
  { id: 'start', label: 'Left' },
  { id: 'center', label: 'Centred' },
] as const

type Look = ResolvedWidget['look']

type Patch = {
  title?: string | null
  section?: string
  look?: Partial<Look>
  config?: FieldValues
}

function stateLabel(state: string | undefined): { label: string; tone: string } {
  switch (state) {
    case 'fresh':
      return { label: 'live', tone: 'ok' }
    case 'stale':
      return { label: 'stale', tone: 'warn' }
    case 'error':
      return { label: 'error', tone: 'bad' }
    default:
      return { label: 'waiting', tone: 'muted' }
  }
}

function KindSegments({
  kind,
  onChange,
  label,
}: {
  kind: WidgetKind | 'all'
  onChange: (kind: WidgetKind | 'all') => void
  label: string
}) {
  return (
    <div className="nh-seg nh-seg-compact" role="group" aria-label={label}>
      <button
        type="button"
        className="nh-seg-item"
        aria-pressed={kind === 'all'}
        onClick={() => onChange('all')}
      >
        All
      </button>
      {WIDGET_KINDS.map((entry) => (
        <button
          key={entry.id}
          type="button"
          className="nh-seg-item"
          aria-pressed={kind === entry.id}
          title={entry.blurb}
          onClick={() => onChange(entry.id)}
        >
          {entry.label}
        </button>
      ))}
    </div>
  )
}

function WidgetRow({
  widget,
  state,
  grids,
  currentSection,
  onPatch,
  onRemove,
  expanded,
  onToggle,
}: {
  widget: ResolvedWidget
  state: DashboardState
  grids: { id: string; title: string | null }[]
  currentSection: string
  onPatch: (patch: Patch) => Promise<boolean>
  onRemove: () => Promise<void>
  expanded: boolean
  onToggle: () => void
}) {
  const [fields, setFields] = useState<Field[] | null>(null)
  const [layouts, setLayouts] = useState<readonly string[]>([])
  const [draftTitle, setDraftTitle] = useState(widget.title)
  const [config, setConfig] = useState<FieldValues>(widget.config as FieldValues)
  const [confirming, setConfirming] = useState(false)
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Edits made within the debounce window merge into one write.
  const pending = useRef<Patch>({})
  const status = stateLabel(state.data[widget.id]?.meta.state)
  const target = state.resolved.targets.find((candidate) => candidate.id === widget.targetId)

  useEffect(() => {
    if (!expanded || fields !== null) return
    let live = true
    void fetch(`/api/catalog/${widget.type}/schema`)
      .then((response) =>
        response.ok
          ? (response.json() as Promise<{ config: Field[]; layouts?: readonly string[] }>)
          : null,
      )
      .then((schema) => {
        if (!live) return
        setFields(schema?.config ?? [])
        setLayouts(schema?.layouts ?? [])
      })
      .catch(() => {
        if (live) setFields([])
      })
    return () => {
      live = false
    }
  }, [expanded, fields, widget.type])

  /** Save after a pause; the row shows what happened. */
  const schedule = (patch: Patch) => {
    const merged: Patch = { ...pending.current, ...patch }
    if (patch.look !== undefined) merged.look = { ...pending.current.look, ...patch.look }
    if (patch.config !== undefined) merged.config = { ...pending.current.config, ...patch.config }
    pending.current = merged
    if (timer.current !== null) clearTimeout(timer.current)
    setSaved('saving')
    timer.current = setTimeout(() => {
      timer.current = null
      const body = pending.current
      pending.current = {}
      void onPatch(body).then(
        (ok) => setSaved(ok ? 'saved' : 'failed'),
        () => setSaved('failed'),
      )
    }, 500)
  }

  return (
    <li className="nh-wrow" data-neo-expanded={expanded}>
      <div className="nh-wrow-head">
        <button
          type="button"
          className="nh-wrow-toggle"
          aria-expanded={expanded}
          onClick={onToggle}
        >
          {widget.iconUrl === null ? (
            <span className="nh-wrow-icon nh-catalog-glyph" aria-hidden="true">
              {widget.title.charAt(0)}
            </span>
          ) : (
            <img className="nh-wrow-icon" src={widget.iconUrl} alt="" width={22} height={22} />
          )}
          <span className="nh-wrow-text">
            <span className="nh-wrow-title">{widget.title}</span>
            <span className="nh-wrow-meta">
              {widget.type}
              {grids.length > 1
                ? ` · ${grids.find((grid) => grid.id === currentSection)?.title ?? currentSection}`
                : ''}
            </span>
          </span>
          <span className="nh-dot" data-neo-tone={status.tone} title={status.label}>
            <span className="nh-sr-only">{status.label}</span>
          </span>
          <svg
            className="nh-chevron"
            viewBox="0 0 24 24"
            width="16"
            height="16"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>

      {expanded ? (
        <div className="nh-wrow-body">
          <div className="nh-form">
            <div className="nh-field">
              <label className="nh-field-label" htmlFor={`${widget.id}-title`}>
                Title
              </label>
              <input
                id={`${widget.id}-title`}
                className="nh-input"
                value={draftTitle}
                onChange={(event) => {
                  setDraftTitle(event.target.value)
                  schedule({ title: event.target.value === '' ? null : event.target.value })
                }}
              />
            </div>
            {grids.length > 1 ? (
              <div className="nh-field">
                <label className="nh-field-label" htmlFor={`${widget.id}-section`}>
                  Section
                </label>
                <select
                  id={`${widget.id}-section`}
                  className="nh-input"
                  value={currentSection}
                  onChange={(event) => schedule({ section: event.target.value })}
                >
                  {grids.map((grid) => (
                    <option key={grid.id} value={grid.id}>
                      {grid.title ?? grid.id}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          {layouts.length > 1 ? (
            <div className="nh-field">
              <span className="nh-field-label">Layout</span>
              <div className="nh-seg" role="group" aria-label="Tile layout">
                {layouts.map((layout, index) => (
                  <button
                    key={layout}
                    type="button"
                    className="nh-seg-item"
                    // Read the same way the server resolves it: unset, or set to a layout the
                    // widget no longer offers, both mean the manifest's default — which is the
                    // first entry. Otherwise the control reads as "none of these" while the tile
                    // plainly shows one of them.
                    aria-pressed={
                      (widget.look.layout !== null && layouts.includes(widget.look.layout)
                        ? widget.look.layout
                        : layouts[0]) === layout
                    }
                    onClick={() => schedule({ look: { layout: index === 0 ? null : layout } })}
                  >
                    {LAYOUT_LABELS[layout] ?? layout}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="nh-field">
            <span className="nh-field-label">Readings</span>
            <div className="nh-row nh-look">
              <span className="nh-look-caption">Box</span>
              <div className="nh-seg" role="group" aria-label="Reading box">
                {STATS.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className="nh-seg-item"
                    aria-pressed={widget.look.stats === entry.id}
                    onClick={() => schedule({ look: { stats: entry.id } })}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
              <span className="nh-look-caption">Align</span>
              <div className="nh-seg" role="group" aria-label="Reading alignment">
                {ALIGNS.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className="nh-seg-item"
                    aria-pressed={widget.look.align === entry.id}
                    onClick={() => schedule({ look: { align: entry.id } })}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="nh-field-help">
              Default follows the dashboard: set it for every tile in the design panel, under Type.
            </p>
          </div>

          {fields === null ? (
            <p className="nh-panel-dim">Loading options…</p>
          ) : fields.length > 0 ? (
            <FieldForm
              fields={fields}
              values={config}
              onChange={(name, value) => {
                const next = { ...config, [name]: value }
                setConfig(next)
                schedule({ config: { [name]: value } })
              }}
            />
          ) : null}

          {target === undefined ? null : (
            <p className="nh-panel-dim nh-wrow-target">
              Reads from <code>{target.origin}</code>
              {Object.keys(target.secretRefs).length > 0 ? ' · credential on file' : ''}
            </p>
          )}

          <div className="nh-wrow-foot">
            <span className="nh-panel-dim" aria-live="polite">
              {saved === 'saving'
                ? 'Saving…'
                : saved === 'saved'
                  ? 'Saved'
                  : saved === 'failed'
                    ? 'Could not save'
                    : ''}
            </span>
            {confirming ? (
              <span className="nh-row">
                <span>Remove {widget.title}?</span>
                <button
                  type="button"
                  className="nh-button nh-button-danger"
                  onClick={() => void onRemove()}
                >
                  Remove
                </button>
                <button
                  type="button"
                  className="nh-button-quiet"
                  onClick={() => setConfirming(false)}
                >
                  Keep
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="nh-button-quiet nh-quiet-danger"
                onClick={() => setConfirming(true)}
              >
                Remove…
              </button>
            )}
          </div>
        </div>
      ) : null}
    </li>
  )
}

export function WidgetsPanel({
  state,
  onChanged,
  onRemove,
}: {
  state: DashboardState
  onChanged: () => void
  onRemove: (id: string) => void | Promise<void>
}) {
  const [kind, setKind] = useState<WidgetKind | 'all'>('all')
  const [entries, setEntries] = useState<CatalogEntry[] | null>(null)
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    void fetch('/api/catalog')
      .then((response) => response.json() as Promise<{ manifests: CatalogEntry[] }>)
      .then((payload) => {
        if (live) setEntries(payload.manifests)
      })
      .catch(() => {
        // Without a catalog every widget falls under Widgets; the list stays complete and removable.
        if (live) setEntries([])
      })
    return () => {
      live = false
    }
  }, [])

  const catalog = useMemo(
    () => new Map((entries ?? []).map((entry) => [entry.id, entry])),
    [entries],
  )

  /** How many tiles of each type are on the page, so a library card can say it is already in use. */
  const inUse = useMemo(() => {
    const counts = new Map<string, number>()
    for (const widget of state.resolved.widgets) {
      counts.set(widget.type, (counts.get(widget.type) ?? 0) + 1)
    }
    return counts
  }, [state.resolved.widgets])

  const page = state.resolved.pages[0]
  const grids = (page?.sections ?? [])
    .filter((section) => section.kind === 'grid')
    .map((section) => ({ id: section.id, title: section.title }))
  const sectionOf = (widgetId: string) =>
    (page?.sections ?? []).find(
      (section) => section.kind === 'grid' && section.widgetIds.includes(widgetId),
    )?.id ??
    grids[0]?.id ??
    ''

  const needle = query.trim().toLowerCase()
  /**
   * The same search has to answer the same way on both sides, or "monitoring" lists five cards on
   * the shelf and says nothing matches on the page. The title is the tile's own name, which the
   * catalog entry does not carry; everything else is the shelf's rule.
   */
  const matches = (widget: { title: string; type: string }) => {
    if (needle === '') return true
    if (`${widget.title} ${widget.type}`.toLowerCase().includes(needle)) return true
    const entry = catalog.get(widget.type)
    return entry !== undefined && rank(entry, needle) >= 0
  }

  const placed = state.resolved.widgets.filter(
    (widget) => (kind === 'all' || kindOf(widget.type, catalog) === kind) && matches(widget),
  )

  const patch = async (id: string, body: Patch) => {
    const response = await fetch(`/api/widgets/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    onChanged()
    return response.ok
  }

  return (
    <div className="nh-library" data-neo-adding={adding}>
      {adding ? null : (
        <div className="nh-library-bar">
          <label className="nh-sr-only" htmlFor="neo-widget-search">
            Search widgets
          </label>
          <input
            id="neo-widget-search"
            className="nh-input"
            type="search"
            placeholder="Search widgets — placed and available"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <KindSegments kind={kind} onChange={setKind} label="Widget kind" />
        </div>
      )}

      <section className="nh-library-placed" aria-labelledby="neo-library-placed">
        <h3 className="nh-library-heading" id="neo-library-placed">
          On this page{' '}
          <span className="nh-count">
            {placed.length === state.resolved.widgets.length
              ? placed.length
              : `${placed.length} of ${state.resolved.widgets.length}`}
          </span>
        </h3>
        {placed.length === 0 ? (
          <p className="nh-panel-note">
            {state.resolved.widgets.length === 0
              ? 'Nothing on the page yet. Pick something from the library.'
              : needle !== ''
                ? `Nothing on the page matches “${query.trim()}”.`
                : `No ${WIDGET_KINDS.find((entry) => entry.id === kind)?.label.toLowerCase() ?? 'items'} on this page.`}
          </p>
        ) : (
          <ul className="nh-wlist">
            {placed.map((widget) => (
              <WidgetRow
                key={widget.id}
                widget={widget}
                state={state}
                grids={grids}
                currentSection={sectionOf(widget.id)}
                expanded={open === widget.id}
                onToggle={() => setOpen(open === widget.id ? null : widget.id)}
                onPatch={(body) => patch(widget.id, body)}
                onRemove={async () => {
                  await onRemove(widget.id)
                  setOpen(null)
                }}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="nh-library-shelf" aria-label="Library">
        <AddWidget
          entries={entries}
          query={query}
          {...(kind === 'all' ? {} : { kind })}
          inUse={inUse}
          onEditing={setAdding}
          onAdded={() => {
            setQuery('')
            onChanged()
          }}
        />
      </section>
    </div>
  )
}
