import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { BadgeCheck, ChevronLeft, ChevronRight, Shield } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { ClubBadge, CLUB_BADGE_OPTIONS } from '../club-badges/ClubBadge'
import './clubProfileSetup.css'

export function ClubProfileGate({ children }: { children: ReactNode }) {
  const { user, loading, configured } = useAuth()
  const [checking, setChecking] = useState(true)
  const [required, setRequired] = useState(false)
  const [clubName, setClubName] = useState('')
  const [friendId, setFriendId] = useState('')
  const [badge, setBadge] = useState('emerald-dragon')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (loading) return
      if (!user || !supabase) { setRequired(false); setChecking(false); return }
      setChecking(true)
      const { data, error: queryError } = await supabase.from('profiles')
        .select('club_name, friend_id, club_badge').eq('user_id', user.id).maybeSingle()
      if (!alive) return
      if (queryError) {
        setError('Could not load your club profile. Apply the club identity database migration and try again.')
        setRequired(true)
      } else {
        setClubName(data?.club_name ?? '')
        setFriendId(data?.friend_id ?? '')
        setBadge(data?.club_badge ?? 'emerald-dragon')
        setRequired(!data?.club_name?.trim() || !data?.friend_id?.trim() || !data?.club_badge)
      }
      setChecking(false)
    }
    void load()
    return () => { alive = false }
  }, [user, loading])

  async function save(event: FormEvent) {
    event.preventDefault()
    setError('')
    const name = clubName.trim()
    const id = friendId.trim()
    if (name.length < 2) { setError('Enter a valid club name.'); return }
    if (!/^[a-zA-Z0-9_-]{3,40}$/.test(id)) { setError('Friend ID must contain 3–40 letters, numbers, hyphens or underscores.'); return }
    if (!user || !supabase) return
    setBusy(true)
    try {
      // Update only the three club-identity columns explicitly granted by the
      // club-identity migration. Avoid upsert here: PostgREST upsert may attempt
      // to update the primary key and updated_at as part of ON CONFLICT.
      const profileValues = { club_name: name, friend_id: id, club_badge: badge }
      const { data: updatedRows, error: updateError } = await supabase
        .from('profiles')
        .update(profileValues)
        .eq('user_id', user.id)
        .select('user_id')

      if (updateError) throw updateError

      // Profiles normally exist from the auth trigger. Create the row only
      // for older accounts that were created before that trigger was installed.
      if (!updatedRows?.length) {
        const { error: insertError } = await supabase.from('profiles').insert({
          user_id: user.id,
          ...profileValues,
        })
        if (insertError) throw insertError
      }

      setRequired(false)
    } catch (e) {
      const errorCode = (e as { code?: string })?.code
      if (errorCode === '23505') {
        setError('This Friend ID is already linked to another account.')
      } else if (errorCode === 'PGRST204' || errorCode === '42703') {
        setError('The club identity columns are missing in Supabase. Run the club identity migration from supabase/migrations, then try again.')
      } else {
        const message = e instanceof Error ? e.message : 'Could not save your club profile.'
        setError(`${message} (Check the profiles table permissions and club identity migration.)`)
      }
    } finally { setBusy(false) }
  }

  if (loading || checking) return <div className="club-profile-loading">LOADING CLUB PROFILE…</div>
  if (!configured || !user || !required) return <>{children}</>

  const index = Math.max(0, CLUB_BADGE_OPTIONS.findIndex((item) => item.id === badge))
  const moveBadge = (delta: number) => setBadge(CLUB_BADGE_OPTIONS[(index + delta + CLUB_BADGE_OPTIONS.length) % CLUB_BADGE_OPTIONS.length].id)

  return <main className="club-profile-page">
    <div className="club-profile-brand"><span className="club-profile-brand-mark"><Shield size={22}/></span><b>LION<span>TACTIC</span></b></div>
    <form className="club-profile-card" onSubmit={save}>
      <span className="club-profile-kicker">FIRST ACCESS · CLUB IDENTITY</span>
      <h1>Build your club identity</h1>
      <p>These details will identify your club throughout LionTactic.</p>
      <label>CLUB NAME<input value={clubName} onChange={(e) => setClubName(e.target.value)} maxLength={32} placeholder="e.g. Lion FC"/></label>
      <label>TOP ELEVEN FRIEND ID<input value={friendId} onChange={(e) => setFriendId(e.target.value)} maxLength={40} placeholder="Enter your Friend ID"/></label>
      <div className="club-badge-picker">
        <span className="club-profile-kicker">CHOOSE YOUR CLUB BADGE</span>
        <div className="club-badge-carousel">
          <button type="button" aria-label="Previous badge" onClick={() => moveBadge(-1)}><ChevronLeft/></button>
          <div><ClubBadge design={badge} clubName={clubName || 'YOUR CLUB'} size={150}/><strong>{CLUB_BADGE_OPTIONS[index]?.label}</strong><small>{index + 1} / {CLUB_BADGE_OPTIONS.length}</small></div>
          <button type="button" aria-label="Next badge" onClick={() => moveBadge(1)}><ChevronRight/></button>
        </div>
        <div className="club-badge-dots">{CLUB_BADGE_OPTIONS.map((item) => <button key={item.id} type="button" className={item.id === badge ? 'active' : ''} aria-label={item.label} onClick={() => setBadge(item.id)}/>)}</div>
      </div>
      {error && <div className="club-profile-error">{error}</div>}
      <button className="club-profile-submit" disabled={busy}>{busy ? 'SAVING…' : <><BadgeCheck size={17}/> SAVE AND CONTINUE</>}</button>
      <small className="club-profile-note">You can update your club identity later.</small>
    </form>
  </main>
}
