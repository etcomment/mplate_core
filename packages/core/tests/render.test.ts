import { describe, expect, it } from 'vitest'
import { render } from '../src/render/render.js'
import { validate } from '../src/validate.js'

describe('render', () => {
  it('produces a standalone SVG with stable element ids', () => {
    const result = render('@process "Plan"\n  step "A"\n  step "B"')
    expect(result.ok).toBe(true)
    expect(result.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(result.svg).toContain('data-mplate-id="step-0"')
    expect(result.svg).toContain('data-mplate-id="step-1"')
    expect(result.svg).toContain('<title>Plan</title>')
  })

  it('maps legacy numbered headers to named styles', () => {
    expect(render('@brain2\n  node "A"').template?.id).toBe('brain:arc')
    expect(render('@brain\n  node "A"').template?.id).toBe('brain:spokes')
    expect(render('@brain style:arc\n  node "A"').template?.id).toBe('brain:arc')
  })

  it('suggests the closest family or style', () => {
    const family = render('@proces\n  step "A"')
    expect(family.ok).toBe(false)
    expect(family.diagnostics[0]!.hint).toContain('@process')
    const style = render('@process style:chevron\n  step "A"')
    expect(style.diagnostics[0]!.hint).toContain('style:chevrons')
  })

  it('rejects unknown keywords with the allowed list', () => {
    const result = render('@funnel\n  stepp "A"')
    expect(result.ok).toBe(false)
    expect(result.diagnostics[0]!.hint).toContain('level')
  })

  it('applies theme directives and explicit colours', () => {
    const result = render('@cards\n  theme dark palette:"#ff0000,#00ff00"\n  card "A"\n  card "B" #0000ff')
    expect(result.svg).toContain('data-mplate-theme="dark"')
    expect(result.svg).toContain('#ff0000')
    expect(result.svg).toContain('#0000ff')
    expect(result.svg).not.toContain('#00ff00')
  })

  it('truncates beyond the maximum with a warning', () => {
    const lines = Array.from({ length: 12 }, (_, index) => `  layer "L${index}"`).join('\n')
    const result = render(`@pyramid\n${lines}`)
    expect(result.ok).toBe(true)
    expect(result.diagnostics.some((diagnostic) => diagnostic.message.includes('up to 8'))).toBe(true)
  })

  it('warns about unknown icons and attributes but still renders', () => {
    const result = render('@cards\n  card "A" icon:unicorn wobble:3')
    expect(result.ok).toBe(true)
    expect(result.diagnostics.map((diagnostic) => diagnostic.message)).toEqual(['Unknown icon "unicorn"', 'Unknown attribute "wobble" on card'])
  })

  it('accepts camelCase and alias icon names', () => {
    const result = render('@cards\n  card "A" icon:arrowUp\n  card "B" icon:people')
    expect(result.diagnostics).toEqual([])
    expect(result.svg).toContain('data-icon="arrow-up"')
    expect(result.svg).toContain('data-icon="users"')
  })

  it('escapes XML special characters', () => {
    const result = render('@cards "R&D <2027>"\n  card "Tom & Jerry"')
    expect(result.svg).toContain('R&amp;D &lt;2027&gt;')
    expect(result.svg).toContain('Tom &amp; Jerry')
  })

  it('can omit the background', () => {
    expect(render('@cards background:none\n  card "A"').svg).not.toMatch(/<rect width="1200"/)
  })

  it('renders multi-line descriptions on kpi:tiles alongside a progress bar without truncating', () => {
    const result = render('@kpi "Q3"\n  metric "Roadmap" "72%" pct:72 sub:"Line 1\\nLine 2\\nLine 3\\nLine 4\\nLine 5"')
    expect(result.ok).toBe(true)
    expect(result.diagnostics).toEqual([])
    for (let index = 1; index <= 5; index++) expect(result.svg).toContain(`Line ${index}`)
  })

  it('renders multi-line descriptions on kpi:gauges without truncating', () => {
    const result = render('@kpi style:gauges "Health"\n  gauge "Scope" "First\\nSecond\\nThird\\nFourth" pct:72')
    expect(result.ok).toBe(true)
    expect(result.diagnostics).toEqual([])
    for (const word of ['First', 'Second', 'Third', 'Fourth']) expect(result.svg).toContain(word)
  })

  it('grows and shrinks dynamically for 8-line descriptions on kpi:tiles and cards:grid', () => {
    const eightLines = Array.from({ length: 8 }, (_, index) => `Row ${index + 1}`).join('\\n')
    const kpiLong = render(`@kpi\n  metric "Roadmap" "72%" pct:72 sub:"${eightLines}"`)
    const kpiShort = render('@kpi\n  metric "Roadmap" "72%" pct:72 sub:"Row 1"')
    expect(kpiLong.diagnostics).toEqual([])
    for (let index = 1; index <= 8; index++) expect(kpiLong.svg).toContain(`Row ${index}`)
    expect(kpiLong.height).toBeGreaterThan(kpiShort.height + 60)

    const cardsLong = render(`@cards\n  card "Pillar" "${eightLines}"`)
    const cardsShort = render('@cards\n  card "Pillar" "Row 1"')
    expect(cardsLong.diagnostics).toEqual([])
    for (let index = 1; index <= 8; index++) expect(cardsLong.svg).toContain(`Row ${index}`)
    expect(cardsLong.height).toBeGreaterThan(cardsShort.height + 60)
  })

  it('emits elastic connector metadata on connected templates', () => {
    for (const dsl of [
      '@brain style:spokes\n  center "Core"\n  node "A"\n  node "B"',
      '@brain style:arc\n  center "Core"\n  node "A"\n  node "B"',
      '@org\n  unit "CEO"\n    unit "VP"\n      unit "Lead"',
      '@process style:steps\n  step "A"\n  step "B"',
      '@process style:vertical\n  step "A"\n  step "B"',
      '@timeline style:vertical\n  milestone "A"\n  milestone "B"',
    ]) {
      const result = render(dsl)
      expect(result.ok).toBe(true)
      expect(result.svg).toContain('data-mplate-connector=')
      expect(result.svg).toContain('data-mplate-to=')
    }
  })

  it('stacks timeline:milestones by smart date matching and renders codes, icons, status colours and empty periods', () => {
    const result = render(`@timeline style:milestones "Release train"
  periods "Janvier" "Février" "Mars" "Q2"
  y "Jalons"
  milestone "Cadrage" "Atelier" label:"J1" date:"15 Jan" done icon:flag
  milestone "Gel specs" label:"J2" date:"2027-01-28" current icon:lock
  milestone "Recette" label:"J3" date:"12/03" risk #123456
  milestone "Go live" label:"J4" date:"18 Avr" late icon:rocket`)
    expect(result.ok).toBe(true)
    expect(result.diagnostics).toEqual([])
    expect(result.template?.id).toBe('timeline:milestones')
    for (const expected of ['Janvier', 'Février', 'Mars', 'Q2', 'J1', 'J2', 'J3', 'J4', '15 Jan', '2027-01-28', '12/03', '18 Avr', 'Jalons', '#123456', 'data-icon="flag"', 'data-icon="lock"', 'data-icon="rocket"']) {
      expect(result.svg).toContain(expected)
    }
    const j1 = result.layout.textBoxes.find((box) => box.text === 'J1')!
    const j2 = result.layout.textBoxes.find((box) => box.text === 'J2')!
    const j3 = result.layout.textBoxes.find((box) => box.text === 'J3')!
    const j4 = result.layout.textBoxes.find((box) => box.text === 'J4')!
    expect(Math.abs(j1.x - j2.x)).toBeLessThan(1)
    expect(j2.y).toBeLessThan(j1.y)
    expect(j3.x).toBeGreaterThan(j1.x + 200)
    expect(j4.x).toBeGreaterThan(j3.x + 100)
  })

  it('defaults timeline:milestones to 12 months and equalises heights with sizing fixed', () => {
    const defaultMonths = render(`@timeline style:milestones
  milestone "Kick-off" label:"M1" date:"10 Jan"
  milestone "Go live" label:"M2" date:"15 Dec"`)
    expect(defaultMonths.ok).toBe(true)
    expect(defaultMonths.diagnostics).toEqual([])
    for (const month of ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']) {
      expect(defaultMonths.svg).toContain(`>${month}<`)
    }

    const bodyRectHeights = (svg: string): string[] => {
      const matches = [...svg.matchAll(/data-mplate-id="milestone-\d+">\s*<rect[^>]*\bheight="([^"]+)"/g)]
      return matches.map((match) => match[1]!)
    }

    const baseItems = `milestone "Short" label:"M1" date:"10 Jan"
  milestone "Detailed deliverable" "First line\\nSecond line\\nThird line" label:"M2" date:"12 Mar"`
    const fixedHeights = bodyRectHeights(render(`@timeline style:milestones\n  sizing fixed\n  ${baseItems}`).svg)
    const autoHeights = bodyRectHeights(render(`@timeline style:milestones\n  sizing auto\n  ${baseItems}`).svg)
    expect(fixedHeights).toHaveLength(2)
    expect(fixedHeights[0]).toBe(fixedHeights[1])
    expect(Number(autoHeights[1])).toBeGreaterThan(Number(autoHeights[0]))

    const frenchBySlashDate = render(`@jalons
  jalon "Cadrage" label:"J1" date:"15/06"`)
    expect(frenchBySlashDate.ok).toBe(true)
    for (const month of ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc']) {
      expect(frenchBySlashDate.svg).toContain(`>${month}<`)
    }

    const autoFrench = render(`@timeline style:milestones
  milestone "Recette" label:"J2" date:"12 Avr" current`)
    expect(autoFrench.ok).toBe(true)
    expect(autoFrench.svg).toContain('>Fév<')
    expect(autoFrench.svg).toContain('>Août<')
    expect(autoFrench.svg).toContain('stroke-width="2.2"')
    expect(autoFrench.svg).toContain('stroke-dasharray="4 4"')

    const longLabel = render(`@timeline style:milestones
  milestone "Long code check" label:"LOT1-ARCH-2027-V2" date:"10 Jan" icon:flag`)
    expect(longLabel.ok).toBe(true)
    expect(longLabel.diagnostics).toEqual([])
    expect(longLabel.svg.replace(/<[^>]+>/g, '').replace(/\s+/g, '')).toContain('LOT1-ARCH-2027-V2')
    expect(longLabel.layout.textBoxes.find((box) => box.text === 'LOT1-ARCH-2027-V2')?.isTruncated).toBe(false)
    expect(longLabel.svg).not.toContain('…')

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    const eightyMilestones = Array.from({ length: 80 }, (_, index) => `  milestone "Item ${index + 1}" label:"J${index + 1}" date:"10 ${months[index % 12]}"`).join('\n')
    const largeRender = render(`@timeline style:milestones\n${eightyMilestones}`)
    expect(largeRender.ok).toBe(true)
    expect(largeRender.diagnostics).toEqual([])
    expect(largeRender.svg).toContain('data-mplate-id="milestone-0"')
    expect(largeRender.svg).toContain('data-mplate-id="milestone-79"')
  })
})

describe('validate', () => {
  it('reports validity and the element count', () => {
    expect(validate('@process\n  step "A"\n  step "B"')).toMatchObject({ isValid: true, template: 'process:chevrons', elementCount: 2 })
    expect(validate('@process').isValid).toBe(false)
  })
})

describe('layout checks', () => {
  it('detects overlapping boxes, so the template tests are meaningful', async () => {
    const { boxesOverlap } = await import('../src/svg/paths.js')
    expect(boxesOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 })).toBe(true)
    expect(boxesOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 10, height: 10 })).toBe(false)
  })
})
