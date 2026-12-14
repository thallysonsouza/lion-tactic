import { useMemo, useState } from 'react'
import { ShieldCheck, ShieldAlert, Swords, RotateCcw, ChevronDown } from 'lucide-react'
import type { TeamRecord, TeamPlayer } from '../teams/Teams'
import { calculateBalance, getWhiteOverall, type Lineup } from '../players/LineupAnalysis'
import './Confederation.css'

const STORAGE_KEY = 'te-tools.teams'
const MIN_TEAMS = 4
const MAX_TEAMS = 6

type RankedTeam = TeamRecord & { quality: number; balance: number; performance: number }
type Matchup = { ally: RankedTeam; opponent: RankedTeam; type: 'WIN' | 'SACRIFICE'; number: number; difference: number }

function readTeams(): TeamRecord[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.map((team) => ({ ...team, players: Array.isArray(team.players) ? team.players : [] })) : []
  } catch { return [] }
}
function formatValue(value: number) { return Number(value || 0).toFixed(1) }
function sortByPerformance<T extends { performance: number; name: string }>(teams: T[]): T[] {
  return [...teams].sort((a, b) => b.performance - a.performance || String(a.name).localeCompare(String(b.name)))
}
function getTeamMetrics(team: TeamRecord): RankedTeam {
  const players = Array.isArray(team.players) ? team.players : []
  const qualityValues = players.map((player) => getWhiteOverall(player as TeamPlayer)).filter((value) => Number.isFinite(value) && value > 0)
  const quality = qualityValues.length ? Number((qualityValues.reduce((sum, value) => sum + value, 0) / qualityValues.length).toFixed(1)) : 0
  let balance = 0
  try {
    const lineup = (team.lineup && typeof team.lineup === 'object' ? team.lineup : {}) as Lineup
    const result = calculateBalance(lineup)
    balance = Number.isFinite(result.score) ? Math.max(0, Math.min(10, result.score)) : 0
  } catch { balance = 0 }
  return { ...team, quality, balance, performance: quality * balance / 10 }
}

function generateMaximumWinsMatchups(alliesInput: RankedTeam[], opponentsInput: RankedTeam[]) {
  const allies = sortByPerformance(alliesInput)
  const opponents = sortByPerformance(opponentsInput)
  const matchups: Matchup[] = []
  const unpairedAllies: RankedTeam[] = []
  const unpairedOpponents: RankedTeam[] = []

  if (allies.length > opponents.length) unpairedAllies.push(...allies.splice(opponents.length))
  else if (opponents.length > allies.length) unpairedOpponents.push(...opponents.splice(0, opponents.length - allies.length))

  while (allies.length && opponents.length && opponents[0].performance > allies[0].performance) {
    matchups.push({ ally: allies.pop()!, opponent: opponents.shift()!, type: 'SACRIFICE', number: 0, difference: 0 })
  }

  const remainingAllies = [...allies].sort((a, b) => a.performance - b.performance)
  const remainingOpponents = [...opponents].sort((a, b) => a.performance - b.performance)
  while (remainingAllies.length && remainingOpponents.length) {
    if (remainingAllies[0].performance > remainingOpponents[0].performance) {
      matchups.push({ ally: remainingAllies.shift()!, opponent: remainingOpponents.shift()!, type: 'WIN', number: 0, difference: 0 })
    } else {
      matchups.push({ ally: remainingAllies.shift()!, opponent: remainingOpponents.pop()!, type: 'SACRIFICE', number: 0, difference: 0 })
    }
  }
  return {
    matchups: matchups.map((match, index) => ({ ...match, number: index + 1, difference: Math.abs(match.ally.performance - match.opponent.performance) })),
    unpairedAllies: [...unpairedAllies, ...remainingAllies],
    unpairedOpponents: [...unpairedOpponents, ...remainingOpponents],
  }
}

function TeamPicker({ title, tone, teams, selectedIds, blockedIds, onToggle }: {
  title: string; tone: 'allies' | 'opponents'; teams: RankedTeam[]; selectedIds: string[]; blockedIds: string[]; onToggle: (id: string) => void
}) {
  const selected = sortByPerformance(teams.filter((team) => selectedIds.includes(String(team.id))))
  const Icon = tone === 'allies' ? ShieldCheck : ShieldAlert
  return <section className={`conf-group conf-group--${tone}`}>
    <header className="conf-group-header">
      <div className="conf-group-title"><Icon size={19}/><h2>{title}</h2></div>
      <span className="conf-count">{selected.length}/{MAX_TEAMS}</span>
    </header>
    <details className="conf-picker">
      <summary><span>{selected.length ? `${selected.length} team${selected.length > 1 ? 's' : ''} selected` : 'Select teams'}</span><ChevronDown size={16}/></summary>
      <div className="conf-picker-options">
        {teams.map((team) => {
          const id = String(team.id)
          const checked = selectedIds.includes(id)
          const blocked = blockedIds.includes(id)
          const disabled = blocked || (!checked && selectedIds.length >= MAX_TEAMS)
          return <label className={`conf-team-option ${checked ? 'is-selected' : ''} ${disabled ? 'is-disabled' : ''}`} key={id}>
            <input type="checkbox" checked={checked} disabled={disabled} onChange={() => onToggle(id)}/>
            <span className="conf-team-option-name">{team.name || 'Unnamed team'}</span>
            <span className="conf-team-option-score">{formatValue(team.performance)}</span>
          </label>
        })}
        {!teams.length && <p className="conf-empty">No teams available. Create teams first.</p>}
      </div>
    </details>
    {!!selected.length && <div className="conf-selected-list">{selected.map((team, index) =>
      <div className="conf-ranked-team" key={team.id}><span className="conf-rank">{index + 1}</span><span>{team.name || 'Unnamed team'}</span><strong>{formatValue(team.performance)}</strong></div>
    )}</div>}
  </section>
}

export function Confederation() {
  const [teams, setTeams] = useState<RankedTeam[]>(() => readTeams().map(getTeamMetrics))
  const [allyIds, setAllyIds] = useState<string[]>([])
  const [opponentIds, setOpponentIds] = useState<string[]>([])
  const [showMatches, setShowMatches] = useState(false)

  const allies = useMemo(() => sortByPerformance(teams.filter((team) => allyIds.includes(String(team.id)))), [teams, allyIds])
  const opponents = useMemo(() => sortByPerformance(teams.filter((team) => opponentIds.includes(String(team.id)))), [teams, opponentIds])
  const canGenerate = allyIds.length >= MIN_TEAMS && allyIds.length <= MAX_TEAMS && opponentIds.length >= MIN_TEAMS && opponentIds.length <= MAX_TEAMS
  const generated = useMemo(() => showMatches && canGenerate ? generateMaximumWinsMatchups(allies, opponents) : null, [showMatches, canGenerate, allies, opponents])

  function toggleTeam(group: 'allies' | 'opponents', id: string) {
    setShowMatches(false)
    const setter = group === 'allies' ? setAllyIds : setOpponentIds
    setter((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < MAX_TEAMS ? [...current, id] : current)
  }
  function resetSelection() {
    setAllyIds([]); setOpponentIds([]); setShowMatches(false)
    setTeams(readTeams().map(getTeamMetrics))
  }
  function refreshTeams() { setTeams(readTeams().map(getTeamMetrics)); setShowMatches(false) }

  return <main className={`confederation-page ${showMatches ? 'confederation-results-mode' : ''}`}>
    <header className="conf-heading">
        <div className="conf-heading-copy">
          <span className="conf-eyebrow"><Swords size={14}/> TEAM MATCHUPS</span>
          <h1>Confederation</h1>
          <p>Build your groups and generate the strongest matchups.</p>
        </div>
        <div className="conf-heading-tools">
          <div className="conf-hero-stat"><span>AVAILABLE TEAMS</span><strong>{teams.length.toString().padStart(2, '0')}</strong></div>
          <div className="conf-hero-stat"><span>GROUP SIZE</span><strong>4–6 <small>TEAMS</small></strong></div>
          <button className="conf-secondary" type="button" onClick={resetSelection}><RotateCcw size={14}/> Reset</button>
        </div>
    </header>
    {!showMatches && <>
      <div className="conf-section-intro">
        <div><span className="conf-section-kicker">01 / TEAM SELECTION</span><h2>Build your battlefield</h2><p>Choose between four and six teams for each side. A team can only belong to one group.</p></div>
        <div className="conf-selection-progress"><span>SELECTION PROGRESS</span><strong>{allyIds.length + opponentIds.length}<small> / 12</small></strong><div><i style={{ width: `${Math.min(100, (allyIds.length + opponentIds.length) / 12 * 100)}%` }}/></div></div>
      </div>
      <div className="conf-groups">
        <TeamPicker title="Allies" tone="allies" teams={teams} selectedIds={allyIds} blockedIds={opponentIds} onToggle={(id) => toggleTeam('allies', id)}/>
        <TeamPicker title="Opponents" tone="opponents" teams={teams} selectedIds={opponentIds} blockedIds={allyIds} onToggle={(id) => toggleTeam('opponents', id)}/>
      </div>
      <div className="conf-actions">
        <span><b>{allyIds.length}/{MAX_TEAMS}</b> Allies <i/> <b>{opponentIds.length}/{MAX_TEAMS}</b> Opponents <small>Both groups need at least four teams.</small></span>
        <div><button className="conf-secondary" onClick={refreshTeams}><RotateCcw size={13}/> Refresh Teams</button><button className="conf-generate" disabled={!canGenerate} onClick={() => setShowMatches(true)}><Swords size={15}/> Generate Matchups</button></div>
      </div>
    </>}
    {generated && <section className="conf-results">
      <div className="conf-match-list">{generated.matchups.map((match) => <article className={`conf-match ${match.type === 'WIN' ? 'is-win' : 'is-sacrifice'}`} key={`${match.ally.id}-${match.opponent.id}`}>
        <span className="conf-match-number">{String(match.number).padStart(2, '0')}</span>
        <div className="conf-match-team conf-match-ally"><span>ALLY</span><strong>{match.ally.name}</strong><b>{formatValue(match.ally.performance)}</b></div>
        <span className="conf-vs">VS</span>
        <div className="conf-match-team conf-match-opponent"><span>OPPONENT</span><strong>{match.opponent.name}</strong><b>{formatValue(match.opponent.performance)}</b></div>
        <div className="conf-match-difference"><span>{match.type === 'WIN' ? 'ALLY WIN' : 'SACRIFICE'}</span><strong>{formatValue(match.difference)}</strong></div>
      </article>)}</div>
      {(generated.unpairedAllies.length > 0 || generated.unpairedOpponents.length > 0) && <div className="conf-unpaired"><strong>Unpaired Teams</strong><p>These teams have no opponent in this round.</p>{[
        ...generated.unpairedAllies.map((team) => ({ ...team, side: 'Ally' })),
        ...generated.unpairedOpponents.map((team) => ({ ...team, side: 'Opponent' })),
      ].map((team) => <span key={`${team.side}-${team.id}`}>{team.side}: {team.name} · {formatValue(team.performance)}</span>)}</div>}
    </section>}
  </main>
}

export default Confederation
