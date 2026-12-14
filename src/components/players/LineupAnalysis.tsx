import { useMemo, useState } from 'react'
import { Activity, Shield, Users, X, RotateCcw, CheckCircle2, Info } from 'lucide-react'
import type { TeamRecord, TeamPlayer } from '../teams/Teams'
import './LineupAnalysis.css'

const STORAGE_KEY = 'te-tools.teams'
const FIELD_SKILLS = ['tackling','marking','positioning','heading','bravery','passing','dribbling','crossing','shooting','finishing','fitness','strength','aggression','speed','creativity']
const GK_SKILLS = ['reflexes','agility','anticipation','rushingOut','communication','throwing','kicking','punching','aerialReach','concentration','fitness','strength','aggression','speed','creativity']
const SKILL_POSITIONS: Record<string, number[]> = {
  DL:[1,1,1,0,1,0,0,1,0,0,1,0,1,1,0], DC:[1,1,1,1,1,0,0,0,0,0,1,1,1,0,0], DR:[1,1,1,0,1,0,0,1,0,0,1,0,1,1,0],
  DMC:[1,1,1,1,1,1,0,0,0,0,1,1,1,0,1], ML:[0,0,1,0,0,1,1,1,0,0,1,0,0,1,1], MC:[1,1,1,0,1,1,1,0,1,0,1,0,0,1,1],
  MR:[0,0,1,0,0,1,1,1,0,0,1,0,0,1,1], AML:[0,0,0,0,0,1,1,1,1,1,1,0,0,1,1], AMC:[0,0,0,1,0,1,1,0,1,1,1,0,0,1,1],
  AMR:[0,0,0,0,0,1,1,1,1,1,1,0,0,1,1], ST:[0,0,1,1,0,1,1,0,1,1,0,1,0,1,1]
}
const FIELD_LAYOUT = [
  [null,'DL',null,'ML','AML',null],
  [null,'DC1','DMC1','MC1','AMC1','ST1'],
  ['GK','DC2','DMC2','MC2','AMC2','ST2'],
  [null,'DC3','DMC3','MC3','AMC3','ST3'],
  [null,'DR',null,'MR','AMR',null],
] as const
const DEFENSE = ['GK','DL','DC1','DC2','DC3','DR','DMC1','DMC2','DMC3']
const MIDFIELD = ['DMC1','DMC2','DMC3','ML','MC1','MC2','MC3','MR','AML','AMC1','AMC2','AMC3','AMR']
const ATTACK = ['AML','AMC1','AMC2','AMC3','AMR','ST1','ST2','ST3']
export type Lineup = Record<string, TeamPlayer | null>

function getStoredTeam(team: TeamRecord): TeamRecord {
  try {
    const teams = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return teams.find((item: TeamRecord) => String(item.id) === String(team.id)) || team
  } catch { return team }
}
function saveLineup(teamId: string | number, lineup: Lineup) {
  try {
    const teams = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    localStorage.setItem(STORAGE_KEY, JSON.stringify(teams.map((item: TeamRecord) =>
      String(item.id) === String(teamId) ? { ...item, lineup, updatedAt: new Date().toISOString() } : item
    )))
  } catch { /* Keep the current workspace usable if local storage is unavailable. */ }
}
function basePosition(position: string) { return position.replace(/[0-9]/g, '') }
function getPlayerOverall(player: TeamPlayer) {
  const keys = player.position1 === 'GK' ? GK_SKILLS : FIELD_SKILLS
  const total = keys.reduce((sum, key) => sum + (Number(player.skills?.[key]) || 0), 0)
  return Math.floor((total / 15) * 10) / 10
}
function average(values: number[]) { return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0 }
export function getWhiteOverall(player: TeamPlayer) {
  const skills = player.position1 === 'GK' ? GK_SKILLS : FIELD_SKILLS
  const selected = new Set<string>()
  if (player.position1 === 'GK') {
    GK_SKILLS.slice(0, 11).forEach((key) => selected.add(key))
  } else {
    ;[player.position1, player.position2, player.position3].forEach((position) => {
      const flags = SKILL_POSITIONS[String(position || '---')]
      if (flags) flags.forEach((flag, index) => { if (flag) selected.add(FIELD_SKILLS[index]) })
    })
  }
  const values = skills.filter((key) => selected.has(key)).map((key) => Number(player.skills?.[key]) || 0)
  return values.length ? Number(average(values).toFixed(1)) : 0
}
export function calculateBalance(lineup: Lineup) {
  const getValues = (positions: readonly string[]) => positions.flatMap((position) => {
    const player = lineup[position]
    return player ? [getPlayerOverall(player)] : []
  })
  const defense = getValues(DEFENSE), midfield = getValues(MIDFIELD), attack = getValues(ATTACK)
  const all = Object.values(lineup).filter((player): player is TeamPlayer => Boolean(player)).map(getPlayerOverall)
  const overall = average(all), attackAvg = average(attack), midfieldAvg = average(midfield), defenseAvg = average(defense)
  const deviation = (values: number[]) => {
    if (!values.length) return 0
    const mean = average(values)
    return Math.sqrt(average(values.map((value) => (value - mean) ** 2)))
  }
  const sectorDeviation = (values: number[], sectorAvg: number) => deviation([...values, sectorAvg, overall])
  const dAttack = sectorDeviation(attack, attackAvg), dMidfield = sectorDeviation(midfield, midfieldAvg), dDefense = sectorDeviation(defense, defenseAvg)
  const dStructure = deviation([attackAvg, midfieldAvg, defenseAvg, overall])
  const clamp = (value: number) => Math.max(0, Math.min(10, value))
  const penalty = (d: number) => clamp(10 - (0.0086 * d ** 2 - 0.167 * d + 9.9926))
  const sectorPenalty = Math.sqrt((penalty(dAttack) ** 2 + penalty(dMidfield) ** 2 + penalty(dDefense) ** 2) / 3)
  const structurePenalty = clamp(10 - (-0.0092 * dStructure ** 2 + 0.0344 * dStructure + 10.012))
  const structure = 10 - structurePenalty, sector = 10 - sectorPenalty
  const score = clamp((structure * sector) / 10)
  return { score, overall, attack: attackAvg, midfield: midfieldAvg, defense: defenseAvg }
}
function getTeamQuality(players: TeamPlayer[]) {
  const ranked = players.map((player) => ({ player, white: getWhiteOverall(player) })).sort((a, b) => b.white - a.white)
  const ages = players.map((player) => Number(player.age)).filter((age) => Number.isFinite(age) && age > 0)
  return {
    average: average(ranked.map((item) => item.white)),
    best: ranked[0] || null,
    weakest: ranked[ranked.length - 1] || null,
    averageAge: ages.length ? average(ages) : null,
    gap: ranked.length > 1 ? ranked[0].white - ranked[ranked.length - 1].white : null,
  }
}

export function LineupAnalysis({ team }: { team: TeamRecord }) {
  const [storedTeam, setStoredTeam] = useState<TeamRecord>(() => getStoredTeam(team))
  const players = storedTeam.players || []
  const [lineup, setLineup] = useState<Lineup>(() => (storedTeam.lineup as Lineup) || {})
  const [selecting, setSelecting] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const selectedIds = Object.values(lineup).filter(Boolean).map((player) => String(player?.id))
  const lineupCount = selectedIds.length
  const analysis = useMemo(() => calculateBalance(lineup), [lineup])
  const quality = useMemo(() => getTeamQuality(players), [players])
  const available = selecting ? players.filter((player) => {
    const positions = [player.position1, player.position2, player.position3].filter(Boolean)
    return positions.includes(basePosition(selecting)) && !selectedIds.includes(String(player.id))
  }) : []

  function updateLineup(next: Lineup) {
    setLineup(next)
    saveLineup(team.id, next)
    setStoredTeam(getStoredTeam(team))
  }
  function assign(player: TeamPlayer) {
    if (!selecting) return
    updateLineup({ ...lineup, [selecting]: player })
    setSelecting(null)
    setNotice(`${player.name || 'Player'} added to ${selecting}.`)
  }
  function remove(position: string) {
    const next = { ...lineup }
    delete next[position]
    updateLineup(next)
  }
  function refreshSquad() {
    const latest = getStoredTeam(team)
    setStoredTeam(latest)
    setNotice('Squad data refreshed.')
  }
  const qualityPlayer = (entry: {player: TeamPlayer; white: number} | null) =>
    entry ? `${entry.player.name || 'Unnamed'} · ${entry.white.toFixed(1)}` : '—'

  return <section className="lineup-analysis-page">
    {notice && <div className="la-notice" role="status">{notice}<button onClick={() => setNotice('')}><X size={13}/></button></div>}
    <div className="la-layout">
      <section className="la-panel la-pitch-panel">
        <div className="la-field">
          <div className="la-field-lines"><i/><b/><em/></div>
          <div className="la-field-grid">{FIELD_LAYOUT.flatMap((row, rowIndex) => row.map((position, colIndex) => {
            if (!position) return <span key={`${rowIndex}-${colIndex}`} className="la-field-empty"/>
            const player = lineup[position]
            if (!player && lineupCount >= 11) return <span key={position} className="la-field-empty"/>
            return <div className="la-slot" key={position}>
              {player ? <div className="la-player-chip">
                <button className="la-player-remove" onClick={() => remove(position)} aria-label={`Remove ${player.name}`}>×</button>
                <strong>{player.name || 'Player'}</strong><small>{basePosition(position)} · {getPlayerOverall(player).toFixed(1)}</small>
              </div> : <button className="la-add-slot" onClick={() => setSelecting(position)}><span>+</span><small>{basePosition(position)}</small></button>}
            </div>
          }))}</div>
        </div>
        <div className="la-pitch-footer"><span><i/> Assigned players</span><span>Select an empty position to add a player</span></div>
      </section>
      <section className="la-analysis-column">
        <div className="la-panel la-balance-panel">
          <div className="la-panel-heading"><div><span className="la-panel-kicker">LINEUP PERFORMANCE</span><h3><Activity size={16}/> Team Balance</h3></div><div className="la-balance-actions"><span>{lineupCount}/11 SELECTED</span><button onClick={refreshSquad} title="Refresh squad"><RotateCcw size={13}/> Refresh</button></div><span className="la-score">{lineupCount === 11 ? analysis.score.toFixed(1) : '—'}<small>/10</small></span></div>
          <div className="la-balance-bar"><span style={{width: `${lineupCount ? analysis.score * 10 : 0}%`}}/></div>
          <div className="la-metric-grid">
            <div><small>OVERALL</small><strong>{lineupCount ? analysis.overall.toFixed(1) : '—'}</strong></div>
            <div><small>ATTACK</small><strong>{lineupCount ? analysis.attack.toFixed(1) : '—'}</strong></div>
            <div><small>MIDFIELD</small><strong>{lineupCount ? analysis.midfield.toFixed(1) : '—'}</strong></div>
            <div><small>DEFENSE</small><strong>{lineupCount ? analysis.defense.toFixed(1) : '—'}</strong></div>
          </div>
          {lineupCount < 11 && <p className="la-hint"><Info size={13}/> Complete all 11 positions to calculate the final Team Balance score.</p>}
        </div>
        <div className="la-panel la-quality-panel">
          <div className="la-panel-heading"><div><span className="la-panel-kicker">SQUAD PERFORMANCE</span><h3><Shield size={16}/> Team Quality</h3></div><strong className="la-quality-score">{players.length ? quality.average.toFixed(1) : '—'}</strong></div>
          <div className="la-quality-rows">
            <div><span>Best Player</span><strong>{qualityPlayer(quality.best)}</strong></div>
            <div><span>Weakest Player</span><strong>{qualityPlayer(quality.weakest)}</strong></div>
            <div><span>Average Age</span><strong>{quality.averageAge === null ? '—' : quality.averageAge.toFixed(1)}</strong></div>
            <div><span>Quality Gap</span><strong>{quality.gap === null ? '—' : quality.gap.toFixed(1)}</strong></div>
          </div>
          <p className="la-quality-foot"><Users size={12}/> Based on {players.length} registered players · White OVR</p>
        </div>
      </section>
    </div>
    {selecting && <div className="la-selector-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelecting(null) }}>
      <section className="la-selector">
        <header><div><span>SELECT PLAYER</span><h3>{basePosition(selecting)}</h3></div><button onClick={() => setSelecting(null)} aria-label="Close"><X size={18}/></button></header>
        {available.length ? <div className="la-selector-list">{available.map((player) => <button key={player.id} onClick={() => assign(player)}><span><strong>{player.name || 'Unnamed Player'}</strong><small>{[player.position1,player.position2,player.position3].filter((value) => value && value !== '---').join(' · ')}</small></span><b>{getPlayerOverall(player).toFixed(1)}</b></button>)}</div> : <p className="la-selector-empty">No available players for this position. Add a player with {basePosition(selecting)} as one of their positions.</p>}
      </section>
    </div>}
  </section>
}
