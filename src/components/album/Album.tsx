import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers3,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sticker,
  Trophy,
  Users,
} from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import type { NavKey } from '../layout/Sidebar'
import './Album.css'

type AlbumProps = { onNavigate: (page: NavKey) => void }
type Collection = { id: number; name: string; stickerCount: number }
type StickerRecord = { id: string; sticker_number: number; name: string; collection_id: number }
type QuantityMap = Record<string, number>

const COLLECTION_NAMES = [
  'Red Card',
  'AC Celebrations',
  'World Selection',
  'IA FC',
  'Albion Archetypes',
  'Injured Players',
  'Inter Long Hair',
  'World Selection+',
  'Loaned City',
  'Real Giants',
  'Atletico Referees',
  'Review Rovers',
  'Net Team',
  '442oons FC',
  'Real Tacticos',
  'Set Piece FC',
  'Football Cliche Count',
  'Tricksters Town',
]

const COLLECTIONS: Collection[] = COLLECTION_NAMES.map((name, index) => ({
  // These IDs match public.sticker_collections.id in the original Supabase schema.
  // Names are intentionally local so they can change without changing collection identity.
  id: index + 1,
  name,
  stickerCount: 11,
}))

function formatCountdown(milliseconds: number) {
  const seconds = Math.max(Math.floor(milliseconds / 1000), 0)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainder = seconds % 60
  return [hours, minutes, remainder].map((value) => String(value).padStart(2, '0')).join(':')
}

export function Album({ onNavigate }: AlbumProps) {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState<'album' | 'matches'>('album')
  const [collectionIndex, setCollectionIndex] = useState(0)
  const [stickers, setStickers] = useState<StickerRecord[]>([])
  const [quantities, setQuantities] = useState<QuantityMap>({})
  const [gamePlayerId, setGamePlayerId] = useState('')
  const [allowMatches, setAllowMatches] = useState(false)
  const [matchesExpiresAt, setMatchesExpiresAt] = useState<string | null>(null)
  const [currentTime, setCurrentTime] = useState(Date.now())
  const [loading, setLoading] = useState(true)
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingSticker, setSavingSticker] = useState<string | null>(null)
  const [resetting, setResetting] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [showReset, setShowReset] = useState(false)

  const currentCollection = COLLECTIONS[collectionIndex]
  const totalStickers = COLLECTIONS.reduce((sum, collection) => sum + collection.stickerCount, 0)
  const matchRemaining = matchesExpiresAt ? Math.max(new Date(matchesExpiresAt).getTime() - currentTime, 0) : 0
  const matchActive = allowMatches && matchRemaining > 0

  useEffect(() => {
    if (!matchesExpiresAt) return
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [matchesExpiresAt])

  const loadAlbum = useCallback(async () => {
    if (!user || !supabase) return
    setLoading(true)
    setError('')
    try {
      const [profileResult, stickerResult, quantityResult] = await Promise.all([
        supabase.from('profiles').select('game_player_id, allow_matches, matches_expires_at').eq('user_id', user.id).maybeSingle(),
        supabase.from('stickers').select('id, sticker_number, name, collection_id').order('sticker_number', { ascending: true }),
        supabase.from('user_stickers').select('sticker_id, quantity').eq('user_id', user.id),
      ])
      if (profileResult.error) throw profileResult.error
      if (stickerResult.error) throw stickerResult.error
      if (quantityResult.error) throw quantityResult.error

      setGamePlayerId(profileResult.data?.game_player_id ?? '')
      const expiration = profileResult.data?.matches_expires_at ?? null
      const stillActive = Boolean(profileResult.data?.allow_matches && expiration && new Date(expiration).getTime() > Date.now())
      setAllowMatches(stillActive)
      setMatchesExpiresAt(expiration)
      setStickers((stickerResult.data ?? []) as StickerRecord[])
      const nextQuantities: QuantityMap = {}
      for (const row of quantityResult.data ?? []) nextQuantities[row.sticker_id] = Number(row.quantity)
      setQuantities(nextQuantities)
    } catch (loadError) {
      console.error('Album load error:', loadError)
      setError('Unable to load your album. Make sure the original sticker_collections, stickers, user_stickers, and profiles tables are available in Supabase.')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => { void loadAlbum() }, [loadAlbum])

  const stats = useMemo(() => {
    let obtained = 0
    let duplicates = 0
    for (const quantity of Object.values(quantities)) {
      if (quantity > 0) obtained += 1
      if (quantity > 1) duplicates += quantity - 1
    }
    return { obtained, missing: Math.max(totalStickers - obtained, 0), duplicates }
  }, [quantities, totalStickers])

  const collectionStickers = useMemo(() => {
    // Use the stable collection_id foreign key, not sticker number ranges or display names.
    const filtered = stickers.filter(
      (sticker) => Number(sticker.collection_id) === currentCollection.id,
    )
    if (!search.trim()) return filtered
    const term = search.trim().toLowerCase()
    return filtered.filter((sticker) =>
      sticker.name.toLowerCase().includes(term) ||
      String(sticker.sticker_number).includes(term),
    )
  }, [stickers, currentCollection, search])

  async function changeQuantity(stickerId: string, nextQuantity: number) {
    if (!user || !supabase || nextQuantity < 0) return
    const previous = quantities[stickerId] ?? 0
    setError('')
    setMessage('')
    setQuantities((current) => ({ ...current, [stickerId]: nextQuantity }))
    setSavingSticker(stickerId)
    try {
      if (nextQuantity === 0) {
        const { error: deleteError } = await supabase.from('user_stickers').delete().eq('user_id', user.id).eq('sticker_id', stickerId)
        if (deleteError) throw deleteError
        setQuantities((current) => {
          const next = { ...current }
          delete next[stickerId]
          return next
        })
      } else {
        const { error: saveError } = await supabase.from('user_stickers').upsert(
          { user_id: user.id, sticker_id: stickerId, quantity: nextQuantity },
          { onConflict: 'user_id,sticker_id' },
        )
        if (saveError) throw saveError
      }
    } catch (saveError) {
      console.error('Sticker save error:', saveError)
      setQuantities((current) => ({ ...current, [stickerId]: previous }))
      setError('Unable to save this sticker quantity.')
    } finally {
      setSavingSticker(null)
    }
  }

  async function saveTradeSettings() {
    if (!user || !supabase) return
    setSavingProfile(true)
    setError('')
    setMessage('')
    const now = new Date()
    const expiration = allowMatches ? new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString() : null
    try {
      const { error: saveError } = await supabase.from('profiles').upsert({
        user_id: user.id,
        game_player_id: gamePlayerId.trim(),
        allow_matches: allowMatches,
        matches_expires_at: expiration,
        updated_at: now.toISOString(),
      }, { onConflict: 'user_id' })
      if (saveError) throw saveError
      setMatchesExpiresAt(expiration)
      setCurrentTime(Date.now())
      setMessage(allowMatches ? 'Matches participation renewed for 24 hours.' : 'Matches participation disabled.')
    } catch (saveError) {
      console.error('Trade settings error:', saveError)
      setError('Unable to save your trade settings.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function resetAlbum() {
    if (!user || !supabase) return
    setResetting(true)
    setError('')
    try {
      const { error: resetError } = await supabase.from('user_stickers').delete().eq('user_id', user.id)
      if (resetError) throw resetError
      setQuantities({})
      setShowReset(false)
      setMessage('Your album has been reset.')
    } catch (resetError) {
      console.error('Album reset error:', resetError)
      setError('Unable to reset your album.')
    } finally {
      setResetting(false)
    }
  }

  if (loading) {
    return <section className="album-page"><div className="album-loading"><span className="album-loader" /> LOADING YOUR ALBUM...</div></section>
  }

  return (
    <section className="album-page">
      <header className="album-page-heading">
        <div className="album-heading-copy">
          <span className="album-eyebrow"><BookOpen size={13} /> COLLECTION MANAGEMENT</span>
          <h1>Album <em>Collection</em></h1>
          <p>Organize your stickers, track your progress, and find trade partners.</p>
        </div>
        <div className="album-heading-actions">
          <span className={`album-match-pill ${matchActive ? 'is-active' : ''}`}><i /> {matchActive ? 'MATCH ACTIVE' : 'MATCH INACTIVE'}</span>
          <button className="album-refresh" onClick={() => void loadAlbum()} title="Refresh album"><RefreshCw size={15} /></button>
        </div>
      </header>

      <div className="album-tabs" role="tablist" aria-label="Album sections">
        <button className={activeTab === 'album' ? 'active' : ''} onClick={() => setActiveTab('album')} role="tab" aria-selected={activeTab === 'album'}><Sticker size={14} /> MY ALBUM</button>
        <button className={activeTab === 'matches' ? 'active' : ''} onClick={() => setActiveTab('matches')} role="tab" aria-selected={activeTab === 'matches'}><Users size={14} /> MATCHES <span className="album-tab-tag">BETA</span></button>
      </div>

      {error && <div className="album-alert error"><AlertCircle size={15} /> {error}</div>}
      {message && <div className="album-alert success"><Check size={15} /> {message}</div>}

      {activeTab === 'album' ? (
        <div className="album-content-layout">
          <div className="album-overview-grid">
            <article className="album-progress-card">
              <div className="album-card-label"><span>COLLECTION PROGRESS</span><Sparkles size={14} /></div>
              <div className="album-progress-main"><strong>{stats.obtained}<small> / {totalStickers}</small></strong><span>{Math.round((stats.obtained / totalStickers) * 100)}% COMPLETE</span></div>
              <div className="album-progress-track"><i style={{ width: `${(stats.obtained / totalStickers) * 100}%` }} /></div>
              <div className="album-stat-row">
                <div><span>COLLECTED</span><strong>{stats.obtained}</strong></div>
                <div><span>MISSING</span><strong>{stats.missing}</strong></div>
                <div><span>DUPLICATES</span><strong>{stats.duplicates}</strong></div>
              </div>
            </article>

            <article className="album-trade-card">
              <div className="album-card-label"><span>TRADE SETTINGS</span><span className="album-secure-label"><ShieldCheck size={12} /> ACCOUNT</span></div>
              <label className="album-field-label" htmlFor="album-game-id">TOP ELEVEN PLAYER ID</label>
              <div className="album-trade-controls">
                <input id="album-game-id" value={gamePlayerId} onChange={(event) => setGamePlayerId(event.target.value)} placeholder="Enter your game ID" />
                <label className="album-toggle"><input type="checkbox" checked={allowMatches} onChange={(event) => setAllowMatches(event.target.checked)} /><span /><small>Participate</small></label>
                <button onClick={() => void saveTradeSettings()} disabled={savingProfile}>{savingProfile ? 'SAVING...' : 'SAVE'}</button>
              </div>
              <div className="album-trade-foot">
                <span>{matchActive ? <><i className="active-dot" /> ACTIVE FOR {formatCountdown(matchRemaining)}</> : <><i /> PARTICIPATION DISABLED</>}</span>
                <button className="album-reset-link" onClick={() => setShowReset(true)}><RefreshCw size={11} /> RESET ALBUM</button>
              </div>
            </article>
          </div>

          <div className="album-collection-toolbar">
            <div className="album-collection-info">
              <span>COLLECTION {String(collectionIndex + 1).padStart(2, '0')} / {String(COLLECTIONS.length).padStart(2, '0')}</span>
              <h2>{currentCollection.name}</h2>
              <small>{currentCollection.stickerCount} STICKERS • ID DA COLLECTION {String(currentCollection.id).padStart(2, '0')}</small>
            </div>
            <div className="album-collection-actions">
              <label className="album-search"><Search size={14} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search stickers..." /></label>
              <button className="album-collection-arrow" onClick={() => { setCollectionIndex((value) => Math.max(0, value - 1)); setSearch('') }} disabled={collectionIndex === 0} aria-label="Previous collection"><ChevronLeft size={17} /></button>
              <button className="album-collection-arrow" onClick={() => { setCollectionIndex((value) => Math.min(COLLECTIONS.length - 1, value + 1)); setSearch('') }} disabled={collectionIndex === COLLECTIONS.length - 1} aria-label="Next collection"><ChevronRight size={17} /></button>
            </div>
          </div>

          <div className="album-sticker-grid">
            {collectionStickers.map((sticker) => {
              const quantity = quantities[sticker.id] ?? 0
              const obtained = quantity > 0
              const duplicate = quantity > 1
              return (
                <article key={sticker.id} className={`album-sticker-card ${obtained ? 'obtained' : 'missing'} ${duplicate ? 'duplicate' : ''}`}>
                  <div className="album-sticker-art">
                    <span className="album-sticker-number">#{String(sticker.sticker_number).padStart(3, '0')}</span>
                    <div className="album-sticker-emblem"><Sticker size={24} /></div>
                    <span className="album-sticker-state">{duplicate ? `DUPLICATE ×${quantity - 1}` : obtained ? 'COLLECTED' : 'MISSING'}</span>
                  </div>
                  <div className="album-sticker-bottom">
                    <strong>{sticker.name || `Sticker ${sticker.sticker_number}`}</strong>
                    <div className="album-quantity-controls">
                      <button onClick={() => void changeQuantity(sticker.id, Math.max(0, quantity - 1))} disabled={quantity === 0 || savingSticker === sticker.id} aria-label="Decrease quantity"><Minus size={12} /></button>
                      <span>{quantity}</span>
                      <button onClick={() => void changeQuantity(sticker.id, quantity + 1)} disabled={savingSticker === sticker.id} aria-label="Increase quantity"><Plus size={12} /></button>
                    </div>
                  </div>
                </article>
              )
            })}
            {collectionStickers.length === 0 && <div className="album-no-stickers">No stickers found in this collection.</div>}
          </div>
        </div>
      ) : (
        <div className="album-matches-panel">
          <div className="album-matches-visual"><div className="album-match-orbit orbit-a" /><div className="album-match-orbit orbit-b" /><Users size={38} /></div>
          <span className="album-eyebrow"><Users size={13} /> COMMUNITY EXCHANGE</span>
          <h2>Find your next trade partners.</h2>
          <p>The Matches system will be connected in a later update. You can already set your Player ID and participation preference in My Album.</p>
          <button onClick={() => setActiveTab('album')}>BACK TO MY ALBUM <ArrowLeft size={14} /></button>
        </div>
      )}

      <footer className="album-footer">
        <span><Layers3 size={12} /> LIONTACTIC COLLECTION SYSTEM</span>
        <span>{stats.obtained} / {totalStickers} STICKERS COLLECTED</span>
        <button onClick={() => onNavigate('premium')}><Trophy size={12} /> LION PREMIUM <ArrowRight size={12} /></button>
      </footer>

      {showReset && (
        <div className="album-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !resetting) setShowReset(false) }}>
          <section className="album-reset-modal" role="dialog" aria-modal="true" aria-labelledby="album-reset-title">
            <div className="album-reset-icon"><RefreshCw size={21} /></div>
            <span className="album-eyebrow">IRREVERSIBLE ACTION</span>
            <h2 id="album-reset-title">Reset your album?</h2>
            <p>This action will remove all sticker quantities saved to your account. This cannot be undone.</p>
            <div className="album-reset-actions">
              <button className="cancel" onClick={() => setShowReset(false)} disabled={resetting}>CANCEL</button>
              <button className="confirm" onClick={() => void resetAlbum()} disabled={resetting}>{resetting ? 'RESETANDO...' : 'YES, RESET'}</button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}
