import { useEffect, useMemo, useState } from 'react'
import { CalendarSync, ChevronRight, MoreHorizontal, Pencil, Plus, RotateCcw, ShieldPlus, Star, Trash2, Users, Clock, X } from 'lucide-react'
import './Teams.css'

export type TeamPlayer = { id?: string | number; name?: string; age?: number; skills?: Record<string, number | string>; [key: string]: unknown }
export type TeamRecord = { id: string | number; name: string; level: number; players: TeamPlayer[]; createdAt?: string | Date; updatedAt?: string | Date; formation?: string; [key: string]: unknown }
type Team = TeamRecord
type Player = TeamPlayer
const STORAGE_KEY = 'te-tools.teams'
const MAX_TEAMS = 12

function readTeams(): Team[] {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    const parsed = value ? JSON.parse(value) : []
    return Array.isArray(parsed) ? parsed.map((team) => ({ ...team, players: Array.isArray(team.players) ? team.players : [] })) : []
  } catch { return [] }
}
function teamOverall(team: Team) {
  const values = team.players.map((player) => {
    const skills = Object.values(player.skills ?? {}).map(Number).filter(Number.isFinite)
    return skills.length ? skills.reduce((sum, n) => sum + n, 0) / skills.length : 0
  }).filter((n) => n > 0)
  return values.length ? Number((values.reduce((sum, n) => sum + n, 0) / values.length).toFixed(1)) : 0
}
function starCount(overall: number) { return Math.min(9, Math.max(1, Math.floor(overall / 20) + 1)) }
function relativeDate(value?: string | Date) {
  if (!value) return 'No updates yet'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'No updates yet'
  const days = Math.floor((Date.now() - date.getTime()) / 86400000)
  if (days <= 0) return 'Updated today'
  if (days === 1) return 'Updated yesterday'
  if (days < 7) return `Updated ${days} days ago`
  return `Updated ${date.toLocaleDateString()}`
}

export function Teams({ onOpenTeam }: { onOpenTeam: (team: TeamRecord) => void }) {
  const [teams, setTeams] = useState<Team[]>(readTeams)
  const [modalTeam, setModalTeam] = useState<Team | null | undefined>(undefined)
  const [formName, setFormName] = useState('')
  const [formLevel, setFormLevel] = useState('1')
  const [menuTeam, setMenuTeam] = useState<string | number | null>(null)
  const [confirm, setConfirm] = useState<{ kind: 'delete' | 'season' | 'undo'; team: Team } | null>(null)
  const [notice, setNotice] = useState('')

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(teams)) }, [teams])
  const sortedTeams = useMemo(() => [...teams].sort((a, b) => new Date(String(b.updatedAt ?? b.createdAt ?? 0)).getTime() - new Date(String(a.updatedAt ?? a.createdAt ?? 0)).getTime()), [teams])

  function openCreate() { setModalTeam(null); setFormName(''); setFormLevel('1') }
  function openEdit(team: Team) { setModalTeam(team); setFormName(team.name); setFormLevel(String(team.level || 1)); setMenuTeam(null) }
  function saveTeam() {
    if (!formName.trim()) return
    const now = new Date().toISOString()
    if (modalTeam) setTeams((old) => old.map((team) => team.id === modalTeam.id ? { ...team, name: formName.trim(), level: Math.max(1, Number(formLevel) || 1), updatedAt: now } : team))
    else setTeams((old) => [...old, { id: Date.now(), name: formName.trim(), level: Math.max(1, Number(formLevel) || 1), players: [], createdAt: now, updatedAt: now }])
    setModalTeam(undefined); setNotice(modalTeam ? 'Team updated successfully.' : 'Team created successfully.')
  }
  function applySeason() {
    if (!confirm) return
    const { kind, team } = confirm
    if (kind === 'delete') setTeams((old) => old.filter((item) => item.id !== team.id))
    else setTeams((old) => old.map((item) => item.id !== team.id ? item : ({ ...item, level: kind === 'season' ? item.level + 1 : Math.max(1, item.level - 1), updatedAt: new Date().toISOString(), players: item.players.map((player) => ({ ...player, age: Math.max(18, Number(player.age ?? 18) + (kind === 'season' ? 1 : -1)), skills: Object.fromEntries(Object.entries(player.skills ?? {}).map(([key, value]) => [key, Number(value) + (kind === 'season' ? -20 : 20)])) })) })))
    setNotice(kind === 'delete' ? 'Team deleted.' : kind === 'season' ? 'New season completed.' : 'Season reverted.')
    setConfirm(null); setMenuTeam(null)
  }

  return <section className="teams-page">
    <header className="teams-page-header"><div><span className="teams-eyebrow">SQUAD MANAGEMENT</span><h1>Teams</h1><p>Manage your teams, players and seasons.</p></div><button className="teams-create-button" onClick={openCreate} disabled={teams.length >= MAX_TEAMS}><Plus size={17}/> Create Team</button></header>
    <div className="teams-toolbar"><div className="teams-count"><Users size={16}/><strong>{teams.length}</strong><span>/ {MAX_TEAMS} teams</span></div><div className="teams-sort-label"><Clock size={14}/> Recently updated</div></div>
    {notice && <div className="teams-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={14}/></button></div>}
    {sortedTeams.length ? <div className="teams-grid">{sortedTeams.map((team) => {
      const overall = teamOverall(team)
      return <article className={`team-tile${menuTeam === team.id ? " team-tile-menu-open" : ""}`} key={team.id}>
        <button className="team-tile-open" onClick={() => onOpenTeam(team)} aria-label={`Open ${team.name}`}>
          <div className="team-tile-top"><span className="team-emblem"><ShieldPlus size={19}/></span><span className="team-name-wrap"><strong>{team.name}</strong><small>ACCOUNT LEVEL {team.level}</small></span></div>
          <div className="team-stats"><div className="team-stat"><span>TEAM OVERALL</span><div className="team-overall-line"><strong>{overall.toFixed(1)}</strong><span className="team-stars" aria-label={`${starCount(overall)} stars`}>{Array.from({ length: starCount(overall) }, (_, i) => <Star key={i} size={12} fill="currentColor"/> )}</span></div></div><div className="team-stat team-player-stat"><span>PLAYERS</span><strong>{team.players.length}<small> / 11</small></strong></div></div>
          <div className="team-tile-bottom"><span>{relativeDate(team.updatedAt ?? team.createdAt)}</span><span className="team-open-label">OPEN TEAM <ChevronRight size={14}/></span></div>
        </button>
        <div className="team-menu-wrap"><button className="team-menu-trigger" onClick={() => setMenuTeam(menuTeam === team.id ? null : team.id)} aria-label={`Actions for ${team.name}`}><MoreHorizontal size={19}/></button>{menuTeam === team.id && <div className="team-actions-menu"><button onClick={() => openEdit(team)}><Pencil size={14}/> Edit Team</button><button onClick={() => { setConfirm({ kind: 'season', team }); setMenuTeam(null) }}><CalendarSync size={14}/> New Season</button><button onClick={() => { setConfirm({ kind: 'undo', team }); setMenuTeam(null) }}><RotateCcw size={14}/> Undo Season</button><button className="danger" onClick={() => { setConfirm({ kind: 'delete', team }); setMenuTeam(null) }}><Trash2 size={14}/> Delete Team</button></div>}</div>
      </article>
    })}</div> : <div className="teams-empty"><span className="teams-empty-icon"><Users size={25}/></span><h2>No teams yet</h2><p>Create your first team to start organizing your squad.</p><button className="teams-create-button" onClick={openCreate}><Plus size={16}/> Create Team</button></div>}

    {modalTeam !== undefined && <div className="teams-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalTeam(undefined) }}><div className="teams-modal"><div className="teams-modal-heading"><div><span className="teams-eyebrow">TEAM SETTINGS</span><h2>{modalTeam ? 'Edit Team' : 'Create Team'}</h2></div><button className="team-modal-close" onClick={() => setModalTeam(undefined)} aria-label="Close"><X size={19}/></button></div><label>Team Name<input autoFocus value={formName} onChange={(event) => setFormName(event.target.value)} placeholder="Enter team name" maxLength={40}/></label><label>Account Level<input type="number" min="1" max="999" value={formLevel} onChange={(event) => setFormLevel(event.target.value)}/></label><div className="teams-modal-actions"><button className="teams-secondary-button" onClick={() => setModalTeam(undefined)}>Cancel</button><button className="teams-create-button" onClick={saveTeam} disabled={!formName.trim()}>{modalTeam ? 'Save Changes' : 'Create Team'}</button></div></div></div>}
    {confirm && <div className="teams-modal-backdrop"><div className="teams-modal teams-confirm-modal"><div className="teams-modal-heading"><div><span className="teams-eyebrow">PLEASE CONFIRM</span><h2>{confirm.kind === 'delete' ? 'Delete Team' : confirm.kind === 'season' ? 'Start New Season' : 'Undo Season'}</h2></div><button className="team-modal-close" onClick={() => setConfirm(null)} aria-label="Close"><X size={19}/></button></div><p>{confirm.kind === 'delete' ? `Are you sure you want to delete “${confirm.team.name}”? This cannot be undone.` : `${confirm.kind === 'season' ? 'Start' : 'Revert'} a season for “${confirm.team.name}”? ${confirm.kind === 'season' ? 'Players age by one year, all skills decrease by 20 and account level increases by one.' : 'Players become one year younger, all skills increase by 20 and account level decreases by one.'}`}</p><div className="teams-modal-actions"><button className="teams-secondary-button" onClick={() => setConfirm(null)}>Cancel</button><button className={`teams-create-button ${confirm.kind === 'delete' ? 'teams-danger-button' : ''}`} onClick={applySeason}>{confirm.kind === 'delete' ? 'Delete Team' : confirm.kind === 'season' ? 'Start Season' : 'Undo Season'}</button></div></div></div>}
  </section>
}
