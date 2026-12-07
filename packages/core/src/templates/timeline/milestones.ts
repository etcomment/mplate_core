import type { Canvas } from '../../render/canvas.js'
import { polygonPath } from '../../svg/paths.js'
import { measureText } from '../../text/metrics.js'
import { tint } from '../shared.js'
import type { Item, TemplateDefinition } from '../types.js'
import { periodIndex, warnUnknownPeriod } from './periods.js'

const DEFAULT_MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
const DEFAULT_MONTHS_FR = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'] as const

const FRENCH_ONLY_TOKENS = new Set(['janv', 'janvier', 'fev', 'fevrier', 'mars', 'avr', 'avril', 'mai', 'juin', 'juil', 'juillet', 'aout', 'decembre'])

const FIXED_SIZING_VALUES = new Set(['fixed', 'uniform', 'equal', 'true', 'yes', 'oui', 'on'])

const MONTH_GROUPS: readonly (readonly string[])[] = [
  ['jan', 'january', 'janvier'],
  ['feb', 'fev', 'february', 'fevrier'],
  ['mar', 'march', 'mars'],
  ['apr', 'avr', 'april', 'avril'],
  ['may', 'mai'],
  ['jun', 'june', 'juin'],
  ['jul', 'july', 'juil', 'juillet'],
  ['aug', 'aou', 'august', 'aout'],
  ['sep', 'sept', 'september', 'septembre'],
  ['oct', 'october', 'octobre'],
  ['nov', 'november', 'novembre'],
  ['dec', 'december', 'decembre'],
]

const MONTH_INDEX = new Map<string, number>(
  MONTH_GROUPS.flatMap((names, index) => names.map((name) => [name, index] as const)),
)

function normalizeToken(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

function monthFromWords(words: string[]): number | undefined {
  for (const word of words) {
    const exact = MONTH_INDEX.get(word)
    if (exact !== undefined) return exact
    if (word.length >= 3) {
      const prefix = MONTH_INDEX.get(word.slice(0, 3))
      if (prefix !== undefined) return prefix
    }
  }
  return undefined
}

function inferPeriodLabel(rawDate: string | undefined): string | undefined {
  if (!rawDate) return undefined
  const trimmed = rawDate.trim()
  const iso = /^(\d{4}-\d{2})(?:-\d{2})?$/.exec(trimmed)
  if (iso) return iso[1]
  const dayMonth = /^\d{1,2}\s+([^\s\d/.-]+)/.exec(trimmed)
  if (dayMonth) return dayMonth[1]
  return trimmed
}

function isFrenchPreferred(items: Item[]): boolean {
  return items.some((item) => {
    if (!item.date) return false
    if (/[éèêàûôç]/i.test(item.date)) return true
    const normalized = normalizeToken(item.date)
    if (/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/.test(normalized)) return true
    return normalized.split(/[^a-z0-9]+/).some((word) => FRENCH_ONLY_TOKENS.has(word))
  })
}

function collectMilestonePeriods(declared: string[] | undefined, items: Item[]): string[] {
  if (declared && declared.length > 0) return declared
  const defaults = isFrenchPreferred(items) ? DEFAULT_MONTHS_FR : DEFAULT_MONTHS_EN
  const hasNonMonthDates = items.some((item) => item.date && monthFromDateText(normalizeToken(item.date)) === undefined)
  if (!hasNonMonthDates) return [...defaults]
  const seen: string[] = []
  for (const item of items) {
    const label = inferPeriodLabel(item.date)
    if (label && !/^\d+$/.test(label) && !seen.some((entry) => normalizeToken(entry) === normalizeToken(label))) {
      seen.push(label)
    }
  }
  return seen.length > 0 ? seen : [...defaults]
}

function monthFromDateText(normalized: string): number | undefined {
  const iso = /\b\d{4}-(\d{1,2})(?:-\d{1,2})?\b/.exec(normalized)
  if (iso) {
    const month = Number(iso[1]) - 1
    if (month >= 0 && month < 12) return month
  }
  const slash = /\b\d{1,2}\/(\d{1,2})(?:\/\d{2,4})?\b/.exec(normalized)
  if (slash) {
    const month = Number(slash[1]) - 1
    if (month >= 0 && month < 12) return month
  }
  return monthFromWords(normalized.split(/[^a-z0-9]+/).filter(Boolean))
}

function matchPeriodIndex(periods: string[], rawDate: string | undefined): number | undefined {
  const direct = periodIndex(periods, rawDate)
  if (direct !== undefined) return direct
  if (!rawDate) return undefined
  const normalizedDate = normalizeToken(rawDate)
  const exactNormalized = periods.findIndex((period) => normalizeToken(period) === normalizedDate)
  if (exactNormalized >= 0) return exactNormalized
  const dateMonth = monthFromDateText(normalizedDate)
  if (dateMonth !== undefined) {
    const monthMatch = periods.findIndex((period) => monthFromWords(normalizeToken(period).split(/[^a-z0-9]+/).filter(Boolean)) === dateMonth)
    if (monthMatch >= 0) return monthMatch
    const quarter = Math.floor(dateMonth / 3) + 1
    const quarterMatch = periods.findIndex((period) => new RegExp(`\\b[qt]${quarter}\\b`).test(normalizeToken(period)))
    if (quarterMatch >= 0) return quarterMatch
  }
  const tokens = normalizedDate.split(/[^a-z0-9]+/).filter((token) => token.length >= 2)
  return periods.findIndex((period) => {
    const periodWords = normalizeToken(period).split(/[^a-z0-9]+/).filter(Boolean)
    return tokens.some((token) => periodWords.some((word) => word === token || (token.length >= 3 && word.length >= 3 && (word.startsWith(token) || token.startsWith(word)))))
  })
}

function resolveMilestoneColor(canvas: Canvas, item: Item, column: number): string {
  if (item.hasExplicitColor) return item.color
  if (item.flags.includes('risk') || item.flags.includes('late')) return canvas.theme.colors.negative
  if (item.flags.includes('done')) return canvas.theme.colors.positive
  if (item.flags.includes('current')) return canvas.theme.accent(0)
  return canvas.theme.accent(column)
}

interface CardMetrics {
  height: number
  isDense: boolean
  padX: number
  padY: number
  accentWidth: number
  innerLeft: number
  innerWidth: number
  badgeWidth: number
  badgeHeight: number
  metaSize: number
  baseBadgeHeight: number
  iconSize: number
  iconX?: number
  dateOnOwnLine: boolean
  metaHeight: number
  titleY: number
  titleSize: number
  titleMinSize: number
  subtitleY: number
  subtitleSize: number
  subtitleMinSize: number
}

function measureCard(canvas: Canvas, item: Item, cardWidth: number): CardMetrics {
  const isDense = cardWidth < 96
  const isCompact = cardWidth < 145
  const padX = isDense ? 5 : isCompact ? 7 : 10
  const padY = isDense ? 5 : isCompact ? 6 : 8
  const accentOffset = isDense || isCompact ? 3 : 4
  const accentWidth = isDense || isCompact ? 3.5 : 5
  const innerLeft = padX + accentOffset
  const innerWidth = Math.max(20, cardWidth - innerLeft - padX)
  const metaSize = isDense ? 9 : isCompact ? 10 : 11
  const baseBadgeHeight = isDense ? 15 : isCompact ? 16 : 18
  const iconSize = isDense ? 12 : isCompact ? 13 : 14
  const iconSpace = item.icon ? iconSize + 4 : 0
  const maxBadgeWidth = Math.max(16, innerWidth - iconSpace)
  const badgePadX = isDense || isCompact ? 8 : 12
  const badgeWidth = item.label
    ? Math.min(maxBadgeWidth, Math.max(20, measureText(item.label, metaSize, 700) + badgePadX))
    : 0
  const labelBox = item.label
    ? canvas.measure({ text: item.label, x: 0, y: 0, width: Math.max(8, badgeWidth - 6), size: metaSize, minSize: 7, weight: 800 })
    : { width: 0, height: 0 }
  const badgeHeight = item.label ? Math.max(baseBadgeHeight, labelBox.height + 4) : baseBadgeHeight
  let cursor = badgeWidth > 0 ? badgeWidth + (isDense || isCompact ? 4 : 6) : 0
  const iconX = item.icon ? cursor + iconSize / 2 : undefined
  if (item.icon) cursor += iconSize + 4
  const dateWidth = item.date ? measureText(item.date, metaSize, 600) : 0
  const hasTopRow = Boolean(item.label || item.icon || item.date)
  const dateOnOwnLine = Boolean(item.date && (badgeWidth > 0 || item.icon) && (isDense || badgeHeight > baseBadgeHeight || innerWidth - cursor < dateWidth + 4))
  const dateRowHeight = isDense ? 13 : 14
  const metaHeight = hasTopRow ? (dateOnOwnLine ? badgeHeight + dateRowHeight + 2 : badgeHeight) + 3 : 0
  const titleSize = isDense ? 10 : isCompact ? 11.5 : 14
  const titleMinSize = isDense ? 8 : 9
  const subtitleSize = isDense ? 9.5 : isCompact ? 10.5 : 12
  const subtitleMinSize = isDense ? 8 : 9
  const titleBox = canvas.measure({ text: item.title, x: 0, y: 0, width: innerWidth, size: titleSize, minSize: titleMinSize, weight: 700, maxLines: 2 })
  const subtitleBox = item.subtitle ? canvas.measure({ text: item.subtitle, x: 0, y: 0, width: innerWidth, size: subtitleSize, minSize: subtitleMinSize }) : { width: 0, height: 0 }
  const subtitleGap = item.subtitle ? 2 : 0
  const titleY = padY + metaHeight
  const subtitleY = titleY + titleBox.height + subtitleGap
  return {
    height: Math.max(isDense ? 40 : 44, subtitleY + subtitleBox.height + padY),
    isDense,
    padX,
    padY,
    accentWidth,
    innerLeft,
    innerWidth,
    badgeWidth,
    badgeHeight,
    metaSize,
    baseBadgeHeight,
    iconSize,
    ...(iconX !== undefined ? { iconX } : {}),
    dateOnOwnLine,
    metaHeight,
    titleY,
    titleSize,
    titleMinSize,
    subtitleY,
    subtitleSize,
    subtitleMinSize,
  }
}

export const timelineMilestones: TemplateDefinition = {
  card: {
    id: 'timeline:milestones',
    family: 'timeline',
    style: 'milestones',
    isDefaultStyle: false,
    aliases: ['milestones', 'jalons', 'milestone-chart'],
    name: 'Milestone stack',
    description: 'Stacked milestone cards above a horizontal time axis with an upward Y arrow, like a histogram of deliverables per period. Defaults to all 12 months and supports uniform (`sizing fixed`) or adaptive (`sizing auto`) card heights.',
    useCases: ['milestone roadmap', 'delivery schedule by month', 'release train overview'],
    items: { min: 1, max: Infinity, recommended: [3, 12] },
    defaultWidth: 1600,
    elements: [{
      keyword: 'milestone',
      aliases: ['jalon', 'gate', 'deliverable', 'event'],
      description: 'One milestone card stacked in its period column (label: code, date: period/date, icon:, done/current/risk/late)',
      positional: ['title', 'subtitle'],
      flags: ['done', 'current', 'risk', 'late'],
    }],
    settings: [
      { keyword: 'sizing', description: 'Card height mode: fixed (all cards match the tallest card) or auto (each card fits its own text)', arguments: ['fixed|auto'] },
      { keyword: 'periods', description: 'Ordered X-axis time periods; defaults to the 12 months and keeps empty periods visible', arguments: ['period', '…'] },
      { keyword: 'y', description: 'Optional label along the vertical axis', arguments: ['label'] },
    ],
    example: `@timeline style:milestones "Delivery milestones"
  sizing fixed
  y "Milestones"
  milestone "Kick-off" "Steering alignment" label:"M1" date:"10 Jan" done icon:flag
  milestone "Architecture freeze" "Core specs signed" label:"M2" date:"24 Jan" done icon:shield-check
  milestone "Alpha build" "Internal demo" label:"M3" date:"12 Mar" current icon:cpu
  milestone "Security review" "External audit" label:"M4" date:"08 Apr" risk icon:lock
  milestone "Pilot launch" "First three sites" label:"M5" date:"22 Apr" icon:rocket
  milestone "Beta rollout" "Early adopters" label:"M6" date:"15 Jun" icon:users
  milestone "General availability" "Full rollout" label:"M7" date:"18 Sep" icon:sparkles`,
    tags: ['roadmap', 'milestones', 'histogram', 'schedule'],
  },
  render(canvas, input) {
    const items = input.items
    const periods = collectMilestonePeriods(input.settings.periods, items)
    const sizingValue = input.settings.sizing?.[0]?.trim().toLowerCase()
    const isFixedSize = sizingValue !== undefined && FIXED_SIZING_VALUES.has(sizingValue)
    const columns: { item: Item; metrics: CardMetrics }[][] = periods.map(() => [])
    const yLabel = input.settings.y?.join(' ')
    const axisX = canvas.left + (yLabel ? 28 : 14)
    const chartLeft = axisX + 10
    const chartRight = canvas.left + canvas.contentWidth - 14
    const gap = periods.length > 8 ? (canvas.contentWidth < 900 ? 4 : 6) : periods.length > 6 ? 10 : 14
    const cardWidth = Math.max(36, (chartRight - chartLeft - gap * (periods.length - 1)) / periods.length)
    for (const item of items) {
      const columnIndex = matchPeriodIndex(periods, item.date)
      if (columnIndex === undefined || columnIndex < 0) warnUnknownPeriod(canvas, item, item.date, periods)
      const safeIndex = columnIndex !== undefined && columnIndex >= 0 ? columnIndex : 0
      columns[safeIndex]!.push({ item, metrics: measureCard(canvas, item, cardWidth) })
    }
    if (isFixedSize) {
      const maxCardHeight = Math.max(40, ...columns.flat().map((entry) => entry.metrics.height))
      for (const column of columns) {
        for (const entry of column) entry.metrics.height = maxCardHeight
      }
    }
    const maxInColumn = Math.max(0, ...columns.map((column) => column.length))
    const cardGap = maxInColumn >= 8 ? 5 : periods.length > 8 ? 6 : 8
    const stackHeights = columns.map((column) => column.reduce((sum, entry) => sum + entry.metrics.height + cardGap, 0) - (column.length > 0 ? cardGap : 0))
    const maxStackHeight = Math.max(160, ...stackHeights)
    const topHeadroom = 34
    const axisGap = 10
    const axisY = canvas.top + topHeadroom + maxStackHeight + axisGap
    const axisTop = canvas.top + 8
    const axisEnd = canvas.left + canvas.contentWidth
    const lineColor = canvas.theme.colors.textMuted
    const currentColors = columns.map((column, columnIndex) => {
      const currentEntry = column.find((entry) => entry.item.flags.includes('current'))
      return currentEntry ? resolveMilestoneColor(canvas, currentEntry.item, columnIndex) : undefined
    })
    currentColors.forEach((currentColor, columnIndex) => {
      if (!currentColor) return
      const x = chartLeft + columnIndex * (cardWidth + gap)
      const centerX = x + cardWidth / 2
      canvas.rect({ x: x - 2, y: axisTop + 14, width: cardWidth + 4, height: axisY - axisTop - 14 }, { rx: 6, fill: tint(canvas, currentColor, 0.92) })
      canvas.line(centerX, axisTop + 16, centerX, axisY, { stroke: tint(canvas, currentColor, 0.5), 'stroke-width': 1.5, 'stroke-dasharray': '4 4' })
    })
    if (yLabel) canvas.verticalText(yLabel, canvas.left + 12, (axisTop + axisY) / 2, 13, lineColor, 700)
    canvas.line(axisX, axisY + 10, axisX, axisTop + 10, { stroke: lineColor, 'stroke-width': 2.5, 'stroke-linecap': 'round' })
    canvas.path(polygonPath([{ x: axisX, y: axisTop }, { x: axisX - 6, y: axisTop + 12 }, { x: axisX + 6, y: axisTop + 12 }]), { fill: lineColor })
    canvas.line(axisX - 10, axisY, axisEnd - 10, axisY, { stroke: lineColor, 'stroke-width': 2.5, 'stroke-linecap': 'round' })
    canvas.path(polygonPath([{ x: axisEnd, y: axisY }, { x: axisEnd - 12, y: axisY - 6 }, { x: axisEnd - 12, y: axisY + 6 }]), { fill: lineColor })
    const radius = Math.min(8, canvas.theme.shape.radius)
    const periodSize = periods.length > 8 ? 11 : 14
    columns.forEach((column, columnIndex) => {
      const x = chartLeft + columnIndex * (cardWidth + gap)
      const period = periods[columnIndex]!
      const currentColor = currentColors[columnIndex]
      if (currentColor) {
        const centerX = x + cardWidth / 2
        const pillWidth = Math.min(cardWidth, Math.max(34, measureText(period, periodSize, 700) + 16))
        canvas.circle(centerX, axisY, 4.5, { fill: currentColor, stroke: canvas.theme.colors.background, 'stroke-width': 2 })
        canvas.rect({ x: centerX - pillWidth / 2, y: axisY + 12, width: pillWidth, height: 22 }, { rx: 11, fill: currentColor })
        canvas.text({ text: period, x: centerX - pillWidth / 2, y: axisY + 12, width: pillWidth, height: 22, size: periodSize, minSize: 8, weight: 700, align: 'middle', valign: 'middle', maxLines: 1, color: canvas.theme.textOn(currentColor), font: 'heading', owner: 'periods' })
      } else {
        canvas.text({ text: period, x, y: axisY + 10, width: cardWidth, height: 28, size: periodSize, minSize: 8, weight: 700, align: 'middle', valign: 'middle', maxLines: 1, color: canvas.theme.colors.text, font: 'heading', owner: 'periods' })
      }
      let cursorBottom = axisY - axisGap
      column.forEach(({ item, metrics }) => {
        const cardTop = cursorBottom - metrics.height
        const color = resolveMilestoneColor(canvas, item, columnIndex)
        const isCurrent = item.flags.includes('current')
        const fill = tint(canvas, color, isCurrent ? 0.78 : 0.86)
        canvas.group(item.id, () => {
          canvas.rect({ x, y: cardTop, width: cardWidth, height: metrics.height }, { rx: radius, fill, stroke: isCurrent ? color : tint(canvas, color, 0.42), 'stroke-width': isCurrent ? 2.2 : 1.2 })
          canvas.rect({ x, y: cardTop, width: metrics.accentWidth, height: metrics.height }, { rx: 2, fill: color })
          const innerX = x + metrics.innerLeft
          const rowTop = cardTop + metrics.padY
          const iconCenterY = rowTop + metrics.baseBadgeHeight / 2
          if (item.label) {
            canvas.rect({ x: innerX, y: rowTop, width: metrics.badgeWidth, height: metrics.badgeHeight }, { rx: 4, fill: color })
            canvas.text({ text: item.label, x: innerX + 3, y: rowTop, width: Math.max(8, metrics.badgeWidth - 6), height: metrics.badgeHeight, size: metrics.metaSize, minSize: 7, weight: 800, align: 'middle', valign: 'middle', color: canvas.theme.textOn(color), font: 'heading' })
          }
          if (item.icon && metrics.iconX !== undefined) {
            canvas.icon(item.icon, innerX + metrics.iconX, iconCenterY, metrics.iconSize, canvas.theme.ink(color, fill))
          }
          if (item.date) {
            if (metrics.dateOnOwnLine) {
              canvas.text({ text: item.date, x: innerX, y: rowTop + metrics.badgeHeight + 2, width: metrics.innerWidth, height: metrics.isDense ? 13 : 14, size: metrics.metaSize, minSize: 7, weight: 600, maxLines: 1, color: canvas.theme.colors.textMuted })
            } else {
              const dateLeft = (metrics.iconX !== undefined ? metrics.iconX + metrics.iconSize / 2 + 4 : metrics.badgeWidth > 0 ? metrics.badgeWidth + 6 : 0)
              canvas.text({ text: item.date, x: innerX + dateLeft, y: rowTop, width: Math.max(10, metrics.innerWidth - dateLeft), height: metrics.badgeHeight, size: metrics.metaSize, minSize: 7, weight: 600, align: 'end', valign: 'middle', maxLines: 1, color: canvas.theme.colors.textMuted })
            }
          }
          canvas.text({ text: item.title, x: innerX, y: cardTop + metrics.titleY, width: metrics.innerWidth, size: metrics.titleSize, minSize: metrics.titleMinSize, weight: 700, maxLines: 2, font: 'heading' })
          if (item.subtitle) {
            canvas.text({ text: item.subtitle, x: innerX, y: cardTop + metrics.subtitleY, width: metrics.innerWidth, size: metrics.subtitleSize, minSize: metrics.subtitleMinSize, color: canvas.theme.colors.textMuted })
          }
        })
        cursorBottom = cardTop - cardGap
      })
      if (column.length >= 2) {
        const countY = cursorBottom + cardGap - 22
        canvas.text({ text: String(column.length), x, y: countY, width: cardWidth, height: 18, size: 12, minSize: 10, weight: 700, align: 'middle', maxLines: 1, color: lineColor, owner: `count-${columnIndex}` })
      }
    })
    canvas.extendHeight(axisY + 42)
  },
}
