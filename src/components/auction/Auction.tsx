import { useEffect, useRef, useState } from 'react'
import { Activity, AlertCircle, ArrowLeft, Camera, CheckCircle2, Crown, Gavel, MonitorUp, Pause, Play, ScanLine, Sparkles, Target, Upload, Wifi, WifiOff } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { analyzeAuction } from '../../engine/auction/auctionEngine'
import { composeAuctionFrame } from '../../engine/auction/auctionRegion'
import './Auction.css'

type AuctionPlayer = { name?: string; age: number | null; overall: number | null; marketValue: string | null; position?: string | null; confidence?: string; notes?: string[] }
type ScanResponse = { success: boolean; players?: AuctionPlayer[]; player?: AuctionPlayer; error?: string; model?: string }
const POSITIONS = ['GK','DL','DC','DR','DMC','ML','MC','MR','AML','AMC','AMR','ST']

async function scanWithOpenAI(image: string, mode: 'manual' | 'smart-auction' = 'manual'): Promise<AuctionPlayer[]> {
  if (!supabase) throw new Error('Supabase is not configured. Add the project URL and publishable key first.')
  const { data, error } = await supabase.functions.invoke('scan-auction-openai', { body: { image, mode } })
  if (error) throw new Error(error.message || 'OpenAI Vision request failed.')
  const result = data as ScanResponse
  if (!result?.success) throw new Error(result?.error || 'OpenAI Vision could not read the auction screen.')
  return result.players ?? (result.player ? [result.player] : [])
}

function fileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read the selected image.'))
    reader.readAsDataURL(file)
  })
}

function formatMoney(value: number) { return `${value.toFixed(2)} M$` }

function playDisconnectAlert() {
  try {
    const audio = new AudioContext()
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.type = 'triangle'
    oscillator.frequency.setValueAtTime(330, audio.currentTime)
    oscillator.frequency.setValueAtTime(220, audio.currentTime + 0.22)
    gain.gain.setValueAtTime(0.12, audio.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.55)
    oscillator.connect(gain); gain.connect(audio.destination)
    oscillator.start(); oscillator.stop(audio.currentTime + 0.56)
    window.setTimeout(() => void audio.close(), 700)
  } catch { /* audio may be unavailable */ }
}

function sendDesktopNotification(title: string, body: string, tag: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return
  if (Notification.permission === 'granted') {
    new Notification(title, { body, tag, icon: '/favicon.ico' })
  }
}

export function Auction() {
  const [mode, setMode] = useState<'overview'|'manual'|'smart'>('overview')
  const [accountLevel, setAccountLevel] = useState('5')
  const [age, setAge] = useState('')
  const [overall, setOverall] = useState('')
  const [marketValue, setMarketValue] = useState('')
  const [position, setPosition] = useState('')
  const [scanBusy, setScanBusy] = useState(false)
  const [scanError, setScanError] = useState('')
  const [scanNotice, setScanNotice] = useState('')
  const [smartTarget, setSmartTarget] = useState({ maxAge: '20', minOverall: '60', positions: ['ST','AML','AMC'] as string[] })
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [monitoring, setMonitoring] = useState(false)
  const [nextScan, setNextScan] = useState<number | null>(null)
  const [smartPlayers, setSmartPlayers] = useState<AuctionPlayer[]>([])
  const [smartError, setSmartError] = useState('')
  const [lastScan, setLastScan] = useState('')
  const [scanCount, setScanCount] = useState(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<number | null>(null)
  const busyRef = useRef(false)

  const analysis = age && overall && marketValue ? analyzeAuction({ accountLevel: Number(accountLevel), age: Number(age), overall: Number(overall), marketValue }) : null

  useEffect(() => {
    if (stream && videoRef.current) {
      videoRef.current.srcObject = stream
      void videoRef.current.play().catch(() => undefined)
    }
  }, [stream, mode])

  useEffect(() => () => {
    if (timerRef.current) window.clearInterval(timerRef.current)
    streamRef.current?.getTracks().forEach(track => track.stop())
  }, [])

  async function runFrameScan(currentStream: MediaStream) {
    if (busyRef.current) return
    busyRef.current = true
    let captureVideo: HTMLVideoElement | null = null
    try {
      const video = document.createElement('video')
      captureVideo = video
      video.srcObject = currentStream
      video.muted = true
      video.playsInline = true
      await video.play()
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        await new Promise<void>((resolve, reject) => {
          const timeout = window.setTimeout(() => reject(new Error('The shared game frame did not become ready. Reconnect the game window and try again.')), 8000)
          video.addEventListener('loadeddata', () => { window.clearTimeout(timeout); resolve() }, { once: true })
          video.addEventListener('error', () => { window.clearTimeout(timeout); reject(new Error('Could not read the shared game frame.')) }, { once: true })
        })
      }
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      const width = video.videoWidth
      const height = video.videoHeight
      if (!width || !height) throw new Error('The shared game window has no readable dimensions.')
      // This is the same four-region processor used by /debug. Never send the full screen as a fallback.
      const canvas = composeAuctionFrame(video, width, height)
      const image = canvas.toDataURL('image/jpeg', 0.92)
      const players = await scanWithOpenAI(image, 'smart-auction')
      const valid = players.filter(player => player.age !== null && player.overall !== null && player.marketValue)
      setSmartPlayers(valid)
      setScanCount(value => value + 1)
      setLastScan(new Date().toLocaleTimeString())
      setSmartError(valid.length ? '' : 'No complete player rows were identified. Keep the auction list visible and try again.')
      const match = valid.find(player => Number(player.age) <= Number(smartTarget.maxAge) && Number(player.overall) >= Number(smartTarget.minOverall) && smartTarget.positions.some(p => (player.position || '').toUpperCase().includes(p)))
      if (match) {
        const matchMessage = `Target match found: ${match.name || 'Player'} · ${match.position || 'Position unavailable'}`
        setSmartError(matchMessage)
        sendDesktopNotification('LionTactic · Target match', matchMessage, 'liontactic-auction-match')
        try { const audio = new AudioContext(); const oscillator = audio.createOscillator(); const gain = audio.createGain(); oscillator.frequency.value = 880; oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + .35); window.setTimeout(() => void audio.close(), 600) } catch { /* audio may be blocked until user interaction */ }
      }
    } catch (error) {
      setSmartError(error instanceof Error ? error.message : 'Auction scan failed.')
    } finally {
      if (captureVideo) { captureVideo.pause(); captureVideo.srcObject = null }
      busyRef.current = false
    }
  }

  async function connectScreen() {
    setSmartError('')
    if (!navigator.mediaDevices?.getDisplayMedia) { setSmartError('Screen sharing is not supported by this browser. Use an updated desktop browser.'); return }
    try {
      const nextStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false })
      streamRef.current = nextStream
      setStream(nextStream)
      nextStream.getVideoTracks()[0]?.addEventListener('ended', () => {
        playDisconnectAlert()
        sendDesktopNotification('LionTactic · Screen disconnected', 'Game screen sharing ended. Smart Auction monitoring has stopped.', 'liontactic-auction-disconnect')
        stopMonitoring()
        streamRef.current = null
        setStream(null)
        setSmartError('Game screen sharing ended. Smart Auction monitoring has stopped.')
      })
    } catch (error) { setSmartError(error instanceof Error ? error.message : 'Screen sharing was cancelled.') }
  }

  function stopMonitoring() {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
    setMonitoring(false)
    setNextScan(null)
  }

  async function startMonitoring() {
    if ('Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission() } catch { /* notifications are optional */ }
    }
    const current = streamRef.current
    if (!current) { setSmartError('Share the game window before starting monitoring.'); return }
    setSmartError('')
    await runFrameScan(current)
    setMonitoring(true)
    setNextScan(Date.now() + 4 * 60 * 1000)
    timerRef.current = window.setInterval(() => {
      void runFrameScan(current)
      setNextScan(Date.now() + 4 * 60 * 1000)
    }, 4 * 60 * 1000)
  }

  function disconnectScreen() {
    stopMonitoring()
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null
    setStream(null)
    setProcessedPreview('')
  }

  async function handleUpload(file?: File) {
    if (!file) return
    setScanBusy(true); setScanError(''); setScanNotice('')
    try {
      if (!file.type.startsWith('image/')) throw new Error('Choose a PNG, JPG or WEBP image.')
      if (file.size > 8 * 1024 * 1024) throw new Error('Image size must be 8 MB or less.')
      const players = await scanWithOpenAI(await fileAsDataUrl(file))
      const player = players[0]
      if (!player) throw new Error('No player data was found in this image.')
      setAge(player.age == null ? '' : String(player.age))
      setOverall(player.overall == null ? '' : String(player.overall))
      setMarketValue(player.marketValue || '')
      setPosition(player.position || '')
      setScanNotice(`OpenAI Vision read ${player.name || 'the player'}${player.position ? ` · ${player.position}` : ''}. Review the values before analyzing.`)
    } catch (error) { setScanError(error instanceof Error ? error.message : 'Image analysis failed.') }
    finally { setScanBusy(false) }
  }

  const selectedMatches = smartPlayers.filter(player => Number(player.age) <= Number(smartTarget.maxAge) && Number(player.overall) >= Number(smartTarget.minOverall) && smartTarget.positions.some(p => (player.position || '').toUpperCase().includes(p)))

  return <div className="auction-page">
    {mode === 'overview' ? <>
      <div className="auction-heading"><div><div className="auction-eyebrow"><span/> PLAYER MARKET INTELLIGENCE</div><h1>Auction Simulator</h1><p>Evaluate player value and identify opportunities in the transfer market.</p></div><div className="auction-live-pill"><span/> ANALYSIS ENGINE</div></div>
      <div className="auction-mode-grid">
        <button className="auction-mode-card" onClick={() => setMode('manual')}><div className="auction-mode-icon manual"><Gavel size={24}/></div><div className="auction-mode-meta"><span>STANDARD TOOL</span><b>FREE ACCESS</b></div><h2>Manual Auction Analyzer</h2><p>Enter player details or scan a screenshot with OpenAI Vision. Calculate fair price and purchase recommendation.</p><div className="auction-card-action">OPEN ANALYZER <ArrowLeft size={15}/></div></button>
        <button className="auction-mode-card smart" onClick={() => setMode('smart')}><div className="auction-mode-icon ai"><Sparkles size={24}/></div><div className="auction-mode-meta"><span>AI-POWERED MONITORING</span><b><Crown size={11}/> PREMIUM</b></div><h2>Smart Auction</h2><p>Share your game window. Smart Auction crops Position, Age, OVR and Auction Price into one horizontal image before OpenAI Vision scans every four minutes.</p><div className="auction-card-action">OPEN SMART AUCTION <ArrowLeft size={15}/></div></button>
      </div>
      <div className="auction-info-strip"><ScanLine size={17}/><span><strong>One scanner. Two tools.</strong> Both modules use OpenAI Vision exclusively. No Tesseract or legacy OCR engine is included.</span></div>
    </> : <>
      <div className="auction-subnav"><button onClick={() => setMode('overview')}><ArrowLeft size={16}/> Auction Simulator</button><span>/</span><strong>{mode === 'manual' ? 'Manual Auction Analyzer' : 'Smart Auction'}</strong>{mode === 'smart' && <b className="auction-premium-label"><Crown size={12}/> PREMIUM</b>}</div>
      {mode === 'manual' ? <>
        <div className="auction-section-intro"><div className="auction-section-icon"><Gavel size={20}/></div><div><h2>Manual Auction Analyzer</h2><p>Analyze a player manually or let OpenAI Vision read a screenshot.</p></div></div>
        <div className="auction-manual-grid">
          <section className="auction-panel"><div className="auction-panel-heading"><div><span>PLAYER DATA</span><h3>Player Information</h3></div><label className="auction-upload-button"><Upload size={15}/>{scanBusy ? 'SCANNING…' : 'SCAN IMAGE'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={scanBusy} onChange={event => void handleUpload(event.target.files?.[0])}/></label></div>
            <p className="auction-helper">OpenAI Vision extracts the visible values. Always review the result before calculating.</p>
            <div className="auction-fields"><label>Account Level<input type="number" min="1" max="100" value={accountLevel} onChange={e => setAccountLevel(e.target.value)}/></label><label>Player Age<input type="number" min="18" max="21" placeholder="18–21" value={age} onChange={e => setAge(e.target.value)}/></label><label>Overall (OVR)<input type="number" min="1" placeholder="Player OVR" value={overall} onChange={e => setOverall(e.target.value)}/></label><label>Market Value (M$)<input type="text" placeholder="e.g. 12.50" value={marketValue} onChange={e => setMarketValue(e.target.value)}/></label><label>Position<input type="text" placeholder="e.g. ST, AML" value={position} onChange={e => setPosition(e.target.value.toUpperCase())}/></label></div>
            {scanError && <div className="auction-message error"><AlertCircle size={15}/>{scanError}</div>}{scanNotice && <div className="auction-message success"><CheckCircle2 size={15}/>{scanNotice}</div>}
            <button className="auction-secondary-button" onClick={() => {setAge('');setOverall('');setMarketValue('');setPosition('');setScanError('');setScanNotice('')}}>CLEAR PLAYER DATA</button>
          </section>
          <section className="auction-panel auction-result-panel"><div className="auction-panel-heading"><div><span>VALUATION ENGINE</span><h3>Analysis Result</h3></div><Activity size={19}/></div>
            {!analysis ? <div className="auction-empty-result"><div><Activity size={24}/></div><strong>Waiting for player data</strong><p>Enter age, OVR and market value to calculate the result.</p></div> : <><div className="auction-score"><small>VALUE SCORE</small><strong>{(analysis.score*100).toFixed(1)}<i>%</i></strong><span>{analysis.classification}</span></div><div className="auction-result-metrics"><div><span>FAIR PRICE</span><strong>{analysis.fairPrice > 0 ? formatMoney(analysis.fairPrice) : 'N/A'}</strong></div><div><span>MARKET VALUE</span><strong>{formatMoney(analysis.normalizedMarketValue)}</strong></div><div><span>BASE OVR</span><strong>{analysis.baseOverall}</strong></div></div><div className={`auction-recommendation ${analysis.fairPrice > 0 && analysis.score >= .95 ? 'positive' : ''}`}><Sparkles size={17}/><div><small>RECOMMENDATION</small><strong>{analysis.fairPrice > 0 ? analysis.recommendation : 'No fair-price data for this age / OVR.'}</strong></div></div></>}
          </section>
        </div>
        <div className="auction-footnote"><AlertCircle size={14}/> The fair-price calculation uses the legacy LionTactic market-value table and account-level adjustment. Values outside the supported age/OVR range return no valuation.</div>
      </> : <>
        <div className="auction-section-intro"><div className="auction-section-icon ai"><Sparkles size={20}/></div><div><h2>Smart Auction</h2><p>Desktop screen sharing with explicit user consent. Capture runs every four minutes while monitoring is active.</p></div></div>
        <div className="auction-smart-grid"><section className="auction-panel"><div className="auction-panel-heading"><div><span>STEP 01 · TARGET</span><h3>Player Requirements</h3></div><Target size={19}/></div><div className="auction-fields smart-fields"><label>Maximum Age<input type="number" min="18" max="21" value={smartTarget.maxAge} onChange={e=>setSmartTarget(v=>({...v,maxAge:e.target.value}))}/></label><label>Minimum OVR<input type="number" min="1" value={smartTarget.minOverall} onChange={e=>setSmartTarget(v=>({...v,minOverall:e.target.value}))}/></label></div><div className="auction-position-label">POSITIONS</div><div className="auction-position-pills">{POSITIONS.map(p=><button key={p} className={smartTarget.positions.includes(p)?'selected':''} onClick={()=>setSmartTarget(v=>({...v,positions:v.positions.includes(p)?v.positions.filter(x=>x!==p):[...v.positions,p]}))}>{p}</button>)}</div><div className="auction-panel-heading connection-heading"><div><span>STEP 02 · GAME WINDOW</span><h3>Screen Connection</h3></div>{stream?<Wifi size={18}/>:<WifiOff size={18}/>}</div><div className="auction-connection-state"><span className={stream?'connected':''}/><div><strong>{stream?'Screen shared':'No screen connected'}</strong><small>{stream?'The selected game window is ready. Four calibrated regions will be cropped and composed before each scan.':'Choose the Top Eleven game window or screen.'}</small></div></div><div className="auction-smart-actions">{!stream?<button className="auction-primary-button" onClick={()=>void connectScreen()}><MonitorUp size={16}/> SHARE GAME WINDOW</button>:<><button className="auction-primary-button" disabled={monitoring} onClick={()=>void startMonitoring()}><Play size={15}/> START MONITORING</button><button className="auction-secondary-button" onClick={monitoring?stopMonitoring:disconnectScreen}>{monitoring?<><Pause size={15}/> PAUSE</>:<><WifiOff size={15}/> DISCONNECT</>}</button></>}</div><p className="auction-consent-note">Your browser asks you to choose what to share. LionTactic only captures while this page is open and monitoring is active. Stop or disconnect at any time.</p></section>
          <section className="auction-panel auction-monitor-panel"><div className="auction-panel-heading"><div><span>LIVE MONITOR</span><h3>Scanner Activity</h3></div><span className={`auction-monitor-status ${monitoring?'on':''}`}>{monitoring?'MONITORING':'STANDBY'}</span></div>{stream?<video ref={videoRef} className="auction-preview" autoPlay muted playsInline/>:<div className="auction-preview-empty"><Camera size={26}/><span>Shared screen preview appears here</span></div>}<div className="auction-monitor-stats"><div><span>SCANS</span><strong>{scanCount}</strong></div><div><span>LAST SCAN</span><strong>{lastScan||'—'}</strong></div><div><span>NEXT SCAN</span><strong>{monitoring&&nextScan?`${Math.max(0,Math.ceil((nextScan-Date.now())/60000))} min`:'—'}</strong></div></div>{smartError&&<div className={`auction-message ${smartError.startsWith('Target match')?'success':'error'}`}><AlertCircle size={15}/>{smartError}</div>}<div className="auction-detected-heading"><strong>Detected Players</strong><span>{smartPlayers.length} found · {selectedMatches.length} matches</span></div><div className="auction-player-list">{smartPlayers.length?smartPlayers.map((p,i)=><div className="auction-player-row" key={`${p.name}-${i}`}><div><strong>{p.name||'Unknown Player'}</strong><small>{p.position||'—'} · Age {p.age??'—'} · OVR {p.overall??'—'}</small></div><b>{p.marketValue||'—'}</b><span className={selectedMatches.includes(p)?'match':''}>{selectedMatches.includes(p)?'MATCH':'—'}</span></div>):<p className="auction-no-players">No players detected yet. Start monitoring to scan the shared screen.</p>}</div></section></div>
      </>}
    </>}
  </div>
}
