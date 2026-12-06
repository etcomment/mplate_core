import { useMemo, useState } from 'react'
import { listIcons } from '@mplate/core'
import { useTemplateStore, type Rect } from '../../templates/store'
import { useDiagramStore } from '../../store/diagramStore'
import { NumberInput } from '../../ui/Input'
import { ColorField } from './ColorField'
import { fieldStyles } from './fieldStyles'
import { INK_COLOR, theme } from '../../lib/theme'
import { TEMPLATE_ICONS } from '../../icons/registry'
import { readElementFields } from '../../templates/elementFields'
import { rewriteElementColor, rewriteElementLine, toggleElementFlag, type EditableField } from '../../templates/dslLines'
import { boundingRect, isTopLevelId } from '../../templates/geometry'

const EXCLUSIVE_FLAG_GROUPS: readonly (readonly string[])[] = [
  ['done', 'current', 'risk', 'late'],
  ['good', 'bad'],
  ['yes', 'pro', 'plus', 'no', 'con', 'minus'],
]

function exclusiveGroupFor(flag: string, availableFlags: readonly string[]): string[] {
  const lower = flag.toLowerCase()
  const group = EXCLUSIVE_FLAG_GROUPS.find((entry) => entry.includes(lower))
  if (!group) return []
  return group.filter((entry) => entry !== lower && availableFlags.includes(entry))
}

const FIELD_LABELS: Record<EditableField, string> = {
  title: 'Titre / Texte',
  subtitle: 'Sous-titre / Description',
  value: 'Valeur (val:)',
  delta: 'Variation (delta)',
  date: 'Date / Période',
  percent: 'Pourcentage (pct:)',
  from: 'Début (from:)',
  to: 'Fin (to:)',
  label: 'Badge / Étiquette',
  icon: 'Icône (icon:)',
}

const INPUT_PLACEHOLDERS: Partial<Record<EditableField, string>> = {
  value: 'Ex : €4,2 M',
  delta: 'Ex : +18%',
  date: 'Ex : Q1 2027',
  percent: 'Ex : 72',
  from: 'Ex : Jan',
  to: 'Ex : Mar',
  label: 'Ex : 01',
  icon: 'Ex : rocket, users, shield-check',
}

function IconField({ value, placeholder, onChange }: { value: string; placeholder: string; onChange: (next: string) => void }) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const icons = useMemo(() => listIcons(), [])
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    const matches = query ? icons.filter(id => id.includes(query) || id.replace(/-/g, ' ').includes(query)) : icons
    return matches.slice(0, 72)
  }, [icons, search])
  const CurrentIcon = value.trim() ? TEMPLATE_ICONS[value.trim()] : undefined

  return (
    <div>
      <div style={styles.iconRow}>
        <div style={styles.iconPreview} title={value || 'Aucune icône'}>
          {CurrentIcon ? <CurrentIcon size={16} color={INK_COLOR} /> : <span style={styles.iconEmpty}>—</span>}
        </div>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          style={{ ...fieldStyles.textInput, flex: 1 }}
        />
        {value ? (
          <button type="button" onClick={() => onChange('')} style={styles.iconActionButton} title="Retirer l'icône">
            ×
          </button>
        ) : null}
        <button type="button" onClick={() => setIsOpen(open => !open)} style={styles.iconActionButton}>
          {isOpen ? 'Fermer' : 'Choisir'}
        </button>
      </div>
      {isOpen ? (
        <div style={styles.iconPicker}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher une icône..."
            style={{ ...fieldStyles.textInput, marginBottom: theme.spacing.xs }}
          />
          <div style={styles.iconGrid}>
            {filtered.map(iconId => {
              const Icon = TEMPLATE_ICONS[iconId]
              if (!Icon) return null
              const isSelected = value.trim() === iconId
              return (
                <button
                  key={iconId}
                  type="button"
                  title={iconId}
                  onClick={() => {
                    onChange(iconId)
                    setIsOpen(false)
                  }}
                  style={{
                    ...styles.iconChoice,
                    ...(isSelected ? styles.iconChoiceActive : {}),
                  }}
                >
                  <Icon size={16} color={INK_COLOR} />
                </button>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function TemplateElementProperties() {
  const activeTemplate = useTemplateStore(s => s.activeTemplate)
  const selectedIds = useTemplateStore(s => s.selectedTemplateElementIds)
  const selectedShapeIds = useDiagramStore(s => s.selectedShapeIds)
  const templateColors = useTemplateStore(s => s.templateElementColors)
  const templateStrokeColors = useTemplateStore(s => s.templateStrokeColors)
  const templateStrokeWidths = useTemplateStore(s => s.templateStrokeWidths)
  const templateElementPositions = useTemplateStore(s => s.templateElementPositions)
  const naturalRects = useTemplateStore(s => s.naturalElementRects)
  const templateElementRotations = useTemplateStore(s => s.templateElementRotations)
  const dslText = useTemplateStore(s => s.dslText)
  const result = useTemplateStore(s => s.result)

  const updateTemplateColor = useTemplateStore(s => s.updateTemplateColor)
  const updateTemplateStrokeColor = useTemplateStore(s => s.updateTemplateStrokeColor)
  const updateTemplateStrokeWidth = useTemplateStore(s => s.updateTemplateStrokeWidth)
  const setDslText = useTemplateStore(s => s.setDslText)
  const moveTemplateElement = useTemplateStore(s => s.moveTemplateElement)
  const resizeTemplateElement = useTemplateStore(s => s.resizeTemplateElement)
  const rotateTemplateElement = useTemplateStore(s => s.rotateTemplateElement)
  const resetTemplateElements = useTemplateStore(s => s.resetTemplateElements)

  if (!activeTemplate || selectedIds.size === 0 || selectedShapeIds.size > 0) return null

  const elements = [...selectedIds]
  const primaryId = elements[0]!
  const isMulti = elements.length > 1
  const info = result?.elements.find(element => element.id === primaryId)
  const geometryIds = elements.filter(id => isTopLevelId(id, naturalRects))
  const rectOf = (id: string): Rect => templateElementPositions[id] ?? naturalRects[id] ?? { x: 0, y: 0, width: 100, height: 100 }
  const groupPos = boundingRect(geometryIds.map(rectOf)) ?? { x: 0, y: 0, width: 0, height: 0 }
  const primaryRot = templateElementRotations[geometryIds[0] ?? primaryId] ?? 0
  const primaryStroke = templateStrokeColors[primaryId] ?? ''
  const primaryStrokeWidth = templateStrokeWidths[primaryId] ?? (primaryStroke && primaryStroke !== 'transparent' && primaryStroke !== 'none' ? 2 : 0)
  const fields = info ? readElementFields(dslText, info.line, result?.card) : undefined
  const primaryFill = (fields?.color || templateColors[primaryId]) ?? ''

  const handleFieldChange = (field: EditableField, value: string) => {
    if (!info || !fields) return
    const edit = { line: info.line, field, value, positional: fields.spec?.positional ?? ['title', 'subtitle'] }
    setDslText(rewriteElementLine(dslText, fields.spec?.flags ? { ...edit, flags: fields.spec.flags } : edit))
  }

  const handleColorChange = (color: string) => {
    let nextDsl = dslText
    for (const id of elements) {
      const elementInfo = result?.elements.find(element => element.id === id)
      if (elementInfo) {
        nextDsl = rewriteElementColor(nextDsl, elementInfo.line, color)
        if (templateColors[id] !== undefined) updateTemplateColor(id, 'transparent')
      } else {
        updateTemplateColor(id, color)
      }
    }
    if (nextDsl !== dslText) setDslText(nextDsl)
  }

  const rotateSelection = (targetRot: number) => {
    if (geometryIds.length <= 1) {
      geometryIds.forEach(id => rotateTemplateElement(id, targetRot))
      return
    }
    const centerX = groupPos.x + groupPos.width / 2
    const centerY = groupPos.y + groupPos.height / 2
    const deltaAngle = targetRot - primaryRot
    const rad = (deltaAngle * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    geometryIds.forEach(id => {
      const pos = rectOf(id)
      const relX = pos.x + pos.width / 2 - centerX
      const relY = pos.y + pos.height / 2 - centerY
      moveTemplateElement(id, { x: centerX + (relX * cos - relY * sin) - pos.width / 2, y: centerY + (relX * sin + relY * cos) - pos.height / 2 })
      let newRot = ((templateElementRotations[id] ?? 0) + deltaAngle) % 360
      if (newRot < 0) newRot += 360
      rotateTemplateElement(id, Math.round(newRot))
    })
  }

  return (
    <>
      <div style={fieldStyles.section}>
        <span style={styles.elementName}>
          {isMulti ? `${elements.length} éléments sélectionnés` : info ? `${info.keyword} « ${info.title} »` : primaryId}
        </span>
        {!isMulti && info ? <span style={styles.elementMeta}>{primaryId} · ligne {info.line}</span> : null}
      </div>

      {!isMulti && fields && fields.editable.map(field => (
        <div key={field} style={fieldStyles.section}>
          <label style={fieldStyles.sectionLabel}>{FIELD_LABELS[field]}</label>
          {field === 'icon' ? (
            <IconField
              value={fields.icon}
              placeholder={INPUT_PLACEHOLDERS.icon ?? ''}
              onChange={(next) => handleFieldChange('icon', next)}
            />
          ) : field === 'title' || field === 'subtitle' ? (
            <textarea
              value={fields[field]}
              onChange={(e) => handleFieldChange(field, e.target.value)}
              placeholder={field === 'title' ? 'Titre...' : 'Description...'}
              style={fieldStyles.textarea}
              rows={field === 'title' ? 2 : 4}
            />
          ) : (
            <input
              type="text"
              value={fields[field]}
              onChange={(e) => handleFieldChange(field, e.target.value)}
              placeholder={INPUT_PLACEHOLDERS[field] ?? ''}
              style={fieldStyles.textInput}
            />
          )}
        </div>
      ))}

      {geometryIds.length > 0 ? (
        <div style={fieldStyles.section}>
          <label style={fieldStyles.sectionLabel}>Géométrie</label>
          <div style={styles.geometryGrid}>
            <NumberInput
              label="X (px)"
              value={Math.round(groupPos.x)}
              onChange={(newX) => {
                const dx = newX - groupPos.x
                geometryIds.forEach(id => {
                  const current = rectOf(id)
                  moveTemplateElement(id, { x: current.x + dx, y: current.y })
                })
              }}
            />
            <NumberInput
              label="Y (px)"
              value={Math.round(groupPos.y)}
              onChange={(newY) => {
                const dy = newY - groupPos.y
                geometryIds.forEach(id => {
                  const current = rectOf(id)
                  moveTemplateElement(id, { x: current.x, y: current.y + dy })
                })
              }}
            />
            <NumberInput
              label="Largeur (px)"
              value={Math.round(groupPos.width)}
              min={10}
              onChange={(newW) => {
                if (groupPos.width <= 0) return
                const scaleX = newW / groupPos.width
                geometryIds.forEach(id => {
                  const current = rectOf(id)
                  moveTemplateElement(id, { x: groupPos.x + (current.x - groupPos.x) * scaleX, y: current.y })
                  resizeTemplateElement(id, { width: current.width * scaleX, height: current.height })
                })
              }}
            />
            <NumberInput
              label="Hauteur (px)"
              value={Math.round(groupPos.height)}
              min={10}
              onChange={(newH) => {
                if (groupPos.height <= 0) return
                const scaleY = newH / groupPos.height
                geometryIds.forEach(id => {
                  const current = rectOf(id)
                  moveTemplateElement(id, { x: current.x, y: groupPos.y + (current.y - groupPos.y) * scaleY })
                  resizeTemplateElement(id, { width: current.width, height: current.height * scaleY })
                })
              }}
            />
          </div>

          <label style={{ ...fieldStyles.sectionLabel, marginTop: theme.spacing.xs }}>Rotation</label>
          <div style={styles.rangeRow}>
            <input
              type="range"
              min={0}
              max={360}
              step={1}
              value={primaryRot}
              onChange={(e) => rotateSelection(Number(e.target.value))}
              style={fieldStyles.range}
            />
            <span style={fieldStyles.rangeValue}>{primaryRot}°</span>
          </div>
        </div>
      ) : (
        <div style={{ ...fieldStyles.section, ...styles.hint }}>Cet élément suit son parent : déplacez le parent pour le déplacer.</div>
      )}

      {!isMulti && info && fields?.spec?.flags && fields.spec.flags.length > 0 ? (
        <div style={fieldStyles.section}>
          <label style={fieldStyles.sectionLabel}>Balises / Statuts</label>
          <div style={styles.flagsRow}>
            {fields.spec.flags.map(flag => {
              const isActive = fields.flags.includes(flag.toLowerCase())
              return (
                <button
                  key={flag}
                  type="button"
                  onClick={() => setDslText(toggleElementFlag(dslText, info.line, flag, exclusiveGroupFor(flag, fields.spec?.flags ?? [])))}
                  style={{
                    ...styles.flagPill,
                    ...(isActive ? styles.flagPillActive : {}),
                  }}
                >
                  {flag}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      <ColorField
        label="Remplissage (Fill)"
        value={primaryFill}
        onChange={handleColorChange}
      />

      <div style={fieldStyles.section}>
        <ColorField
          label="Contour (Stroke)"
          value={primaryStroke}
          onChange={(c) => {
            elements.forEach(id => {
              updateTemplateStrokeColor(id, c)
              if (c && c !== 'transparent' && c !== 'none') {
                if ((templateStrokeWidths[id] ?? 0) <= 0) updateTemplateStrokeWidth(id, 2)
              } else {
                updateTemplateStrokeWidth(id, 0)
              }
            })
          }}
        />
        <label style={fieldStyles.sectionLabel}>Épaisseur de contour</label>
        <div style={styles.rangeRow}>
          <input
            type="range"
            min={0}
            max={10}
            step={0.5}
            value={primaryStrokeWidth}
            onChange={(e) => elements.forEach(id => updateTemplateStrokeWidth(id, Number(e.target.value)))}
            style={fieldStyles.range}
          />
          <span style={fieldStyles.rangeValue}>{primaryStrokeWidth}px</span>
        </div>
      </div>

      <button style={styles.resetButton} onClick={() => resetTemplateElements(elements)}>
        Réinitialiser {isMulti ? 'ces éléments' : 'cet élément'}
      </button>
    </>
  )
}

const styles: Record<string, React.CSSProperties> = {
  elementName: {
    display: 'block',
    fontSize: theme.font.sizeSm,
    fontWeight: theme.font.weightSemibold,
    color: theme.color.textPrimary,
  },
  elementMeta: {
    display: 'block',
    marginTop: 2,
    fontFamily: theme.font.mono,
    fontSize: 10,
    color: theme.color.textSecondary,
  },
  hint: {
    fontSize: theme.font.sizeXs,
    color: theme.color.textSecondary,
    fontStyle: 'italic',
  },
  geometryGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: theme.spacing.xs,
    marginBottom: theme.spacing.xs,
  },
  rangeRow: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  resetButton: {
    width: '100%',
    padding: theme.spacing.sm,
    borderRadius: theme.radius.sm,
    fontSize: theme.font.sizeXs,
    fontWeight: theme.font.weightSemibold,
    cursor: 'pointer',
    border: `1px solid ${theme.color.border}`,
    background: theme.color.bgSurfaceHover,
    color: theme.color.textSecondary,
  },
  iconRow: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  iconPreview: {
    width: 28,
    height: 28,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: `1px solid ${theme.color.border}`,
    borderRadius: theme.radius.sm,
    background: theme.color.bgPanel,
    flexShrink: 0,
  },
  iconEmpty: {
    fontSize: theme.font.sizeXs,
    color: theme.color.textSecondary,
  },
  iconActionButton: {
    padding: `${theme.spacing.xs} ${theme.spacing.sm}`,
    border: `1px solid ${theme.color.border}`,
    borderRadius: theme.radius.sm,
    background: theme.color.bgPanel,
    color: theme.color.textPrimary,
    fontSize: theme.font.sizeXs,
    cursor: 'pointer',
    flexShrink: 0,
  },
  iconPicker: {
    marginTop: theme.spacing.xs,
    padding: theme.spacing.xs,
    border: `1px solid ${theme.color.border}`,
    borderRadius: theme.radius.sm,
    background: theme.color.bgCanvas,
  },
  iconGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(6, 1fr)',
    gap: 4,
    maxHeight: 156,
    overflowY: 'auto',
  },
  iconChoice: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 5,
    border: `1px solid ${theme.color.border}`,
    borderRadius: theme.radius.sm,
    background: theme.color.bgPanel,
    cursor: 'pointer',
  },
  iconChoiceActive: {
    borderColor: theme.color.accent,
    background: theme.color.bgSurfaceHover,
  },
  flagsRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  flagPill: {
    padding: `3px ${theme.spacing.sm}`,
    border: `1px solid ${theme.color.border}`,
    borderRadius: 12,
    background: theme.color.bgPanel,
    color: theme.color.textSecondary,
    fontSize: theme.font.sizeXs,
    fontFamily: theme.font.mono,
    cursor: 'pointer',
  },
  flagPillActive: {
    background: theme.color.accent,
    color: theme.color.textOnPrimary,
    borderColor: theme.color.accent,
    fontWeight: theme.font.weightSemibold,
  },
}
