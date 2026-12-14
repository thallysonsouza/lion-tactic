import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { ClubBadge } from '../../components/club-badges/ClubBadge';
import { Link, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Trophy, Plus, Users, Mail, CalendarDays, ChevronLeft, ChevronRight, Copy, Search, SlidersHorizontal,
  LayoutDashboard, Swords, Medal, History, ShieldCheck, Settings, ClipboardCheck,
  Clock3, ArrowUpRight, CheckCircle2, AlertCircle, CalendarClock, Crown, ArrowLeft,
  CircleHelp, FileText, Ban, UserPlus, ListChecks, Flag, Sparkles, Trash2, LogOut,
  CalendarCheck, Info, RefreshCw, ArrowUp, ArrowDown, Minus
} from 'lucide-react';
import './Competitions.css';
import { listMyCompetitions, createCloudCompetition, sendCloudCompetitionInvite, deleteCloudCompetition, loadCompetitionSharedState, saveCompetitionSharedState, submitCompetitionMatchAction, updateCloudCompetition } from '../../services/competitionCloud';

const COMPETITIONS_STORAGE_KEY = 'liontactic-competitions-v1';
const REMOVED_DEMO_COMPETITIONS_KEY = 'liontactic-removed-demo-competitions-v1';
const MAX_ACTIVE_COMPETITIONS = 3;
const WEEKDAYS = [
  { key: 0, label: 'Sunday', short: 'Sun' },
  { key: 1, label: 'Monday', short: 'Mon' },
  { key: 2, label: 'Tuesday', short: 'Tue' },
  { key: 3, label: 'Wednesday', short: 'Wed' },
  { key: 4, label: 'Thursday', short: 'Thu' },
  { key: 5, label: 'Friday', short: 'Fri' },
  { key: 6, label: 'Saturday', short: 'Sat' },
];
const sampleCompetitions = [
  { id: 'lion-league-s01', name: 'Lion League', season: 'Season 01', status: 'In Progress', teams: 16, progress: 43, format: 'Home & Away', round: 'Round 05', position: '3rd', points: 28, next: 'Today', ownerId: 'local-user', role: 'owner', demo: true },
  { id: 'elite-challenge', name: 'Elite Challenge', season: 'Season 02', status: 'Registration', teams: 12, progress: 0, format: 'Single Round', round: 'Not started', position: '—', points: 0, next: 'Jan 04', ownerId: 'demo-owner', role: 'participant', demo: true },
  { id: 'weekend-cup-league', name: 'Weekend League', season: 'Season 01', status: 'Completed', teams: 10, progress: 100, format: 'Single Round', round: 'Finished', position: '1st', points: 25, next: '—', ownerId: 'demo-owner', role: 'participant', demo: true },
];
function readCompetitions() {
  try {
    const saved = JSON.parse(localStorage.getItem(COMPETITIONS_STORAGE_KEY) || 'null');
    const removed = JSON.parse(localStorage.getItem(REMOVED_DEMO_COMPETITIONS_KEY) || '[]');
    const visibleSamples = sampleCompetitions.filter(item => !removed.includes(item.id));
    return Array.isArray(saved) ? [...visibleSamples, ...saved] : visibleSamples;
  } catch { return sampleCompetitions; }
}
function writeCompetitions(items) {
  localStorage.setItem(COMPETITIONS_STORAGE_KEY, JSON.stringify(items.filter(item => !item.demo)));
  const visibleIds = new Set(items.map(item => item.id));
  const removedDemoIds = sampleCompetitions.filter(item => !visibleIds.has(item.id)).map(item => item.id);
  localStorage.setItem(REMOVED_DEMO_COMPETITIONS_KEY, JSON.stringify(removedDemoIds));
}
function buildRobotSlots(total) {
  return Array.from({ length: Math.max(0, Number(total) || 0) }, (_, index) => ({
    slot: index + 1,
    type: 'robot',
    id: `robot-${index + 1}`,
    name: `Robot ${index + 1}`,
    clubName: `Robot ${index + 1}`,
  }));
}
function saveCompetitionUpdate(updated) {
  const stored = JSON.parse(localStorage.getItem(COMPETITIONS_STORAGE_KEY) || '[]');
  const list = Array.isArray(stored) ? stored : [];
  const next = list.some(item => item.id === updated.id)
    ? list.map(item => item.id === updated.id ? updated : item)
    : [updated, ...list];
  localStorage.setItem(COMPETITIONS_STORAGE_KEY, JSON.stringify(next));
  supabase.auth.getUser().then(({ data }) => {
    if (data?.user?.id) updateCloudCompetition(updated, data.user.id)
      .catch(error => console.error('Could not sync competition update to Supabase:', error));
  });
}
function getCompetitionParticipants(competition) {
  const total = Number(competition?.teams || competition?.settings?.maxParticipants || 0);
  const existing = Array.isArray(competition?.participants) ? competition.participants : [];
  const realParticipants = existing.filter(member => member.type === 'real');
  const robots = buildRobotSlots(total);
  realParticipants.slice(0, total).forEach((member, index) => {
    const slot = Math.min(total, Math.max(1, Number(member.slot) || index + 1));
    robots[slot - 1] = { ...member, slot, type: 'real' };
  });
  return robots;
}

// A participant can be promoted from Robot N after fixtures have already been
// generated. Older fixtures may still reference robot-N/slot-N while the cloud
// participant record now uses user-UUID. Resolve all those identifiers to the
// same stable participant slot across every competition page.
function memberUserId(member) {
  return member?.userId || member?.user_id || (String(member?.id || '').startsWith('user-') ? String(member.id).slice(5) : null);
}
function memberFixtureIds(member) {
  if (!member) return [];
  const slot = Number(member.slot);
  const ids = [member.id, `slot-${slot}`, `robot-${slot}`];
  const userId = memberUserId(member);
  if (userId) ids.push(`user-${userId}`);
  return ids.filter(Boolean).map(String);
}
function fixtureBelongsToMember(fixture, member) {
  const ids = new Set(memberFixtureIds(member));
  return ids.has(String(fixture?.homeId || '')) || ids.has(String(fixture?.awayId || ''));
}
function memberForFixtureId(members, fixtureId) {
  return members.find(member => memberFixtureIds(member).includes(String(fixtureId || '')));
}
function currentCompetitionMember(competition, members = getCompetitionParticipants(competition)) {
  const currentUserId = competition?.currentUserId;
  return members.find(member => memberUserId(member) === currentUserId)
    || (competition?.role === 'owner' ? members.find(member => Number(member.slot) === 1) : null);
}
function finalizeCompetitionParticipants(competition, todayISO) {
  if (!competition?.settings?.startDate || todayISO < competition.settings.startDate) return competition;
  if (competition.participantsFinalized) return competition;
  const slots = getCompetitionParticipants(competition);
  const targetIsOdd = Number(competition.teams) % 2 === 1;
  const realParticipants = slots.filter(member => member.type === 'real');
  const remainingRobots = slots.filter(member => member.type === 'robot');
  const finalized = targetIsOdd
    ? [...realParticipants, ...(remainingRobots.length ? [remainingRobots[0]] : [])]
    : realParticipants;
  return {
    ...competition,
    participants: finalized,
    participantsFinalized: true,
    status: 'In Progress',
  };
}
function slugify(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function getCapacity({ start, end, games, format, allowedDays }) {
  const additionalDays = Number(games) * 2;
  if (!start || !end) return { base: null, max: null, additionalDays, excludedDays: 0, invalid: false };
  const startDate = new Date(`${start}T00:00:00Z`);
  const endDate = new Date(`${end}T00:00:00Z`);
  const totalDays = Math.floor((endDate - startDate) / 86400000) + 1;
  if (!Number.isFinite(totalDays) || totalDays <= 0) return { base: null, max: null, additionalDays, excludedDays: 0, invalid: true };

  // For a complete 28-day season this equals 4 × the number of excluded weekdays.
  // For a user-selected partial period, count the actual excluded dates in that range.
  let excludedDays = 0;
  for (let offset = 0; offset < totalDays; offset += 1) {
    const date = new Date(startDate);
    date.setUTCDate(date.getUTCDate() + offset);
    if (!allowedDays.includes(date.getUTCDay())) excludedDays += 1;
  }
  const base = totalDays - additionalDays - excludedDays;
  const multiplier = Number(games) === 2 && format === 'single' ? 2 : 1;
  const max = Math.max(0, Math.floor(format === 'double' && Number(games) === 1 ? base / 2 : base * multiplier));
  return { totalDays, base, max, additionalDays, excludedDays };
}


// The season cycle is 28 days. The anchor is maintained in Supabase so the
// official game-season calendar can be adjusted without changing the UI.
const FALLBACK_SEASON_ANCHOR = '2026-11-29';
function addDaysISO(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
function buildSeasonOptions(todayISO, anchorISO = FALLBACK_SEASON_ANCHOR) {
  const today = new Date(`${todayISO}T00:00:00Z`);
  const anchor = new Date(`${anchorISO}T00:00:00Z`);
  const cycle = Math.floor((today - anchor) / (28 * 86400000));
  const currentStart = addDaysISO(anchorISO, cycle * 28);
  const currentEnd = addDaysISO(currentStart, 27);
  const nextStart = addDaysISO(currentEnd, 1);
  const nextEnd = addDaysISO(nextStart, 27);
  return [
    { id: 'current', label: 'Current Season', start: currentStart, end: currentEnd },
    { id: 'next', label: 'Next Season', start: nextStart, end: nextEnd },
  ];
}
function formatSeasonDate(isoDate) {
  if (!isoDate) return '';
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${isoDate}T00:00:00Z`));
}

const mainTabs = [
  { to: '', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: 'calendar', label: 'Calendar', icon: CalendarDays },
  { to: 'matches', label: 'My Match', icon: Swords },
  { to: 'standings', label: 'Standings', icon: Medal },
  { to: 'participants', label: 'Participants', icon: Users },
];
const adminTabs = [
  { to: 'overview', label: 'Overview', icon: LayoutDashboard },
  { to: 'match-review', label: 'Match Review', icon: ClipboardCheck },
  { to: 'conflicts', label: 'Conflicts', icon: AlertCircle },
  { to: 'participants', label: 'Participants', icon: Users },
  { to: 'calendar', label: 'Calendar', icon: CalendarDays },
  { to: 'settings', label: 'Settings', icon: Settings },
  { to: 'audit-logs', label: 'Audit Logs', icon: History },
];

function CompetitionHub() {
  const { user, isGuest } = useAuth();
  const currentUserId = user?.id || 'local-user';
  const [items, setItems] = useState([]);
  const [cloudLoading, setCloudLoading] = useState(true);
  const [cloudError, setCloudError] = useState('');
  useEffect(() => {
    let active = true;
    async function load() {
      if (!user?.id || isGuest) { setItems(readCompetitions()); setCloudLoading(false); return; }
      try { const rows = await listMyCompetitions(user.id); if (active) setItems(rows); }
      catch (error) { console.error('Could not load cloud competitions:', error); if (active) setCloudError(error.message || 'Could not load competitions from Supabase.'); }
      finally { if (active) setCloudLoading(false); }
    }
    load(); return () => { active = false; };
  }, [user?.id, isGuest]);
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const filters = ['All', 'Created by Me', 'Participating', 'Invitations'];
  const mine = items.filter(c => c.role === 'owner' || c.ownerId === currentUserId);
  const participating = items.filter(c => c.role === 'participant');
  const filtered = useMemo(() => {
    const matching = items.filter(c => {
      const matchesQuery = c.name.toLowerCase().includes(query.toLowerCase());
      const matchesFilter = filter === 'All' || (filter === 'Created by Me' && (c.role === 'owner' || c.ownerId === currentUserId)) || (filter === 'Participating' && c.role === 'participant') || filter === 'Invitations';
      return matchesQuery && matchesFilter && filter !== 'Invitations';
    });
    return filter === 'All' ? matching.slice(0, MAX_ACTIVE_COMPETITIONS) : matching;
  }, [items, filter, query, currentUserId]);
  function removeCompetition(competition) {
    const isOwner = competition.role === 'owner' || competition.ownerId === currentUserId;
    const action = isOwner ? 'delete' : 'leave';
    const prompt = isOwner
      ? `Delete “${competition.name}” from the cloud? This action cannot be undone.`
      : `Leave “${competition.name}”? It will be removed from your participation list.`;
    if (!window.confirm(prompt)) return;
    if (action === 'delete') {
      deleteCloudCompetition(competition.id, currentUserId).then(() => setItems(current => current.filter(c => c.id !== competition.id))).catch(error => window.alert(error.message || 'Could not delete competition.'));
    } else { setItems(current => current.filter(c => c.id !== competition.id)); }
  }
  const invitations = 0;
  const activeCompetitionCount = items.filter(c => c.status !== 'Completed' && c.status !== 'Cancelled' && (c.role === 'owner' || c.role === 'participant' || c.ownerId === currentUserId)).length;
  const hasAvailableSlot = activeCompetitionCount < MAX_ACTIVE_COMPETITIONS;
  return <main className="competition-hub competition-scroll">
    <header className="competition-page-heading">
      <div className="competition-heading-copy">
        <span className="competition-eyebrow"><Trophy size={13}/> LIONTACTIC LEAGUES</span>
        <h1>Competitions</h1>
        <p>Manage your leagues, follow your performance, and challenge other clubs.</p>
      </div>
      <div className="competition-heading-actions">
        {hasAvailableSlot ? <Link className="competition-primary-btn" to="/app/competitions/create"><Plus size={16}/> Create Competition</Link> : <button className="competition-primary-btn" type="button" disabled title="Maximum of 3 active competitions"><Plus size={16}/> Limit reached (3/3)</button>}
      </div>
    </header>
    <div className="competition-stat-grid">
      <Stat icon={Trophy} label="My Competitions" value={String(mine.length).padStart(2,'0')} detail="Created by you" />
      <Stat icon={Users} label="Participating" value={String(participating.length).padStart(2,'0')} detail="Across active leagues" />
      <Stat icon={Mail} label="Invitations" value={String(invitations).padStart(2,'0')} detail="Waiting for your response" />
    </div>
    <section className="competition-panel competition-hub-list-panel">
      <div className="competition-toolbar"><div className="competition-filter-tabs">{filters.map(f => <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>{f}</button>)}</div><label className="competition-search"><Search size={15}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search competitions"/></label></div>
      {cloudLoading && <div className="competition-local-notice">Loading competitions from Supabase…</div>}
      {cloudError && <div className="competition-local-notice">{cloudError} Apply the competition migration in Supabase and reload.</div>}
      {isGuest && <div className="competition-local-notice"><Info size={15}/> Guest mode: competitions created here are saved only in this browser.</div>}
      <div className="competition-card-grid">{filtered.map(c => <CompetitionCard key={c.id} competition={c} currentUserId={currentUserId} onRemove={removeCompetition}/>)}{filtered.length === 0 && <div className="competition-empty">No competitions found.</div>}</div>
    </section>
  </main>;
}
function Stat({ icon: Icon, label, value }) { return <div className="competition-stat-card"><div className="competition-stat-top"><span>{label}</span><Icon size={18}/></div><strong>{value}</strong></div>; }
function CompetitionCard({ competition: c, currentUserId, onRemove }) {
  const isOwner = c.role === 'owner' || c.ownerId === currentUserId;
  return <article className="competition-card"><div className="competition-card-top"><div className="competition-emblem"><Trophy size={21}/></div><span className={`competition-status status-${c.status.toLowerCase().replaceAll(' ', '-')}`}>{c.status}</span></div><h3>{c.name}</h3><p className="competition-season">{c.season} <span>·</span> {c.format}</p><div className="competition-card-meta"><span><Users size={14}/>{c.teams} Teams</span><span><CalendarDays size={14}/>{c.round || 'Not started'}</span></div><div className="competition-progress-label"><span>Competition progress</span><b>{c.progress || 0}%</b></div><div className="competition-progress"><i style={{ width: `${c.progress || 0}%` }}/></div><div className="competition-card-footer"><span>{c.position && c.position !== '—' ? `Your position: ${c.position}` : 'Registration open'}</span><span>{c.next && c.next !== '—' ? `Next: ${c.next}` : 'Finished'}</span></div><div className="competition-card-actions"><Link className="competition-open-link" to={`/app/competitions/${c.id}`}>Open Competition <ArrowUpRight size={15}/></Link><button className="competition-remove-btn" onClick={() => onRemove(c)} title={isOwner ? 'Delete competition' : 'Leave competition'}><span>{isOwner ? 'Delete' : 'Leave'}</span>{isOwner ? <Trash2 size={14}/> : <LogOut size={14}/>}</button></div></article>;
}

function FloatingNumberSelect({ value, options, onChange, disabled, placeholder = 'Select quantity' }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    function handlePointerDown(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);
  return <div className={`competition-floating-select ${open ? 'is-open' : ''}`} ref={rootRef}>
    <button type="button" className="competition-floating-trigger" aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={() => setOpen(current => !current)}>
      <span>{value ? `${value} teams` : placeholder}</span>
      <ChevronRight size={15} className="competition-floating-chevron"/>
    </button>
    {open && <div className="competition-floating-menu" role="listbox" aria-label="Number of participants">
      {options.map(number => <button type="button" role="option" aria-selected={String(number) === String(value)} key={number} className={String(number) === String(value) ? 'selected' : ''} onClick={() => { onChange(String(number)); setOpen(false); }}>
        <span>{number} teams</span>{String(number) === String(value) && <CheckCircle2 size={14}/>}
      </button>)}
    </div>}
  </div>;
}

function CompetitionCreate() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [games, setGames] = useState('1');
  const [format, setFormat] = useState('single');
  const [seasonOptions, setSeasonOptions] = useState([]);
  const [seasonChoice, setSeasonChoice] = useState('current');
  const [seasonLoading, setSeasonLoading] = useState(true);
  const [seasonSource, setSeasonSource] = useState('fallback');
  const [todayISO, setTodayISO] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [allowedDays, setAllowedDays] = useState([0,1,2,3,4,5,6]);
  const [teams, setTeams] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadSeasonOptions() {
      const browserToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
      let options = buildSeasonOptions(browserToday);
      let source = 'fallback';
      let serverToday = browserToday;
      try {
        const { data, error: rpcError } = await supabase.rpc('get_competition_season_options');
        const seasonRow = Array.isArray(data) ? data[0] : data;
        if (!rpcError && seasonRow?.current_start && seasonRow?.current_end && seasonRow?.next_start && seasonRow?.next_end) {
          options = [
            { id: 'current', label: 'Current Season', start: seasonRow.current_start, end: seasonRow.current_end },
            { id: 'next', label: 'Next Season', start: seasonRow.next_start, end: seasonRow.next_end },
          ];
          source = 'supabase';
          if (typeof seasonRow.today === 'string') serverToday = seasonRow.today;
        }
      } catch {
        // Keep the 28-day anchor fallback until the Supabase migration is applied.
      }
      if (active) {
        setTodayISO(serverToday);
        setSeasonOptions(options);
        const initialSeason = options[0];
        setStartDate(initialSeason.id === 'current' && serverToday > initialSeason.start ? serverToday : initialSeason.start);
        setEndDate(initialSeason.end);
        setSeasonSource(source);
        setSeasonLoading(false);
      }
    }
    loadSeasonOptions();
    return () => { active = false; };
  }, []);

  const selectedSeason = seasonOptions.find(option => option.id === seasonChoice) || seasonOptions[0];
  const seasonMinStart = selectedSeason ? (selectedSeason.id === 'current' && todayISO > selectedSeason.start ? todayISO : selectedSeason.start) : '';
  const seasonMaxEnd = selectedSeason?.end || '';
  const start = startDate || seasonMinStart;
  const end = endDate || seasonMaxEnd;
  const capacity = useMemo(() => getCapacity({ start, end, games, format, allowedDays }), [start, end, games, format, allowedDays]);
  const options = useMemo(() => Array.from({ length: Math.max(0, (capacity.max || 0) - 1) }, (_, i) => i + 2), [capacity.max]);

  function toggleDay(day) {
    setAllowedDays(current => {
      const next = current.includes(day) ? current.filter(d => d !== day) : [...current, day].sort();
      return next;
    });
    setTeams('');
  }

  async function createCompetition() {
    setError('');
    if (!user?.id) { setError('Sign in to create a cloud competition.'); return; }
    setSaving(true);
    try {
      const cloudCompetitions = await listMyCompetitions(user.id);
      const activeCompetitionCount = cloudCompetitions.filter(c => c.status !== 'Completed' && c.status !== 'Cancelled').length;
      if (activeCompetitionCount >= MAX_ACTIVE_COMPETITIONS) throw new Error('You can have a maximum of 3 active competitions, including competitions you created and competitions you joined.');
    if (!name.trim() || !start || !end || !teams) { setError('Complete the competition name, season and participant quantity.'); return; }
    if (capacity.invalid || capacity.max < 2) { setError('The selected calendar does not have enough available days.'); return; }
    if (Number(teams) > capacity.max) { setError(`The maximum capacity for this setup is ${capacity.max} teams.`); return; }
      const id = `${slugify(name)}-${Date.now()}`;
      const { data: creatorProfile, error: profileError } = await supabase
        .from('profiles').select('club_name, friend_id, club_badge').eq('user_id', user.id).maybeSingle();
      if (profileError) throw profileError;
      if (!creatorProfile?.club_name || !creatorProfile?.friend_id || !creatorProfile?.club_badge) {
        throw new Error('Complete your club identity before creating a competition.');
      }
      const initialParticipants = buildRobotSlots(Number(teams));
      initialParticipants[0] = {
        id: `user-${user.id}`, slot: 1, type: 'real', userId: user.id,
        name: creatorProfile.club_name, clubName: creatorProfile.club_name,
        friendId: creatorProfile.friend_id, club_badge: creatorProfile.club_badge,
      };
      const competition = {
        id, name: name.trim(), season: seasonChoice === 'current' ? 'Current Season' : 'Next Season', seasonLabel: seasonChoice === 'current' ? 'Current Season' : 'Next Season',
        status: 'Registration', teams: Number(teams), progress: 0,
        format: format === 'single' ? 'Single Round' : 'Home & Away', round: 'Not started', position: '—', points: 0, next: '—',
        ownerId: user?.id || 'local-user', role: 'owner', demo: false,
        participants: initialParticipants, participantsFinalized: false,
        settings: { gamesPerDay: Number(games), format, seasonChoice, startDate: start, endDate: end, allowedWeekdays: allowedDays, excludedWeekdays: 7 - allowedDays.length, excludedDates: capacity.excludedDays, additionalDays: capacity.additionalDays, baseCapacity: capacity.base, maxParticipants: capacity.max, seasonSource },
        createdAt: new Date().toISOString(),
      };
      if (!user?.id) throw new Error('Sign in to create a cloud competition.');
      await createCloudCompetition(competition, user.id);
      navigate('/app/competitions');
    } catch (error) {
      setError(error?.message || 'Could not save the competition to Supabase. Apply the competition migration and try again.');
    } finally { setSaving(false); }
  }

  return <main className="competition-create competition-scroll">
    <header className="competition-page-heading competition-create-heading"><div className="competition-heading-copy"><span className="competition-eyebrow"><Trophy size={13}/> LIONTACTIC LEAGUES</span><h1>Create Competition</h1><p>Configure your league. Participant capacity is calculated automatically.</p></div></header>
    <section className="competition-panel competition-form-panel competition-form-panel-wide">
      <div className="competition-section-heading competition-create-card-heading"><div><h2>Basic Information</h2><p>Give your competition an identity.</p></div></div>
      <label className="competition-field">Competition name<input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Lion League Season 03"/></label>

      <div className="competition-field competition-season-compact">
        <div className="competition-season-heading"><span>Season</span><small>{selectedSeason ? `${formatSeasonDate(selectedSeason.start)} – ${formatSeasonDate(selectedSeason.end)}` : 'Loading season dates…'}</small></div>
        <div className="competition-season-switch" role="group" aria-label="Competition season">
          {seasonOptions.map(option => <button type="button" key={option.id} className={seasonChoice===option.id?'selected':''} onClick={()=>{setSeasonChoice(option.id);setStartDate(option.id==='current' && todayISO>option.start ? todayISO : option.start);setEndDate(option.end);setTeams('');}} disabled={seasonLoading}>
            <span>{option.id==='current'?'Current':'Next'}</span><small>{formatSeasonDate(option.start)} – {formatSeasonDate(option.end)}</small>
          </button>)}
          {seasonLoading && <span className="competition-season-loading">Loading…</span>}
        </div>
        <div className="competition-date-grid competition-custom-season-dates">
          <label className="competition-field">Competition start<input type="date" value={start} min={seasonMinStart} max={seasonMaxEnd} disabled={!selectedSeason || seasonLoading} onChange={e=>{setStartDate(e.target.value);if(endDate && e.target.value>endDate)setEndDate(e.target.value);setTeams('');}}/></label>
          <label className="competition-field">Competition end<input type="date" value={end} min={start || seasonMinStart} max={seasonMaxEnd} disabled={!selectedSeason || seasonLoading} onChange={e=>{setEndDate(e.target.value);setTeams('');}}/></label>
        </div>
        <small className="competition-field-hint">{seasonSource==='supabase' ? 'Dates synchronized with Supabase. Past dates in the current season are unavailable.' : 'Season dates use the configured 28-day cycle. Past dates are unavailable for the current season.'}</small>
      </div>

      <div className="competition-create-options-grid">
        <div className="competition-field"><span>Games per day</span><div className="competition-choice-row"><button type="button" className={games==='1'?'selected':''} onClick={()=>{setGames('1');setTeams('');}}>1 game per day</button><button type="button" className={games==='2'?'selected':''} onClick={()=>{setGames('2');setTeams('');}}>2 games per day</button></div></div>
        <div className="competition-field"><span>Competition format</span><div className="competition-choice-row"><button type="button" className={format==='single'?'selected':''} onClick={()=>{setFormat('single');setTeams('');}}>Single round</button><button type="button" className={format==='double'?'selected':''} onClick={()=>{setFormat('double');setTeams('');}}>Home & away</button></div></div>
      </div>

      <div className="competition-field"><div className="competition-weekday-heading"><span>Match days</span><small>Select the weekdays when matches can take place.</small></div><div className="competition-weekday-grid">{WEEKDAYS.map(day=><label key={day.key} className={`competition-weekday ${allowedDays.includes(day.key)?'selected':''}`}><input type="checkbox" checked={allowedDays.includes(day.key)} onChange={()=>toggleDay(day.key)}/><span>{day.short}</span></label>)}</div></div>

      <div className="competition-participant-capacity-row">
        <div className="competition-field"><span>Number of participants</span><FloatingNumberSelect value={teams} options={options} onChange={setTeams} disabled={!capacity.max || capacity.max < 2} placeholder={capacity.max ? 'Select quantity' : 'Not enough available days'}/><small className="competition-field-hint">Maximum allowed: <strong>{capacity.max ?? '—'}</strong> participants</small></div>
        <div className="competition-inline-capacity"><span>Maximum capacity</span><strong>{capacity.max ?? '—'}</strong><small>teams</small></div>
      </div>
      {error && <div className="competition-form-error"><AlertCircle size={15}/>{error}</div>}
      <div className="competition-form-actions"><button className="competition-secondary-btn" onClick={()=>navigate('/app/competitions')}>Cancel</button><button className="competition-primary-btn" onClick={createCompetition} disabled={saving || seasonLoading || !name.trim() || !teams || !start || !end || !capacity.max || Number(teams)>capacity.max}>{saving?'Creating...':'Create Competition'} <ChevronRight size={16}/></button></div>
    </section>
  </main>;
}

function CompetitionWorkspace() {
  const { competitionId } = useParams(); const location = useLocation();
  const { user } = useAuth();
  const [clubProfile, setClubProfile] = useState(null);
  const [comp, setComp] = useState(() => readCompetitions().find(c=>c.id===competitionId) || null);
  useEffect(() => {
    let active = true;
    async function loadCompetition() {
      const { data, error } = await supabase.from('competition_records').select('id, owner_id, data').eq('id', String(competitionId)).maybeSingle();
      if (!active) return;
      if (error) { console.error('Could not load competition:', error); return; }
      if (data) setComp({ ...data.data, id: data.id, ownerId: data.owner_id, role: data.owner_id === user?.id ? 'owner' : 'participant', currentUserId: user?.id, demo: false });
    }
    loadCompetition(); return () => { active = false; };
  }, [competitionId, user?.id]);
  useEffect(() => {
    let active = true;
    async function loadCreatorProfile() {
      if (!comp?.ownerId) { setClubProfile(null); return; }
      const { data, error } = await supabase
        .rpc('get_competition_creator_identity', { p_competition_id: String(comp.id) });
      if (!active) return;
      if (error) {
        console.error('Could not load competition creator profile:', error);
        setClubProfile(null);
      } else setClubProfile(Array.isArray(data) ? (data[0] || null) : (data || null));
    }
    loadCreatorProfile();
    return () => { active = false; };
  }, [user?.id, comp?.id, comp?.ownerId]);
  const inAdmin = false; // Admin Panel is no longer a standalone page.
  const page = location.pathname.split('/').filter(Boolean).at(-1);
  const activeLabel = inAdmin ? (adminTabs.find(t=>t.to===page)?.label || 'Overview') : (mainTabs.find(t=>t.to===page)?.label || 'Dashboard');
  if (!comp) return <main className="competition-workspace"><div className="competition-empty">Loading competition or no access to this competition.</div></main>;
  return <main className="competition-workspace competition-scroll">
    <nav className="competition-main-nav">
      <Link className="competition-nav-back" to="/app/competitions"><ArrowLeft size={15}/><span>Competitions</span></Link>
      {mainTabs.map(t=>{const Icon=t.icon; const to=`/app/competitions/${competitionId}${t.to?`/${t.to}`:''}`; return <NavLink key={t.to} to={to} end={t.end} className={({isActive})=>`${isActive?'active':''} ${t.admin?'admin-nav-link':''}`}><Icon size={16}/><span>{t.label}</span></NavLink>;})}
    </nav>
    {inAdmin ? <AdminArea competitionId={competitionId} page={page}/> : <CompetitionContent page={page} competition={comp} clubProfile={clubProfile}/>}
  </main>;
}


const MATCHES_STORAGE_PREFIX = 'liontactic-match-schedule-v1:';
function readCompetitionMatches(competition) {
  if (!competition?.id) return [];
  try { return JSON.parse(localStorage.getItem(MATCHES_STORAGE_PREFIX + competition.id) || '[]'); }
  catch { return []; }
}
function writeCompetitionMatches(competition, matches) {
  if (!competition?.id) return;
  localStorage.setItem(MATCHES_STORAGE_PREFIX + competition.id, JSON.stringify(matches));
  saveCompetitionSharedState(competition.id, matches, readClosedRounds(competition)).catch(error => console.error('Could not publish shared fixtures:', error));
}
async function loadSharedMatches(competition) {
  if (!competition?.id) return [];
  try { const state = await loadCompetitionSharedState(competition.id); const fixtures = Array.isArray(state.fixtures) ? state.fixtures : [];
    localStorage.setItem(MATCHES_STORAGE_PREFIX + competition.id, JSON.stringify(fixtures));
    if (state.closed_rounds) localStorage.setItem(`liontactic-closed-rounds-v1:${competition.id}`, JSON.stringify(state.closed_rounds));
    return fixtures;
  } catch (error) { console.error('Could not load shared fixtures:', error); return readCompetitionMatches(competition); }
}
function makeRoundRobinSchedule(competition) {
  const members = getCompetitionParticipants(competition).map((p, i) => ({
    id: p.id || `slot-${p.slot || i + 1}`,
    slot: Number(p.slot || i + 1),
    name: p.type === 'robot' ? `Robot ${p.slot || i + 1}` : (p.clubName || p.club_name || p.name || `Team ${p.slot || i + 1}`),
  }));
  if (members.length < 2) return [];

  // An odd number of real participants receives one additional named robot.
  // This is a real fixture participant (not a BYE): every opponent receives
  // an automatic 3–0 win, already validated by the system.
  if (members.length % 2 === 1) {
    const robotSlot = Math.max(...members.map(team => Number(team.slot) || 0)) + 1;
    members.push({
      id: `${competition.id}-robot-aurora`,
      slot: robotSlot,
      name: 'Robot Aurora',
      isAutomaticOpponent: true,
    });
  }

  const homeAway = competition?.settings?.format === 'double'
    || /home.?&.?away|double/i.test(competition?.format || '');

  // Shuffle the initial order once. The circle method then guarantees that
  // every pair meets exactly once during the first leg.
  const pool = members.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const fixed = pool[0];
  let rotating = pool.slice(1);
  const totalRounds = pool.length - 1;
  const venue = new Map();

  const start = competition?.settings?.startDate || new Date().toISOString().slice(0, 10);
  const end = competition?.settings?.endDate || start;
  const allowed = competition?.settings?.allowedWeekdays?.length
    ? competition.settings.allowedWeekdays : [0, 1, 2, 3, 4, 5, 6];
  const dateList = [];
  const cursor = new Date(`${start}T12:00:00`);
  const endDate = new Date(`${end}T12:00:00`);
  while (cursor <= endDate && dateList.length < 90) {
    if (allowed.includes(cursor.getDay())) dateList.push(cursor.toISOString().slice(0, 10));
    cursor.setDate(cursor.getDate() + 1);
  }
  if (!dateList.length) dateList.push(start);

  const requiredRoundCount = totalRounds * (homeAway ? 2 : 1);
  const availableRoundCapacity = dateList.length * Math.max(
    1, Math.min(2, Number(competition?.settings?.gamesPerDay || 1))
  );
  if (availableRoundCapacity < requiredRoundCount) {
    throw new Error(
      `The selected dates allow ${availableRoundCapacity} rounds, but this format requires ${requiredRoundCount}. Extend the competition dates or allow more games per day.`
    );
  }

  // gamesPerDay means how many complete league rounds (one fixture per team)
  // may be played on the same permitted date.
  const gamesPerDay = Math.max(1, Math.min(2, Number(competition?.settings?.gamesPerDay || 1)));
  const dateForRound = roundNumber => dateList[Math.min(
    Math.floor((roundNumber - 1) / gamesPerDay),
    dateList.length - 1
  )];

  const isRobotOne = team => Number(team?.slot) === 1
    || /^robot[\s_-]*1$/i.test(String(team?.name || ''))
    || String(team?.id || '').toLowerCase() === 'robot-1';

  const getState = id => venue.get(id) || { home: 0, away: 0, last: null };
  const orientationCost = (home, away) => {
    const h = getState(home.id);
    const a = getState(away.id);
    // First balance total home/away counts, then avoid repeating the same
    // venue in consecutive rounds. A tiny random tie-break keeps draws varied.
    return Math.abs((h.home + 1) - h.away) * 10
      + Math.abs(a.home - (a.away + 1)) * 10
      + (h.last === 'home' ? 2 : 0)
      + (a.last === 'away' ? 2 : 0)
      + Math.random() * 0.05;
  };

  const recordVenue = (home, away) => {
    const h = getState(home.id);
    const a = getState(away.id);
    venue.set(home.id, { home: h.home + 1, away: h.away, last: 'home' });
    venue.set(away.id, { home: a.home, away: a.away + 1, last: 'away' });
  };

  const rounds = [];
  for (let r = 0; r < totalRounds; r++) {
    const lineup = [fixed, ...rotating];
    const pairings = [];
    for (let i = 0; i < lineup.length / 2; i++) {
      const first = lineup[i];
      const second = lineup[lineup.length - 1 - i];
      if (first.virtual || second.virtual) continue;
      let home = first;
      let away = second;

      // Robot 1 alternates home/away every round in which it plays.
      // This is compatible with the round-robin pairing rotation.
      if (isRobotOne(first) || isRobotOne(second)) {
        const creatorIsHome = isRobotOne(first);
        const desiredHome = r % 2 === 0;
        if (creatorIsHome !== desiredHome) [home, away] = [away, home];
      } else if (orientationCost(away, home) < orientationCost(home, away)) {
        [home, away] = [away, home];
      }

      pairings.push({ home, away, number: i + 1 });
      recordVenue(home, away);
    }

    rounds.push(pairings.map(({ home, away, number }) => {
      const automaticWin = Boolean(home.isAutomaticOpponent || away.isAutomaticOpponent);
      const realTeamIsHome = !home.isAutomaticOpponent;
      return {
        id: `${competition.id}-r${r + 1}-m${number}-leg1`,
        round: r + 1,
        number,
        leg: 1,
        homeId: home.id,
        awayId: away.id,
        homeName: home.name,
        awayName: away.name,
        date: dateForRound(r + 1),
        status: automaticWin ? 'Completed' : 'Scheduled',
        score: automaticWin ? (realTeamIsHome ? '3 - 0' : '0 - 3') : null,
        evidence: [],
        scheduleTime: null,
        isAutomaticWin: automaticWin,
        automaticWinReason: automaticWin ? 'Opponent is the competition robot' : null,
        validatedAt: automaticWin ? new Date().toISOString() : null,
        validatedBy: automaticWin ? 'system' : null,
        createdAt: new Date().toISOString(),
      };
    }));

    rotating = [rotating[rotating.length - 1], ...rotating.slice(0, -1)];
  }

  const firstLeg = rounds.flat();
  if (!homeAway) return firstLeg;

  // Return leg reuses exactly the same pairings, with home and away reversed.
  const returnLeg = firstLeg.map(match => ({
    ...match,
    id: `${match.id}-return`,
    round: match.round + totalRounds,
    leg: 2,
    homeId: match.awayId,
    awayId: match.homeId,
    homeName: match.awayName,
    awayName: match.homeName,
    date: dateForRound(match.round + totalRounds),
    status: match.isAutomaticWin ? 'Completed' : 'Scheduled',
    score: match.isAutomaticWin
      ? (match.score === '3 - 0' ? '0 - 3' : '3 - 0')
      : null,
    evidence: [],
    scheduleTime: null,
    isAutomaticWin: Boolean(match.isAutomaticWin),
    automaticWinReason: match.automaticWinReason || null,
    validatedAt: match.isAutomaticWin ? new Date().toISOString() : null,
    validatedBy: match.isAutomaticWin ? 'system' : null,
    createdAt: new Date().toISOString(),
  }));

  return firstLeg.concat(returnLeg);
}

function CompetitionContent({ page, competition, clubProfile }) {
  if (page==='calendar') return <CalendarPage competition={competition} clubProfile={clubProfile}/>;
  if (page==='matches') return <MatchesPage competition={competition} clubProfile={clubProfile}/>;
  if (page==='standings') return <StandingsPage competition={competition} clubProfile={clubProfile}/>;
  if (page==='participants') return <ParticipantsPage competition={competition} clubProfile={clubProfile}/>;
  if (page==='history' || page==='admin') return <DashboardPage competition={competition} clubProfile={clubProfile}/>;
  return <DashboardPage competition={competition} clubProfile={clubProfile}/>;
}
function creatorClubName(profile) { return profile?.club_name?.trim() || 'Robot 1'; }
function displayTeamName(name, id, profile) {
  const isCreator = String(id || '').toLowerCase() === 'robot-1'
    || /^robot[\s_-]*1$/i.test(String(name || ''));
  return isCreator ? creatorClubName(profile) : (name || 'Unknown club');
}
function MemberBadge({ member, creatorProfile, size = 42 }) {
  if (Number(member?.slot) === 1) return <CreatorBadge profile={creatorProfile} size={size}/>;
  if (member?.club_badge) return <div className="competition-club-badge competition-real-club-badge creator-badge-frame"><ClubBadge design={member.club_badge} clubName={member.clubName || member.club_name || member.name} size={size}/></div>;
  return <div className="competition-club-badge"><ShieldCheck size={size > 50 ? 28 : 18}/></div>;
}
function CreatorBadge({ profile, size = 42 }) {
  if (!profile?.club_badge) return <div className="competition-club-badge"><ShieldCheck size={size > 50 ? 28 : 18}/></div>;
  return <div className="competition-club-badge competition-real-club-badge creator-badge-frame"><ClubBadge design={profile.club_badge} clubName={profile.club_name} size={size}/></div>;
}
function DashboardPage({ competition, clubProfile }) {
  const [fixtures, setFixtures] = useState(() => readCompetitionMatches(competition));
  useEffect(() => {
    loadSharedMatches(competition).then(setFixtures);
    const refresh = () => loadSharedMatches(competition).then(setFixtures);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [competition?.id]);

  const closedRounds = readClosedRounds(competition);
  const closedRoundNumbers = new Set(Object.keys(closedRounds).map(Number));
  const members = getCompetitionParticipants(competition)
    .slice()
    .sort((a, b) => Number(a.slot || 0) - Number(b.slot || 0));
  const me = currentCompetitionMember(competition, members);
  const myFixtures = me ? fixtures.filter(match => fixtureBelongsToMember(match, me)) : [];
  const scoreOf = match => String(match.score || '').match(/^\s*(\d+)\s*[-:]\s*(\d+)\s*$/);
  const validated = fixtures.filter(match => match.isAutomaticWin || isFixtureValidated(match));
  const myValidated = myFixtures.filter(match => match.isAutomaticWin || isFixtureValidated(match));
  const myPending = myFixtures.filter(match => !match.isAutomaticWin && !isFixtureValidated(match)
    && !['rescheduled', 'reschedule approved', 'reschedule_approved'].includes(String(match.status || '').toLowerCase())
    && String(match.conflictRequest?.status || '').toLowerCase() !== 'accepted');
  const nextMatch = myFixtures
    .filter(match => !match.isAutomaticWin && !isFixtureValidated(match)
      && !['rescheduled', 'reschedule approved', 'reschedule_approved'].includes(String(match.status || '').toLowerCase())
      && String(match.conflictRequest?.status || '').toLowerCase() !== 'accepted')
    .slice()
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || Number(a.round) - Number(b.round))[0];

  const standings = members.map((member, index) => {
    const id = member.id || `slot-${member.slot || index + 1}`;
    const row = { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 };
    fixtures.forEach(match => {
      // Official standings, including automatic 3–0 wins, update only after the creator closes the round.
      if (!closedRoundNumbers.has(Number(match.round))) return;
      if (!match.isAutomaticWin && !isFixtureValidated(match)) return;
      const home = memberFixtureIds(member).includes(String(match.homeId || ''));
      const away = memberFixtureIds(member).includes(String(match.awayId || ''));
      if (!home && !away) return;
      const parsed = scoreOf(match);
      if (!parsed) return;
      const gf = Number(home ? parsed[1] : parsed[2]);
      const ga = Number(home ? parsed[2] : parsed[1]);
      row.played += 1;
      row.goalsFor += gf;
      row.goalsAgainst += ga;
      if (gf > ga) row.wins += 1;
      else if (gf === ga) row.draws += 1;
      else row.losses += 1;
    });
    return {
      id, slot: Number(member.slot || index + 1),
      club: member.type === 'robot' ? `Robot ${member.slot || index + 1}`
        : (member.clubName || member.club_name || member.name || `Team ${member.slot || index + 1}`),
      ...row, points: row.wins * 3 + row.draws,
      goalDifference: row.goalsFor - row.goalsAgainst,
    };
  }).sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference
    || b.goalsFor - a.goalsFor || a.slot - b.slot);
  const myStanding = me ? standings.find(row => Number(row.slot) === Number(me.slot)) : null;
  const position = myStanding ? standings.indexOf(myStanding) + 1 : '—';

  const rounds = [...new Set(fixtures.map(match => Number(match.round)).filter(Number.isFinite))].sort((a,b) => a-b);
  const currentRound = rounds.find(round => !closedRoundNumbers.has(round)) || rounds.at(-1) || 1;
  const currentFixtures = fixtures.filter(match => Number(match.round) === currentRound);
  const currentCompleted = currentFixtures.filter(match => match.isAutomaticWin || isFixtureValidated(match)).length;
  const currentRescheduled = currentFixtures.filter(match => getCalendarFixtureStatus(match) === 'Rescheduled').length;
  const currentPending = Math.max(0, currentFixtures.length - currentCompleted - currentRescheduled);
  const latestResults = myValidated.slice().sort((a,b) =>
    String(b.validatedAt || b.date || '').localeCompare(String(a.validatedAt || a.date || ''))
  ).slice(0, 3);
  const topThree = standings.slice(0, 3);
  const formatDate = value => {
    if (!value) return 'Date not set';
    const [year, month, day] = String(value).split('-');
    return day && month ? `${day}/${month}` : value;
  };
  const getName = (id, fallback) => {
    const member = memberForFixtureId(members,id);
    if (Number(member?.slot) === 1 || id === 'robot-1') return creatorClubName(clubProfile);
    return member?.type === 'robot' ? `Robot ${member.slot}` : (member?.clubName || member?.club_name || member?.name || fallback || 'Unknown');
  };
  const getMember = id => memberForFixtureId(members,id) || null;
  const scoreLabel = match => {
    const parsed = scoreOf(match);
    return parsed ? `${parsed[1]} – ${parsed[2]}` : '— X —';
  };
  const outcome = match => {
    const parsed = scoreOf(match);
    if (!parsed) return '';
    const homeScore = Number(parsed[1]), awayScore = Number(parsed[2]);
    const mine = me && memberFixtureIds(me).includes(String(match.homeId || '')) ? homeScore : awayScore;
    const opponent = me && memberFixtureIds(me).includes(String(match.homeId || '')) ? awayScore : homeScore;
    return mine > opponent ? 'Win' : mine === opponent ? 'Draw' : 'Loss';
  };

  return <div className="competition-content">
    <div className="competition-stat-grid competition-stat-grid-four">
      <Stat icon={Medal} label="Your Position" value={myStanding ? `${position}${position===1?'st':position===2?'nd':position===3?'rd':'th'}` : '—'} />
      <Stat icon={Trophy} label="Your Points" value={myStanding?.points ?? 0} />
      <Stat icon={Swords} label="Matches Played" value={myStanding?.played ?? 0} />
      <Stat icon={Clock3} label="Pending Matches" value={myPending.length} />
    </div>
    <div className="competition-dashboard-grid">
      <section className="competition-panel next-match-panel">
        <div className="competition-section-heading"><div><h2>Next Match</h2></div><span className="competition-status status-scheduled">{nextMatch ? 'Upcoming' : 'No upcoming match'}</span></div>
        {nextMatch ? <div className="competition-matchup">
          <div className={`competition-club ${(Number(getMember(nextMatch.homeId)?.slot) === 1 || nextMatch.homeId === 'robot-1' || /^Robot\s*1$/i.test(nextMatch.homeName || '')) ? 'competition-club-creator' : ''}`}><MemberBadge member={getMember(nextMatch.homeId)} creatorProfile={clubProfile} size={76}/><strong>{getName(nextMatch.homeId, nextMatch.homeName)}</strong><small>Home</small></div>
          <div className="competition-versus"><b>VS</b><span>{formatDate(nextMatch.date)} · {nextMatch.scheduleTime || competition?.settings?.timeWindow || 'Time to be arranged'}</span></div>
          <div className={`competition-club ${(Number(getMember(nextMatch.awayId)?.slot) === 1 || nextMatch.awayId === 'robot-1' || /^Robot\s*1$/i.test(nextMatch.awayName || '')) ? 'competition-club-creator' : ''}`}><MemberBadge member={getMember(nextMatch.awayId)} creatorProfile={clubProfile} size={76}/><strong>{getName(nextMatch.awayId, nextMatch.awayName)}</strong><small>Away</small></div>
        </div> : <div className="competition-empty-state">No upcoming fixtures found.</div>}
      </section>
      <section className="competition-panel round-progress-panel">
        <div className="competition-section-heading"><div><h2>Current Round</h2><p>Round {String(currentRound).padStart(2,'0')} · Match status</p></div><span className="competition-round-number">{String(currentRound).padStart(2,'0')}</span></div>
        <div className="competition-round-progress"><strong>{currentCompleted} <small>/ {currentFixtures.length}</small></strong><span>matches validated</span></div>
        <div className="competition-progress"><i style={{width:`${currentFixtures.length ? (currentCompleted/currentFixtures.length)*100 : 0}%`}}/></div>
        <div className="competition-mini-stats"><span>{currentCompleted} Validated</span><span>{currentPending} Pending</span><span>{currentRescheduled} Rescheduled</span></div>
      </section>
      <section className="competition-panel dashboard-results">
        <div className="competition-section-heading"><div><h2>Latest Results</h2></div><Link to={`/app/competitions/${competition.id}/matches`}>View all <ChevronRight size={14}/></Link></div>
        {latestResults.length ? latestResults.map(match => <ResultRow key={match.id}
          home={getName(match.homeId, match.homeName)} away={getName(match.awayId, match.awayName)}
          score={scoreLabel(match)} status={outcome(match)}/>) : <div className="competition-empty-state">No validated results yet.</div>}
      </section>
      <section className="competition-panel dashboard-top-three">
        <div className="competition-section-heading"><div><h2>Top 3</h2></div><Link to={`/app/competitions/${competition.id}/standings`}>Standings <ChevronRight size={14}/></Link></div>
        {topThree.map((row, index) => <div className="competition-top-row" key={row.id}><b className={index===0?'gold':''}>{String(index+1).padStart(2,'0')}</b><span>{row.club}</span><strong>{row.points} pts</strong></div>)}
        {!topThree.length && <div className="competition-empty-state">Standings will appear when participants are added.</div>}
      </section>
    </div>
  </div>;
}
function ResultRow({home,away,score,status}) { return <div className="competition-result-row"><div><b>{home}</b><span>vs</span><b>{away}</b></div><strong>{score}</strong><em className={status==='Win'?'result-win':'result-draw'}>{status}</em></div>; }

function readClosedRounds(competition) {
  try { return JSON.parse(localStorage.getItem(`liontactic-closed-rounds-v1:${competition?.id}`) || '{}'); }
  catch { return {}; }
}
function writeClosedRounds(competition, closed) {
  if (competition?.id) { localStorage.setItem(`liontactic-closed-rounds-v1:${competition.id}`, JSON.stringify(closed)); saveCompetitionSharedState(competition.id, readCompetitionMatches(competition), closed).catch(error => console.error('Could not publish closed rounds:', error)); }
}

function isFixtureValidated(match) {
  // A score (including the default 0-0) is never proof that a match was played.
  // Only an explicit creator validation with a real numeric score is official.
  const status = String(match?.status || '').trim().toLowerCase();
  const rescheduleStatus = String(match?.conflictRequest?.status || '').trim().toLowerCase();
  const isRescheduled = ['reschedule approved', 'rescheduled', 'reschedule_approved'].includes(status)
    || rescheduleStatus === 'accepted';
  if (isRescheduled || !match?.validatedAt || !['completed', 'validated'].includes(status)) return false;
  const score = String(match?.score || '').match(/^\s*(\d+)\s*[-:]\s*(\d+)\s*$/);
  return Boolean(score);
}

function getCalendarFixtureStatus(match) {
  const normalized = String(match?.status || '').trim().toLowerCase();
  if (['reschedule approved', 'rescheduled', 'reschedule_approved'].includes(normalized) || String(match?.conflictRequest?.status || '').toLowerCase() === 'accepted') return 'Rescheduled';
  if (isFixtureValidated(match)) return 'Validated';
  // Every fixture that has not been officially validated remains visible as
  // Under analysis, including scheduled, pending and review-requested matches.
  return 'Under analysis';
}

function CalendarPage({competition, clubProfile}) {
  const [matches,setMatches]=useState(()=>readCompetitionMatches(competition));
  const [round,setRound]=useState(1);
  const [page,setPage]=useState(0);
  const [selected,setSelected]=useState(null);
  const [closedRounds,setClosedRounds]=useState(()=>readClosedRounds(competition));
  const [calendarNotice,setCalendarNotice]=useState('');
  const isOwner=competition?.role==='owner' || competition?.ownerId==='local-user';
  const currentUserId=competition?.currentUserId;
  const members=getCompetitionParticipants(competition);
  const myMember=currentCompetitionMember(competition, members);
  useEffect(()=>{loadSharedMatches(competition).then(setMatches);setSelected(null);setRound(1);setPage(0);loadCompetitionSharedState(competition.id).then(state=>setClosedRounds(state.closed_rounds||{})).catch(()=>setClosedRounds(readClosedRounds(competition)));},[competition?.id]);
  const rounds=[...new Set(matches.map(m=>Number(m.round)).filter(Number.isFinite))].sort((a,b)=>a-b);
  const roundMatches=matches.filter(m=>Number(m.round)===round).slice().sort((a,b)=>Number(a.number||0)-Number(b.number||0));
  const refresh=()=>loadSharedMatches(competition).then(setMatches);
  const validatedCount = roundMatches.filter(isFixtureValidated).length;
  const canCloseRound = roundMatches.length > 0 && validatedCount === roundMatches.length;
  const closeCurrentRound=async()=>{
    if (!isOwner || !canCloseRound) { setCalendarNotice(`Round ${String(round).padStart(2,'0')} cannot be closed. Validate all ${roundMatches.length} matches first (${validatedCount}/${roundMatches.length} validated).`); return; }
    const next={...closedRounds,[round]:{closedAt:new Date().toISOString(),closedBy:currentUserId||competition?.ownerId||'local-user',updatedAt:new Date().toISOString()}};
    try { await saveCompetitionSharedState(competition.id,matches,next); writeClosedRounds(competition,next); setClosedRounds(next); setCalendarNotice(`Round ${String(round).padStart(2,'0')} closed.`); }
    catch(error){setCalendarNotice(error.message||'Could not close this round.');}
  };
  const updateClosedRound=async()=>{
    if (!isOwner || !closedRounds[round]) return;
    const latest=await loadSharedMatches(competition); setMatches(latest);
    const next={...closedRounds,[round]:{...closedRounds[round],updatedAt:new Date().toISOString()}};
    try { await saveCompetitionSharedState(competition.id,latest,next); writeClosedRounds(competition,next);setClosedRounds(next);setCalendarNotice('Round data refreshed.'); } catch(error){setCalendarNotice(error.message||'Could not update round.');}
  };
  const generate=async()=>{
    try { const generated=makeRoundRobinSchedule(competition); if(!generated.length){setCalendarNotice('At least two participants are required.');return;}
      await saveCompetitionSharedState(competition.id,generated,{}); writeCompetitionMatches(competition,generated); setMatches(generated);setRound(1);setPage(0);setCalendarNotice('Fixtures published to all participants.');
    } catch(error){setCalendarNotice(error?.message||'Could not publish fixtures.');}
  };
  if(selected) return <MatchDetailsPage competition={competition} match={selected} onBack={()=>{setSelected(null);refresh();}} onUpdate={refresh}/>;
  const totalPages=Math.max(1,Math.ceil(roundMatches.length/5));
  const visible=roundMatches.slice(page*5,(page+1)*5);
  const roundDate=roundMatches[0]?.date ? new Date(`${roundMatches[0].date}T12:00:00`).toLocaleDateString() : 'Schedule pending';
  const maxRound=Math.max(1,...rounds);
  const nameFor=(id,fallback)=>{const m=memberForFixtureId(members,id);return Number(m?.slot)===1?creatorClubName(clubProfile):(m?.type==='robot'?`Robot ${m.slot}`:(m?.clubName||m?.club_name||m?.name||fallback||'Unknown'));};
  const badgeFor=(id)=>{const m=memberForFixtureId(members,id);return <MemberBadge member={m} creatorProfile={clubProfile} size={30}/>;};
  return <div className="competition-content calendar-page-v17">
    {matches.length===0 ? <>
      <section className="competition-panel calendar-roundbar-v17"><div className="standings-titlebar calendar-heading-match"><div className="standings-title-mark"><CalendarDays size={19}/></div><div className="standings-title-copy"><span>LEAGUE FIXTURES</span><h1>Match Calendar</h1></div></div>{isOwner&&<button className="competition-primary-btn calendar-generate-v16" onClick={generate}><Sparkles size={15}/> Generate fixtures</button>}</section>
      <section className="competition-panel"><div className="calendar-empty-state"><CalendarDays size={30}/><b>Fixtures have not been generated yet</b><span>{isOwner?'Generate the round-robin schedule when ready.':'The competition creator has not generated the fixtures yet.'}</span></div></section>
    </> : <>
      <section className="competition-panel calendar-roundbar-v17"><div className="standings-titlebar calendar-heading-match"><div className="standings-title-mark"><CalendarDays size={19}/></div><div className="standings-title-copy"><span>LEAGUE FIXTURES</span><h1>Match Calendar</h1></div></div>
        <div className="calendar-round-center-v17"><button className="competition-icon-btn" onClick={()=>{setRound(v=>Math.max(1,v-1));setPage(0);}} disabled={round<=1}><ChevronLeft size={17}/></button><div className="calendar-round-label-v17"><strong>ROUND {String(round).padStart(2,'0')}</strong><span>{roundDate}</span></div><button className="competition-icon-btn" onClick={()=>{setRound(v=>Math.min(maxRound,v+1));setPage(0);}} disabled={round>=maxRound}><ChevronRight size={17}/></button></div>
        <span className="competition-status status-scheduled calendar-round-count-v17">Round {round} of {maxRound}</span></section>
      <section className="competition-panel calendar-single-list"><div className="calendar-single-list-head"><div><span>ROUND FIXTURES</span><b>{roundMatches.length} matches</b></div><div className="calendar-single-pager"><button className="competition-icon-btn" onClick={()=>setPage(v=>Math.max(0,v-1))} disabled={page===0}><ChevronLeft size={16}/></button><small>{page+1} / {totalPages}</small><button className="competition-icon-btn" onClick={()=>setPage(v=>Math.min(totalPages-1,v+1))} disabled={page>=totalPages-1}><ChevronRight size={16}/></button></div></div>
        <div className="calendar-single-rows">{visible.map((m)=>{const own=isOwner||Boolean(myMember&&fixtureBelongsToMember(m,myMember));const status=getCalendarFixtureStatus(m);const parsed=String(m.score||'').match(/^\s*(\d+)\s*[-:]\s*(\d+)/);const score=status==='Rescheduled'?'NDA':(isFixtureValidated(m)||m.isAutomaticWin)?`${parsed?.[1]||'0'} x ${parsed?.[2]||'0'}`:'— x —';return <div className={`calendar-shared-fixture ${own?'':'is-locked'}`} key={m.id}><time>{m.date?new Date(`${m.date}T12:00:00`).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}):'—'}</time><div className="calendar-home-team">{badgeFor(m.homeId)}<b className="calendar-side-team">{nameFor(m.homeId,m.homeName)}</b></div><strong className={`calendar-inline-score ${status==='Rescheduled'?'is-rescheduled':''}`}>{score}</strong><div className="calendar-away-team"><b className="calendar-side-team">{nameFor(m.awayId,m.awayName)}</b>{badgeFor(m.awayId)}</div>{own?<button className="competition-icon-btn" title="Match details" onClick={()=>setSelected(m)}><ChevronRight size={16}/></button>:<span className="calendar-match-locked" title="Only participants in this match can open details"><Ban size={15}/></span>}</div>;})}</div>
        {roundMatches.length===0&&<div className="calendar-empty-state">No matches in this round.</div>}
      </section>
      {isOwner&&<div className="calendar-round-actions">{!closedRounds[round]?<div className="calendar-close-round-control"><button className="competition-primary-btn" onClick={closeCurrentRound} disabled={!canCloseRound}><CheckCircle2 size={15}/>Close current round</button><span className={`calendar-validation-count ${canCloseRound?'is-ready':'is-blocked'}`}>{validatedCount}/{roundMatches.length} matches validated</span></div>:<><span className="competition-status status-completed"><CheckCircle2 size={13}/> Round closed</span><button className="competition-primary-btn calendar-update-round-btn" onClick={updateClosedRound}><RefreshCw size={15}/>Update</button></>}</div>}
    </>}
    {calendarNotice&&<div className="competition-toast" role="status">{calendarNotice}<button onClick={()=>setCalendarNotice('')}>×</button></div>}
  </div>;
}

function MatchesPage({competition, clubProfile}) {
  const [matches,setMatches]=useState(()=>readCompetitionMatches(competition));
  const [selected,setSelected]=useState(null);
  const [step,setStep]=useState(1);
  useEffect(()=>{loadSharedMatches(competition).then(setMatches);setSelected(null);setStep(1);},[competition?.id]);
  const refresh=()=>loadSharedMatches(competition).then(setMatches);

  // Each account sees only fixtures associated with its own participant slot.
  const myMembers=getCompetitionParticipants(competition);
  const myParticipant=currentCompetitionMember(competition,myMembers);
  const myMatches=myParticipant ? matches.filter(match=>fixtureBelongsToMember(match,myParticipant)).slice().sort((a,b)=>(Number(a.round||0)-Number(b.round||0)) || (Number(a.leg||1)-Number(b.leg||1)) || (Number(a.number||0)-Number(b.number||0))) : [];

  const pageSize=5;
  const totalSteps=Math.max(1,Math.ceil(myMatches.length/pageSize));
  const currentStep=Math.min(step,totalSteps);
  const stepMatches=myMatches.slice((currentStep-1)*pageSize,currentStep*pageSize);
  const memberFor=(id)=>memberForFixtureId(myMembers,id);
  const nameForMy=(id,fallback)=>{const member=memberFor(id);return Number(member?.slot)===1?(member.clubName||member.club_name||clubProfile?.club_name||'Robot 1'):(member?.type==='robot'?`Robot ${member.slot}`:(member?.clubName||member?.club_name||member?.name||fallback||'Unknown'));};

  if(selected) return <MatchDetailsPage competition={competition} match={selected} onBack={()=>{setSelected(null);refresh();}} onUpdate={refresh}/>;

  return <div className="competition-content my-matches-content">
    <section className="competition-panel calendar-roundbar-v17 my-match-stepbar">
      <div className="standings-titlebar calendar-heading-match">
        <div className="standings-title-mark"><Swords size={19}/></div>
        <div className="standings-title-copy"><span>YOUR FIXTURES</span><h1>My Match</h1></div>
      </div>
      <span className="my-match-stepbar-spacer" aria-hidden="true" />
    </section>
    {myMatches.length>0?<section className="competition-panel calendar-single-list my-match-calendar-list"><div className="calendar-single-list-head"><div><span>YOUR FIXTURES</span><b>{myMatches.length} matches</b></div><div className="calendar-single-pager my-match-step-pager"><button className="competition-icon-btn" onClick={()=>setStep(value=>Math.max(1,value-1))} disabled={currentStep<=1} aria-label="Previous step"><ChevronLeft size={16}/></button><small>STEP {currentStep} / {totalSteps}</small><button className="competition-icon-btn" onClick={()=>setStep(value=>Math.min(totalSteps,value+1))} disabled={currentStep>=totalSteps} aria-label="Next step"><ChevronRight size={16}/></button></div></div><div className="calendar-single-rows">{stepMatches.map(match=>{const score=String(match.score||'').match(/^\s*(\d+)\s*[-:]\s*(\d+)/);const status=getCalendarFixtureStatus(match);const final=isFixtureValidated(match)||match.isAutomaticWin;const scoreLabel=status==='Rescheduled'?'NDA':final?`${score?.[1]||'0'} x ${score?.[2]||'0'}`:'— x —';return <div className="calendar-shared-fixture" key={match.id}><time>{match.date?new Date(`${match.date}T12:00:00`).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}):'—'}</time><div className="calendar-home-team"><MemberBadge member={memberFor(match.homeId)} creatorProfile={clubProfile} size={34}/><b className="calendar-side-team">{nameForMy(match.homeId,match.homeName)}</b></div><strong className={`calendar-inline-score ${status==='Rescheduled'?'is-rescheduled':''}`}>{scoreLabel}</strong><div className="calendar-away-team"><b className="calendar-side-team">{nameForMy(match.awayId,match.awayName)}</b><MemberBadge member={memberFor(match.awayId)} creatorProfile={clubProfile} size={34}/></div><button className="competition-icon-btn" title="Match details" onClick={()=>setSelected(match)}><ChevronRight size={16}/></button></div>;})}</div></section>:<section className="competition-panel my-match-empty"><Swords size={28}/><b>No matches to display</b><span>You have no fixtures in this competition yet.</span></section>}
  </div>;
}
function Fixture({match,number,onOpen,showDate=false,clubProfile}) {
  const status = getCalendarFixtureStatus(match);
  const validated = isFixtureValidated(match);
  const [homeGoals,awayGoals] = String(match.score||'').split(/\s*[-:]\s*/).slice(0,2);
  const matchDate = match.date ? new Date(`${match.date}T12:00:00`).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}) : '—';
  const score = status === 'Rescheduled'
    ? 'NDA - NDA'
    : (validated || match.isAutomaticWin)
      ? `${homeGoals ?? '0'} X ${awayGoals ?? '0'}`
      : '— X —';
  const scoreClass = status === 'Rescheduled' ? 'fixture-score fixture-score-na'
    : (validated || match.isAutomaticWin) ? 'fixture-score fixture-score-result'
    : 'fixture-score fixture-score-pending';

  if(showDate) return <div className="competition-fixture my-match-fixture-row">
    <span className="fixture-number">{String(number).padStart(2,'0')}</span>
    <time className="my-match-fixture-date">{matchDate}</time>
    <b className="my-match-team my-match-home">{displayTeamName(match.homeName||match[0], match.homeId, clubProfile)}</b>
    <strong className={scoreClass}>{score}</strong>
    <b className="my-match-team my-match-away">{displayTeamName(match.awayName||match[1], match.awayId, clubProfile)}</b>
    {match.isAutomaticWin
      ? null
      : <button className="competition-icon-btn" title="Match details" onClick={onOpen}><ChevronRight size={16}/></button>}
  </div>;

  return <div className="competition-fixture">
    <span className="fixture-number">{String(number).padStart(2,'0')}</span>
    <div className="fixture-teams"><b>{displayTeamName(match.homeName||match[0], match.homeId, clubProfile)}</b><span>vs</span><b>{displayTeamName(match.awayName||match[1], match.awayId, clubProfile)}</b></div>
    <strong className={scoreClass}>{score}</strong>
    {match.isAutomaticWin
      ? null
      : <button className="competition-icon-btn" title="Match details" onClick={onOpen}><ChevronRight size={16}/></button>}
  </div>;
}
function MatchDetailsPage({competition,match,onBack,onUpdate}) {
  const [localMatch,setLocalMatch]=useState(match);
  const [message,setMessage]=useState('');
  const [homeScore,setHomeScore]=useState((String(match.score||'').match(/^\s*(\d+)/)||[])[1]||'');
  const [awayScore,setAwayScore]=useState((String(match.score||'').match(/[-:]\s*(\d+)/)||[])[1]||'');
  const isOwner=competition?.role==='owner'||competition?.ownerId==='local-user';
  const participants=getCompetitionParticipants(competition);
  const meId=competition?.currentUserId||competition?.ownerId||'local-user';
  const homeParticipant=memberForFixtureId(participants,localMatch.homeId);
  const awayParticipant=memberForFixtureId(participants,localMatch.awayId);
  const isHome=!isOwner&&homeParticipant&&memberUserId(homeParticipant)===meId;
  const isAway=!isOwner&&awayParticipant&&memberUserId(awayParticipant)===meId;
  const isValidated=isFixtureValidated(localMatch);
  const proposals=Array.isArray(localMatch.submissions)?localMatch.submissions:[];
  const persistCreator=async(patch)=>{
    const all=await loadSharedMatches(competition);const next=all.map(m=>m.id===localMatch.id?{...m,...patch}:m);
    const state=await loadCompetitionSharedState(competition.id);await saveCompetitionSharedState(competition.id,next,state.closed_rounds||{});
    localStorage.setItem(MATCHES_STORAGE_PREFIX+competition.id,JSON.stringify(next));setLocalMatch({...localMatch,...patch});onUpdate?.();
  };
  const submit=async(action,payload)=>{
    try { await submitCompetitionMatchAction(competition.id,localMatch.id,action,{...payload,submittedBy:meId,submittedAt:new Date().toISOString()});
      const latest=await loadSharedMatches(competition);const updated=latest.find(m=>m.id===localMatch.id);if(updated)setLocalMatch(updated);onUpdate?.();setMessage('Submission sent to the competition creator.');
    } catch(error){setMessage(error.message||'Could not submit this request.');}
  };
  const proposeResult=()=>{
    if(homeScore===''||awayScore===''){setMessage('Enter both teams’ scores.');return;}
    const score=`${homeScore} - ${awayScore}`;
    if(isOwner){persistCreator({score,status:'Under review',creatorProposal:{score,submittedAt:new Date().toISOString()}}).then(()=>setMessage('Proposed final result saved for validation.')).catch(e=>setMessage(e.message));}
    else submit('result_proposal',{score,side:isHome?'home':'away'});
  };
  const validate=async()=>{if(homeScore===''||awayScore===''){setMessage('Enter the final score before validating.');return;}const finalScore=`${homeScore} - ${awayScore}`;try{await persistCreator({score:finalScore,status:'Completed',validatedAt:new Date().toISOString(),validatedBy:meId});setMessage('Final result validated and shared.');}catch(e){setMessage(e.message||'Could not validate result.');}};
  const resetReschedule=async()=>{try{await persistCreator({status:'Scheduled',conflictRequest:null});setMessage('Rescheduling reset. The original fixture is active again.');}catch(e){setMessage(e.message||'Could not reset rescheduling.');}};
  const acceptReschedule=async()=>{try{await persistCreator({status:'Reschedule approved',conflictRequest:{...(localMatch.conflictRequest||{}),status:'Accepted',acceptedAt:new Date().toISOString(),acceptedBy:meId}});setMessage('Rescheduling accepted.');}catch(e){setMessage(e.message||'Could not accept reschedule.');}};
  const pendingClaims=proposals.filter(p=>['reschedule_request','victory_claim','rules_claim','result_review_request'].includes(p.action));
  const resultProposals=proposals.filter(p=>p.action==='result_proposal');
  const mySide=isHome?'home':(isAway?'away':null);
  const alreadySubmitted=Boolean(mySide&&resultProposals.some(p=>p.side===mySide||p.submittedBy===meId));
  return <div className="competition-content match-details-content">
    <section className="competition-panel match-detail-panel"><div className="match-detail-topline"><button className="competition-secondary-btn match-back-btn" onClick={onBack}><ArrowLeft size={15}/> Back to matches</button><div className="match-detail-heading"><span>LEAGUE FIXTURE</span><h1>Round {match.round} · Match {match.number}</h1></div><div className="match-detail-status"><span className={`competition-status status-${(localMatch.status||'Scheduled').toLowerCase().replaceAll(' ','-')}`}>{localMatch.status||'Scheduled'}</span><span>{localMatch.date}</span></div></div>
      <div className="match-detail-teams"><div><span>HOME</span><b>{localMatch.homeName}</b></div><strong>{getCalendarFixtureStatus(localMatch)==='Rescheduled'?'NDA - NDA':(localMatch.score||'VS')}</strong><div><span>AWAY</span><b>{localMatch.awayName}</b></div></div><div className="match-detail-window"><Clock3 size={15}/> Scheduling window configured by competition admin</div></section>
    {isOwner?<div className="match-detail-grid match-role-grid">
      <section className="competition-panel match-action-panel"><h3>Home team proposal</h3>{resultProposals.filter(p=>p.side==='home').map((p,i)=><div className="match-proposal-card" key={i}><b>{p.score}</b><small>{new Date(p.submittedAt).toLocaleString()}</small></div>)}{!resultProposals.some(p=>p.side==='home')&&<p>No home result submitted.</p>}</section>
      <section className="competition-panel match-action-panel"><h3>Away team proposal</h3>{resultProposals.filter(p=>p.side==='away').map((p,i)=><div className="match-proposal-card" key={i}><b>{p.score}</b><small>{new Date(p.submittedAt).toLocaleString()}</small></div>)}{!resultProposals.some(p=>p.side==='away')&&<p>No away result submitted.</p>}</section>
      <section className="competition-panel match-action-panel"><h3>Final result</h3><div className="match-score-fields"><input type="number" min="0" value={homeScore} onChange={e=>setHomeScore(e.target.value)} placeholder="HOME"/><span>–</span><input type="number" min="0" value={awayScore} onChange={e=>setAwayScore(e.target.value)} placeholder="AWAY"/></div><button className="competition-primary-btn" onClick={proposeResult} disabled={isValidated}>Save final proposal</button><button className="competition-primary-btn" onClick={validate} disabled={isValidated}>Validate general result</button>{isValidated&&<small className="match-validated-note">Validated result: {localMatch.score}</small>}</section>
      <section className="competition-panel match-action-panel"><h3>Claims & reschedule</h3>{pendingClaims.length?pendingClaims.map((p,i)=><div className="match-proposal-card" key={i}><b>{p.action.replaceAll('_',' ')}</b><small>{p.reason||p.note||'Participant request'} · {new Date(p.submittedAt).toLocaleString()}</small></div>):<p>No pending claims.</p>}<button className="competition-primary-btn" disabled={!pendingClaims.some(p=>p.action==='reschedule_request')||localMatch.conflictRequest?.status==='Accepted'} onClick={acceptReschedule}>Accept Reschedule</button>{localMatch.conflictRequest?.status==='Accepted'&&<button className="competition-secondary-btn" onClick={resetReschedule}>Reset reschedule</button>}</section>
    </div>:<div className="match-detail-grid match-role-grid">
      {(isHome||isAway)&&<section className="competition-panel match-action-panel"><h3>{isHome?'Home team actions':'Away team actions'}</h3>{isHome?<><p>Request a schedule change or ask the creator to review a result.</p><button className="competition-secondary-btn" disabled={isValidated} onClick={()=>submit('reschedule_request',{reason:'Home team requested rescheduling'})}><CalendarClock size={15}/> Request reschedule</button><button className="competition-secondary-btn" disabled={isValidated} onClick={()=>submit('result_review_request',{reason:'Home team requests result review'})}><Flag size={15}/> Request result review</button></>:<><p>Report a missed scheduling window or a rule violation.</p><button className="competition-secondary-btn" disabled={isValidated} onClick={()=>submit('victory_claim',{reason:'Home team did not schedule the match'})}><Trophy size={15}/> Claim victory</button><button className="competition-secondary-btn" disabled={isValidated} onClick={()=>submit('rules_claim',{reason:'Away team alleges rule violation / reschedule issue'})}><Flag size={15}/> Report rule violation</button></>}</section>}
      {(isHome||isAway)&&<section className="competition-panel match-action-panel match-result-panel"><h3>Proposed match result</h3><p>Enter the score for the creator to compare and validate.</p><div className="match-score-fields"><input aria-label="Home goals" type="number" min="0" value={homeScore} disabled={isValidated} onChange={e=>setHomeScore(e.target.value)} placeholder="HOME"/><span>–</span><input aria-label="Away goals" type="number" min="0" value={awayScore} disabled={isValidated} onChange={e=>setAwayScore(e.target.value)} placeholder="AWAY"/></div><button className="competition-primary-btn" onClick={proposeResult} disabled={isValidated||alreadySubmitted}>Submit result</button>{alreadySubmitted&&<small className="match-validated-note">Your result proposal has already been submitted.</small>}{isValidated&&<small className="match-validated-note">The creator has validated this result.</small>}</section>}
      {!(isHome||isAway)&&<section className="competition-panel match-action-panel"><Ban size={22}/><h3>Match details locked</h3><p>Only the home team, away team and competition creator can access this match.</p></section>}
    </div>}
    {message&&<div className="competition-toast" role="status">{message}<button onClick={()=>setMessage('')}>×</button></div>}
  </div>;
}

function StandingsPage({ competition, clubProfile }) {
  const [page, setPage] = useState(0);
  const [fixtureRows, setFixtureRows] = useState(() => readCompetitionMatches(competition));
  const [closedRounds, setClosedRounds] = useState(() => readClosedRounds(competition));
  useEffect(() => { loadSharedMatches(competition).then(setFixtureRows); loadCompetitionSharedState(competition.id).then(state => setClosedRounds(state.closed_rounds || {})).catch(() => {}); }, [competition?.id]);
  const allParticipants = getCompetitionParticipants(competition)
    .slice()
    .sort((a, b) => Number(a.slot || 0) - Number(b.slot || 0));

  // The official table is derived from validated fixtures only. Local preview data
  // is read from the same match store used by Calendar and Match Details.
  const closedRoundNumbers = new Set(Object.keys(closedRounds).map(Number));
  const buildStandings = (includedRounds) => allParticipants.map((member, index) => {
    const row = { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, recent: [] };
    const memberId = member.id || `slot-${member.slot || index + 1}`;
    const chronological = fixtureRows
      .filter(match => includedRounds.has(Number(match.round)))
      .slice()
      .sort((a,b) => (a.round-b.round) || String(a.date||'').localeCompare(String(b.date||'')));
    chronological.forEach(match => {
      const aliases = new Set(memberFixtureIds(member));
      const isHome = aliases.has(String(match.homeId || ''));
      const isAway = aliases.has(String(match.awayId || ''));
      if (!isHome && !isAway) return;
      const status = String(match.status || '').trim().toLowerCase();
      if (!isFixtureValidated(match)) {
        const conflictStatus = String(match?.conflictRequest?.status || '').trim().toLowerCase();
        if (status.includes('reschedul') || conflictStatus === 'accepted'
          || status === 'pending' || status === 'scheduled') row.recent.push('pending');
        else if (status.includes('review') || status.includes('analysis')
          || status.includes('approved') || status === '') row.recent.push('analysis');
        return;
      }
      const score = String(match.score || '').match(/^\s*(\d+)\s*[-:]\s*(\d+)\s*$/);
      if (!score) return;
      const homeGoals = Number(score[1]), awayGoals = Number(score[2]);
      const gf = isHome ? homeGoals : awayGoals;
      const ga = isHome ? awayGoals : homeGoals;
      row.played += 1; row.goalsFor += gf; row.goalsAgainst += ga;
      if (gf > ga) { row.wins += 1; row.recent.push('W'); }
      else if (gf === ga) { row.draws += 1; row.recent.push('D'); }
      else { row.losses += 1; row.recent.push('L'); }
    });
    const goalDifference = row.goalsFor - row.goalsAgainst;
    return {
      id: memberId,
      slot: Number(member.slot || index + 1),
      club: Number(member.slot) === 1 ? creatorClubName(clubProfile) : (member.type === 'robot'
        ? `Robot ${member.slot || index + 1}`
        : (member.clubName || member.club_name || member.name || `Team ${member.slot || index + 1}`)),
      ...row, goalDifference, points: row.wins * 3 + row.draws,
      recent: row.recent.slice(-5),
    };
  }).sort((a, b) =>
    b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor || a.slot - b.slot
  ).map((row, index) => ({ ...row, position: index + 1 }));

  const standings = buildStandings(closedRoundNumbers);
  const latestClosedRound = closedRoundNumbers.size ? Math.max(...closedRoundNumbers) : null;
  const previousRoundNumbers = new Set([...closedRoundNumbers].filter(round => round !== latestClosedRound));
  const previousStandings = latestClosedRound === null ? [] : buildStandings(previousRoundNumbers);
  const previousPositions = new Map(previousStandings.map(row => [row.id, row.position]));
  const standingsWithMovement = standings.map(row => {
    const previousPosition = previousPositions.get(row.id);
    return { ...row, previousPosition, movement: previousPosition == null ? 'same' : row.position < previousPosition ? 'up' : row.position > previousPosition ? 'down' : 'same' };
  });

  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(standings.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleRows = standingsWithMovement.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const firstPosition = standings.length ? currentPage * pageSize + 1 : 0;
  const lastPosition = Math.min((currentPage + 1) * pageSize, standings.length);
  const formLabel = (item) => {
    const raw = typeof item === 'string' ? item : (item?.result || item?.status || item?.outcome || '');
    const normalized = String(raw).toLowerCase();
    if (['w','win','won','victory','victory_home','victory_away'].includes(normalized)) return {letter:'W',type:'win',label:'Win'};
    if (['d','draw','tie','tied'].includes(normalized)) return {letter:'D',type:'draw',label:'Draw'};
    if (['l','loss','lost','defeat'].includes(normalized)) return {letter:'L',type:'loss',label:'Loss'};
    if (['pending','scheduled','postponed','rescheduled','reschedule approved','reschedule requested'].includes(normalized)) return {letter:'P',type:'pending',label:'Pending'};
    if (['review','under review','analysis','in_review'].includes(normalized)) return {letter:'A',type:'analysis',label:'Under analysis'};
    return {letter:'–',type:'empty',label:'No result'};
  };

  return <div className="competition-content standings-content">
    <section className="competition-panel standings-panel standings-panel-paginated">
      <div className="standings-titlebar">
        <div className="standings-title-mark"><Trophy size={19}/></div>
        <div className="standings-title-copy">
          <span>LEAGUE RANKING</span>
          <h1>League Table</h1>
        </div>
        <div className="standings-page-controls">
          <button type="button" className="competition-icon-btn" onClick={() => setPage(value => Math.max(0, value - 1))} disabled={currentPage === 0} aria-label="Previous standings page"><ChevronLeft size={18}/></button>
          <strong>{String(firstPosition).padStart(2,'0')}–{String(lastPosition).padStart(2,'0')}</strong>
          <button type="button" className="competition-icon-btn" onClick={() => setPage(value => Math.min(pageCount - 1, value + 1))} disabled={currentPage >= pageCount - 1} aria-label="Next standings page"><ChevronRight size={18}/></button>
        </div>
      </div>
      <div className="competition-table-wrap standings-brazil-table-wrap">
        <table className="competition-table standings-brazil-table">
          <thead><tr>{['#','Club','PTS','P','W','D','L','GF','GA','GD','Last 5'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {visibleRows.map(row=><tr key={row.id} className={row.position<=3?'top-position':row.position>standings.length-3?'bottom-position':''}>
              <td className="standings-rank-cell"><b className="table-rank">{row.position}</b>{row.movement === 'up' ? <ArrowUp size={14} className="standings-movement-up" title={`Up from ${row.previousPosition}`} aria-label="Moved up"/> : row.movement === 'down' ? <ArrowDown size={14} className="standings-movement-down" title={`Down from ${row.previousPosition}`} aria-label="Moved down"/> : <Minus size={13} className="standings-movement-same" title="Same position" aria-label="Same position"/>}</td>
              <td className="table-club standings-club-cell">{(() => { const member = allParticipants.find(item => (item.id || `slot-${item.slot}`) === row.id); return Number(member?.slot) === 1 ? <ClubBadge design={clubProfile?.club_badge || 'royal-lion'} clubName={clubProfile?.club_name} size={32}/> : member?.club_badge ? <ClubBadge design={member.club_badge} clubName={member.clubName || member.club_name || row.club} size={32}/> : <span className="standings-robot-mark"><BotIcon/></span>; })()}<strong>{row.club}</strong></td>
              <td className="standings-points">{row.points}</td>
              <td>{row.played}</td><td>{row.wins}</td><td>{row.draws}</td><td>{row.losses}</td>
              <td>{row.goalsFor}</td><td>{row.goalsAgainst}</td>
              <td>{row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}</td>
              <td><div className="standings-form-list">{Array.from({length:5},(_,i)=>{
                const result = row.recent[i] !== undefined ? formLabel(row.recent[i]) : {letter:'–',type:'empty',label:'No result recorded'};
                return <span key={i} className={`standings-form-dot ${result.type}`} title={result.label}>{result.letter}</span>;
              })}</div></td>
            </tr>)}
            {visibleRows.length === 0 && <tr><td colSpan="11" className="standings-empty">No participant slots have been configured yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="standings-legend">
        <span><i className="win"/>W <b>Win</b></span>
        <span><i className="draw"/>D <b>Draw</b></span>
        <span><i className="loss"/>L <b>Loss</b></span>
        <span><i className="pending"/>P <b>Pending</b></span>
        <span><i className="analysis"/>A <b>Under analysis</b></span>
      </div>
      <div className="competition-table-legend"><span>PTS Points</span><span>P Played</span><span>GF Goals for</span><span>GA Goals against</span><span>GD Goal difference</span></div>
      {pageCount > 1 && <div className="standings-bottom-navigation">
        <button type="button" className="competition-secondary-btn" onClick={() => setPage(value => Math.max(0, value - 1))} disabled={currentPage === 0}><ChevronLeft size={15}/> Previous</button>
        <div className="standings-page-dots" aria-label={`Page ${currentPage + 1} of ${pageCount}`}>
          {Array.from({length:pageCount},(_,index)=><button key={index} type="button" className={index===currentPage?'active':''} onClick={()=>setPage(index)} aria-label={`Go to ranking page ${index+1}`}/>)}
        </div>
        <button type="button" className="competition-secondary-btn" onClick={() => setPage(value => Math.min(pageCount - 1, value + 1))} disabled={currentPage >= pageCount - 1}>Next <ChevronRight size={15}/></button>
      </div>}
    </section>
  </div>;
}
function ParticipantsPage({ competition, clubProfile }) {
  const { user } = useAuth();
  const currentUserId = user?.id || 'local-user';
  const isCreator = competition?.role === 'owner' || competition?.ownerId === currentUserId;
  const [members, setMembers] = useState(() => getCompetitionParticipants(competition));
  const [inviteId, setInviteId] = useState('');
  const [inviteMessage, setInviteMessage] = useState('');
  const [copiedFriendId, setCopiedFriendId] = useState('');
  const [page, setPage] = useState(0);
  const todayISO = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const total = Number(competition?.teams || competition?.settings?.maxParticipants || 0);
  const isStarted = Boolean(competition?.settings?.startDate && todayISO >= competition.settings.startDate);
  const robotCount = members.filter(member => member.type === 'robot').length;
  const pageRanges = total <= 23 ? [[1, total]] : total <= 45 ? [[1, 23], [24, total]] : [[1, 23], [24, 45], [46, total]];
  const safePage = Math.min(page, Math.max(0, pageRanges.length - 1));
  const [rangeStart, rangeEnd] = pageRanges[safePage] || [1, 0];
  const visibleMembers = members.filter(member => {
    const slot = Number(member.slot || 0);
    return slot >= rangeStart && slot <= rangeEnd;
  });

  useEffect(() => {
    let updated = finalizeCompetitionParticipants(competition, todayISO);
    const slots = getCompetitionParticipants(updated);
    if (!updated.participantsFinalized) updated = { ...updated, participants: slots };
    setMembers(updated.participants || slots);
    if (updated !== competition && !competition.demo) saveCompetitionUpdate(updated);
  }, [competition?.id]);

  useEffect(() => {
    if (!inviteMessage) return undefined;
    const timeoutId = window.setTimeout(() => setInviteMessage(''), 3200);
    return () => window.clearTimeout(timeoutId);
  }, [inviteMessage]);

  async function sendInvite(event) {
    event.preventDefault();
    if (!isCreator) { setInviteMessage('Only the competition creator can invite participants.'); return; }
    const normalizedId = inviteId.trim();
    if (!normalizedId) { setInviteMessage('Enter a Top Eleven Friend ID or Supabase User ID.'); return; }
    if (robotCount === 0) { setInviteMessage('There are no available robot slots in this competition.'); return; }
    try {
      await sendCloudCompetitionInvite(competition.id, normalizedId);
      setInviteId('');
      setInviteMessage('Invitation sent. The slot remains available until the invited player accepts.');
    } catch (error) {
      console.error('Could not send competition invitation:', error);
      setInviteMessage(error.message || 'Could not send the invitation.');
    }
  }

  const navigationTile = (direction) => (
    <button
      type="button"
      className={`competition-participant-card participants-page-tile ${direction}`}
      onClick={() => setPage(current => direction === 'next' ? Math.min(current + 1, pageRanges.length - 1) : Math.max(current - 1, 0))}
      aria-label={direction === 'next' ? 'Next participant page' : 'Previous participant page'}
    >
      {direction === 'previous' ? <><ChevronRight className="participants-page-arrow participants-page-arrow-back" size={18}/><b>Voltar</b></> : <><b>Seguir</b><ChevronRight size={18}/></>}
    </button>
  );

  return <div className="competition-content participants-content">
    {isCreator && !isStarted && robotCount > 0 && <section className="participants-invite-section">
      <div className="participants-invite-heading">
        <div className="participants-invite-heading-icon"><Mail size={17}/></div>
        <div>
          <h2>Invite Participants</h2>
          <p>Invite friends using their Top Eleven Friend ID or Supabase User ID.</p>
        </div>
        <span className="participants-invite-owner-tag"><ShieldCheck size={12}/> CREATOR ONLY</span>
      </div>
      <form className="participants-add-form participants-invite-form participants-invite-form-always" onSubmit={sendInvite}>
        <input value={inviteId} onChange={event => setInviteId(event.target.value)} placeholder="Enter Top Eleven Friend ID or Supabase User ID" aria-label="Friend ID or Supabase User ID" autoComplete="off"/>
        <button className="competition-primary-btn" type="submit" disabled={!inviteId.trim() || robotCount === 0}><UserPlus size={13}/> Invite</button>
      </form>
    </section>}
    {inviteMessage && <div className={`participants-invite-toast ${inviteMessage.startsWith('Invitation recorded') ? 'success' : ''}`} role="status">
      <span>{inviteMessage}</span>
      <button type="button" onClick={() => setInviteMessage('')} aria-label="Dismiss notification">×</button>
    </div>}
    <div className="competition-participant-grid">
      {safePage > 0 && navigationTile('previous')}
      {visibleMembers.map((member,index) => {
        const isCreatorSlot = Number(member.slot) === 1 && Boolean(clubProfile?.club_name);
        const isRobot = member.type === 'robot' && !isCreatorSlot;
        const memberClubName = isCreatorSlot ? clubProfile.club_name : (member.clubName || member.club_name || member.name);
        return <div className={`competition-participant-card ${isRobot?'is-robot':'is-real'}`} key={member.id || `${member.type}-${member.slot || index+1}`}>
          <div className={`competition-club-badge ${isCreatorSlot ? 'participant-creator-badge' : ''}`}>{isCreatorSlot ? <ClubBadge design={clubProfile.club_badge || 'royal-lion'} clubName={clubProfile.club_name} size={42}/> : member.club_badge ? <ClubBadge design={member.club_badge} clubName={memberClubName} size={42}/> : isRobot?<BotIcon/>:<ShieldCheck/>}</div>
          <div><b>{isRobot?`Robot ${member.slot || index+1}`:(memberClubName || `Team ${member.slot || index+1}`)}</b>{!isRobot && (isCreatorSlot ? clubProfile?.friend_id : (member.friendId || member.friend_id)) ? (()=>{const friendId=isCreatorSlot?clubProfile.friend_id:(member.friendId||member.friend_id);return <button type="button" className={`participant-friend-id ${copiedFriendId === friendId ? 'copied' : ''}`} title="Copy Top Eleven Friend ID" onClick={async()=>{try{await navigator.clipboard.writeText(friendId);setCopiedFriendId(friendId);window.setTimeout(()=>setCopiedFriendId(''),1600);}catch{setInviteMessage('Could not copy the Friend ID. Please select and copy it manually.');}}}><span>{friendId}</span><Copy size={11}/><em>{copiedFriendId === friendId ? 'Copied!' : 'Copy'}</em></button>;})() : <small>{isRobot?'Waiting for participant':(member.name || 'Registered participant')}</small>}</div>
          <span>#{member.slot || index+1}</span>
        </div>;
      })}
      {safePage < pageRanges.length - 1 && navigationTile('next')}
    </div>
    {members.length===0 && <div className="competition-empty">No participant slots are configured for this competition.</div>}
  </div>;
}

function BotIcon(){return <Users size={17}/>;}
function HistoryPage(){return <div className="competition-content"><PageHeading title="History" subtitle="Public results and competition updates."/><section className="competition-panel"><div className="competition-timeline">{[['Today, 18:42','Round 05 · Lion FC 2–0 Eagle FC','Result validated'],['Today, 16:15','Round 05 · Wolf FC vs Shark FC','Under review'],['Yesterday, 21:08','Round 04 · Tiger FC 1–1 Lion FC','Result validated'],['Yesterday, 14:30','Round 04 · Falcon FC vs Panther FC','Match rescheduled']].map((e,i)=><div className="competition-timeline-item" key={i}><i/><div><small>{e[0]}</small><b>{e[1]}</b><span>{e[2]}</span></div></div>)}</div></section></div>}
function PageHeading({title,subtitle}){return <div className="competition-content-heading"><div><h2>{title}</h2><p>{subtitle}</p></div></div>}

function AdminArea({competitionId,page}) {const active=adminTabs.some(t=>t.to===page)?page:'overview';return <div className="competition-admin-area"><div className="competition-admin-heading"><div><div className="competition-eyebrow"><ShieldCheck size={14}/> ADMINISTRATION</div><h2>Admin Panel</h2><p>Manage competition operations and review pending actions.</p></div><span className="competition-admin-tag">ADMIN ACCESS</span></div><div className="competition-admin-layout"><nav className="competition-admin-nav">{adminTabs.map(t=>{const Icon=t.icon;return <NavLink key={t.to} to={`/app/competitions/${competitionId}/admin/${t.to}`} className={({isActive})=>isActive?'active':''}><Icon size={16}/>{t.label}</NavLink>})}</nav><div className="competition-admin-content"><AdminSection page={active}/></div></div></div>}
function AdminSection({page}){const content={overview:{title:'Administration overview',sub:'Your competition control center.',stats:[['04','Awaiting review'],['02','Conflict requests'],['01','Pending W.O.'],['03','Open actions']]},'match-review':{title:'Match Review',sub:'Review submitted evidence and validate match results.',stats:[['04','Awaiting review']]},conflicts:{title:'Conflicts',sub:'Review rescheduling requests and pending match conflicts.',stats:[['02','Open requests']]},participants:{title:'Participants Management',sub:'Manage entries, invitations and competition membership.',stats:[['16','Registered teams']]},calendar:{title:'Calendar Management',sub:'Manage rounds, matchdays and recovery dates.',stats:[['24','Round days']]},settings:{title:'Competition Settings',sub:'Review format, schedule, rules, GRL and prizes.',stats:[['2','Games per day'],['Home & Away','Format']]},'audit-logs':{title:'Audit Logs',sub:'Administrative actions and decisions.',stats:[['28','Recorded events']]}}[page];return <><div className="competition-section-heading"><div><h3>{content.title}</h3><p>{content.sub}</p></div><button className="competition-secondary-btn"><SlidersHorizontal size={14}/> Filters</button></div><div className="competition-admin-stats">{content.stats.map(s=><div key={s[1]}><strong>{s[0]}</strong><span>{s[1]}</span></div>)}</div><div className="competition-admin-queue"><div className="competition-section-heading"><div><h3>{page==='overview'?'Needs your attention':content.title}</h3><p>Illustrative interface · sample data</p></div><span className="competition-count">DEMO</span></div>{(page==='conflicts'?[['Lion FC vs Wolf FC','Reschedule request · 2 days ago','Review'],['Tiger FC vs Eagle FC','Scheduling conflict · Today','Review']]:page==='participants'?[['Lion FC','Participant · Active','Manage'],['Tiger FC','Participant · Active','Manage']]:page==='calendar'?[['Round 05','December 15 · Current round','Open calendar'],['Recovery period','Last 4 days · Reserved','Review']]:page==='settings'?[['Competition format','Home & Away · 2 games per day','Edit settings'],['Scoring rules','Win 3 · Draw 1 · Loss 0','Edit rules']]:page==='audit-logs'?[['Result validated','Admin · Today 18:42','Details'],['Match rescheduled','Admin · Yesterday 14:30','Details']]:[['Lion FC vs Tiger FC','Evidence submitted · Awaiting admin','Review match'],['Dragon FC vs Shark FC','Result screenshot · AI analysis complete','Review match'],['Falcon FC vs Panther FC','Dispute received · Awaiting admin','Review match']]).map((r,i)=><div className="competition-admin-row" key={i}><div><b>{r[0]}</b><span>{r[1]}</span></div><button className="competition-secondary-btn">{r[2]} <ChevronRight size={14}/></button></div>)}</div></>}

export default function Competitions(){return <Routes><Route index element={<CompetitionHub/>}/><Route path="create" element={<CompetitionCreate/>}/><Route path=":competitionId/*" element={<CompetitionWorkspace/>}/></Routes>;}
