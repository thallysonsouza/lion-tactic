import { useEffect, useState, type FormEvent } from 'react'
import { Bell, ChevronDown, ChevronLeft, ChevronRight, Menu, Search, Shield, X, BadgeCheck, Pencil } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { ClubBadge, CLUB_BADGE_OPTIONS } from '../club-badges/ClubBadge'
import './Header.css'

type HeaderProps = { onMenuClick: () => void; activeTitle: string; displayName: string; email: string }

export function Header({ onMenuClick, activeTitle, displayName, email }: HeaderProps) {
  const { user } = useAuth()
  const initials = displayName.slice(0, 2).toUpperCase()
  const [menuOpen, setMenuOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [clubName, setClubName] = useState('')
  const [friendId, setFriendId] = useState('')
  const [badge, setBadge] = useState('emerald-dragon')

  async function openEditor() {
    setMenuOpen(false); setEditing(true); setError(''); setSuccess(''); setLoading(true)
    if (user && supabase) {
      const { data, error: queryError } = await supabase.from('profiles').select('club_name, friend_id, club_badge').eq('user_id', user.id).maybeSingle()
      if (queryError) setError('Could not load your club profile. Please try again.')
      else { setClubName(data?.club_name ?? ''); setFriendId(data?.friend_id ?? ''); setBadge(data?.club_badge ?? 'emerald-dragon') }
    }
    setLoading(false)
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setSuccess('')
    const name = clubName.trim(); const id = friendId.trim()
    if (name.length < 2) { setError('Enter a valid club name.'); return }
    if (!/^[a-zA-Z0-9_-]{3,40}$/.test(id)) { setError('Friend ID must contain 3–40 letters, numbers, hyphens or underscores.'); return }
    if (!user || !supabase) return
    setSaving(true)
    try {
      const values = { club_name: name, friend_id: id, club_badge: badge }
      const { data, error: updateError } = await supabase.from('profiles').update(values).eq('user_id', user.id).select('user_id')
      if (updateError) throw updateError
      if (!data?.length) { const { error: insertError } = await supabase.from('profiles').insert({ user_id: user.id, ...values }); if (insertError) throw insertError }
      setSuccess('Club identity updated successfully.')
    } catch (e) { setError((e instanceof Error ? e.message : 'Could not save your club profile.') + ' Check your Supabase profile permissions.') }
    finally { setSaving(false) }
  }

  const badgeIndex = Math.max(0, CLUB_BADGE_OPTIONS.findIndex((item) => item.id === badge))
  const moveBadge = (delta: number) => setBadge(CLUB_BADGE_OPTIONS[(badgeIndex + delta + CLUB_BADGE_OPTIONS.length) % CLUB_BADGE_OPTIONS.length].id)

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: MouseEvent) => { if (!(event.target as HTMLElement).closest('.header-profile-wrap')) setMenuOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menuOpen])

  return <>
    <header className="top-header">
      <div className="header-brand"><button className="mobile-menu-trigger icon-button" onClick={onMenuClick} aria-label="Abrir menu"><Menu size={20}/></button><div className="brand-emblem"><Shield size={20}/><span/></div><div className="brand-wordmark">LION<span>TACTIC</span><small>FOOTBALL INTELLIGENCE</small></div></div>
      <div className="header-context"><span className="context-root">WORKSPACE</span><span className="context-divider">/</span><strong>{activeTitle}</strong></div>
      <div className="header-tools"><button className="search-trigger" type="button"><Search size={16}/><span>Buscar...</span><kbd>⌘ K</kbd></button><button className="icon-button notification-button" aria-label="Notificações"><Bell size={18}/><i/></button><div className="header-divider"/>
        <div className="header-profile-wrap"><button className="profile-button" type="button" title={email} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><span className="avatar">{initials}</span><span className="profile-copy"><strong>{displayName}</strong><small>FREE PLAN</small></span><ChevronDown size={15}/></button>
          {menuOpen && <div className="header-profile-menu"><div className="profile-menu-heading"><strong>{displayName}</strong><small>{email}</small></div><button type="button" onClick={() => void openEditor()}><Pencil size={15}/> Edit Club Identity</button></div>}
        </div>
      </div>
    </header>
    {editing && <div className="club-edit-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditing(false) }}><form className="club-edit-modal" onSubmit={saveProfile}>
      <div className="club-edit-title"><div><span>ACCOUNT SETTINGS</span><h2>Edit Club Identity</h2></div><button type="button" className="club-edit-close" onClick={() => setEditing(false)} aria-label="Close"><X/></button></div>
      {loading ? <div className="club-edit-loading">LOADING PROFILE…</div> : <>
        <label>CLUB NAME<input value={clubName} onChange={(e) => setClubName(e.target.value)} maxLength={32} placeholder="Your club name"/></label>
        <label>TOP ELEVEN FRIEND ID<input value={friendId} onChange={(e) => setFriendId(e.target.value)} maxLength={40} placeholder="Your Friend ID"/></label>
        <div className="club-edit-badge"><span>CLUB BADGE</span><div className="club-edit-carousel"><button type="button" onClick={() => moveBadge(-1)} aria-label="Previous badge"><ChevronLeft/></button><div><ClubBadge design={badge} clubName={clubName || 'YOUR CLUB'} size={132}/><strong>{CLUB_BADGE_OPTIONS[badgeIndex]?.label}</strong><small>{badgeIndex + 1} / {CLUB_BADGE_OPTIONS.length}</small></div><button type="button" onClick={() => moveBadge(1)} aria-label="Next badge"><ChevronRight/></button></div><div className="club-edit-dots">{CLUB_BADGE_OPTIONS.map((item) => <button key={item.id} type="button" className={item.id === badge ? 'active' : ''} aria-label={item.label} onClick={() => setBadge(item.id)}/>)}</div></div>
        {error && <div className="club-edit-message error">{error}</div>}{success && <div className="club-edit-message success">{success}</div>}
        <button className="club-edit-save" type="submit" disabled={saving}>{saving ? 'SAVING…' : <><BadgeCheck size={17}/> SAVE CHANGES</>}</button>
      </>}
    </form></div>}
  </>
}
