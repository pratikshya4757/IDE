import { RotateCcw } from 'lucide-react'

import { AccountLayout, Section } from '@/components/account/AccountLayout'
import { FIELD } from '@/components/tests/ui'
import { Button } from '@/components/ui/button'
import { SHORTCUTS, formatShortcut, type ShortcutId } from '@/config/shortcuts'
import { EDITOR_FONT_SIZES, useUiStore, type Theme } from '@/store/uiStore'

const SHORTCUT_LABELS: Record<ShortcutId, string> = {
  save: 'Save file',
  run: 'Run code',
  toggleSidebar: 'Toggle side panel',
  togglePanel: 'Toggle bottom panel',
  toggleTheme: 'Switch theme',
}

/** Appearance and editor preferences. Applied immediately and remembered in this browser. */
export function SettingsPage() {
  const theme = useUiStore((s) => s.theme)
  const setTheme = useUiStore((s) => s.setTheme)
  const fontSize = useUiStore((s) => s.editorFontSize)
  const setFontSize = useUiStore((s) => s.setEditorFontSize)
  const wordWrap = useUiStore((s) => s.wordWrap)
  const setWordWrap = useUiStore((s) => s.setWordWrap)
  const minimap = useUiStore((s) => s.minimap)
  const setMinimap = useUiStore((s) => s.setMinimap)
  const resetSettings = useUiStore((s) => s.resetSettings)

  return (
    <AccountLayout title="Settings">
      <Section title="Appearance" description="The theme for the code editor and the rest of the app.">
        <div role="radiogroup" aria-label="Theme" className="flex gap-4 text-xs">
          {(['dark', 'light'] as Theme[]).map((value) => (
            <label key={value} className="flex items-center gap-2 capitalize">
              <input type="radio" name="theme" checked={theme === value} onChange={() => setTheme(value)} />
              {value}
            </label>
          ))}
        </div>
      </Section>

      <Section title="Editor" description="Changes apply to the code editor straight away.">
        <label className="block max-w-[12rem] space-y-1 text-xs font-medium">
          Font size
          <select className={FIELD} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))}>
            {EDITOR_FONT_SIZES.map((size) => (
              <option key={size} value={size}>
                {size} px{size === 14 ? ' (default)' : ''}
              </option>
            ))}
          </select>
        </label>
        <Toggle
          label="Wrap long lines"
          description="Lines wider than the editor continue on the next line instead of scrolling sideways."
          checked={wordWrap}
          onChange={setWordWrap}
        />
        <Toggle
          label="Show minimap"
          description="The small overview of the whole file on the right of the editor."
          checked={minimap}
          onChange={setMinimap}
        />
      </Section>

      <Section title="Keyboard shortcuts">
        <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 text-xs">
          {(Object.keys(SHORTCUTS) as ShortcutId[]).map((id) => (
            <div key={id} className="contents">
              <dt className="text-muted-foreground">{SHORTCUT_LABELS[id]}</dt>
              <dd>
                <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                  {formatShortcut(SHORTCUTS[id])}
                </kbd>
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      <div>
        <Button variant="outline" onClick={resetSettings}>
          <RotateCcw />
          Reset to defaults
        </Button>
      </div>
    </AccountLayout>
  )
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex items-start gap-3 text-xs">
      <input
        type="checkbox"
        className="mt-0.5 size-4 accent-[var(--primary)]"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="font-medium">{label}</span>
        <span className="block text-muted-foreground">{description}</span>
      </span>
    </label>
  )
}
