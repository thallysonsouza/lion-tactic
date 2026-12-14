import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Copy, Download, MonitorUp, MousePointer2, RefreshCw, Square, X } from 'lucide-react'
import { AUCTION_REGIONS, type AuctionRegion, composeAuctionFrame } from '../../../engine/auction/auctionRegion'
import './AuctionRegionDebug.css'

type Point = { x: number; y: number }
const REGION_LABELS = ['Position', 'Age', 'OVR', 'Auction price']
const REGION_COLORS = ['#34d399', '#60a5fa', '#fbbf24', '#c084fc']

export function AuctionRegionDebug() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [regions, setRegions] = useState<AuctionRegion[]>(() => AUCTION_REGIONS.map(region => ({ ...region })))
  const [activeIndex, setActiveIndex] = useState(0)
  const [dragStart, setDragStart] = useState<Point | null>(null)
  const [dragEnd, setDragEnd] = useState<Point | null>(null)
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 })
  const [message, setMessage] = useState('Saved calibration loaded. Share the Top Eleven window to preview and adjust the four crop regions.')
  const [copied, setCopied] = useState(false)
  const [compositePreview, setCompositePreview] = useState('')

  useEffect(() => {
    if (stream && videoRef.current) {
      videoRef.current.srcObject = stream
      void videoRef.current.play().catch(() => undefined)
    }
  }, [stream])
  useEffect(() => () => streamRef.current?.getTracks().forEach(track => track.stop()), [])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight || regions.length !== 4) {
      setCompositePreview('')
      return
    }
    try {
      setCompositePreview(composeAuctionFrame(video, video.videoWidth, video.videoHeight, regions).toDataURL('image/jpeg', 0.92))
    } catch {
      setMessage('The horizontal preview could not be generated. Check the selected areas.')
    }
  }, [regions, frameSize])

  async function connect() {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMessage('Screen capture is unavailable. Open /debug in a supported desktop browser over HTTPS or localhost.')
      return
    }
    try {
      const next = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false })
      streamRef.current = next
      setStream(next)
      const settings = next.getVideoTracks()[0]?.getSettings()
      if (settings?.width && settings?.height) setFrameSize({ width: settings.width, height: settings.height })
      next.getVideoTracks()[0]?.addEventListener('ended', () => {
        streamRef.current = null
        setStream(null)
        setMessage('Screen sharing ended. Share again to recalibrate.')
      })
      setRegions(current => current.length === 4 ? current : AUCTION_REGIONS.map(region => ({ ...region }))); setActiveIndex(0); setCompositePreview('')
      setMessage('Screen connected. The saved four-region calibration is loaded. Select a region above to redraw it or edit its exact coordinates below.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Screen sharing was cancelled.') }
  }

  function pointFromEvent(event: React.PointerEvent<HTMLDivElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) }
  }
  function startSelection(event: React.PointerEvent<HTMLDivElement>) {
    if (!stream || activeIndex >= 4) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = pointFromEvent(event)
    setDragStart(point); setDragEnd(point)
  }
  function moveSelection(event: React.PointerEvent<HTMLDivElement>) { if (dragStart) setDragEnd(pointFromEvent(event)) }
  function finishSelection(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragStart) return
    const end = pointFromEvent(event)
    const raw = { x: Math.min(dragStart.x, end.x), y: Math.min(dragStart.y, end.y), width: Math.abs(end.x - dragStart.x), height: Math.abs(end.y - dragStart.y) }
    setDragStart(null); setDragEnd(null)
    if (raw.width < 0.003 || raw.height < 0.003) { setMessage('Selection too small. Drag a wider rectangle.'); return }
    const commonY = activeIndex === 0 ? raw.y : (regions[0]?.y ?? raw.y)
    const commonHeight = activeIndex === 0 ? raw.height : (regions[0]?.height ?? raw.height)
    const region = { x: raw.x, y: commonY, width: raw.width, height: commonHeight }
    const next = regions.length === 4 ? regions.map(item => ({ ...item })) : [...regions]
    next[activeIndex] = region
    if (activeIndex === 0) next.forEach(item => { item.y = commonY; item.height = commonHeight })
    setRegions(next)
    setActiveIndex(Math.min(activeIndex + 1, 3))
    setMessage(`${REGION_LABELS[activeIndex]} area saved. ${activeIndex < 3 ? `Select ${REGION_LABELS[activeIndex + 1]} next.` : 'All four areas are calibrated.'} All regions share the same Y and Height.`)
  }

  function updateRegion(index: number, field: keyof AuctionRegion, value: number) {
    const safe = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
    setRegions(current => {
      const next = current.map(region => ({ ...region }))
      if (field === 'y' || field === 'height') {
        const normalized = field === 'height' ? Math.max(0.001, Math.min(1, safe)) : Math.min(safe, 0.999)
        next.forEach(region => { region[field] = normalized })
      } else if (next[index]) {
        next[index][field] = field === 'width' ? Math.max(0.001, Math.min(1 - next[index].x, safe)) : Math.min(safe, 1 - next[index].width)
      }
      return next
    })
    setCopied(false)
  }

  const liveRect = dragStart && dragEnd ? {
    left: `${Math.min(dragStart.x, dragEnd.x) * 100}%`,
    top: `${(activeIndex === 0 ? Math.min(dragStart.y, dragEnd.y) : (regions[0]?.y ?? Math.min(dragStart.y, dragEnd.y))) * 100}%`,
    width: `${Math.abs(dragEnd.x - dragStart.x) * 100}%`,
    height: `${(activeIndex === 0 ? Math.abs(dragEnd.y - dragStart.y) : (regions[0]?.height ?? Math.abs(dragEnd.y - dragStart.y))) * 100}%`,
  } : null
  const code = regions.length === 4 ? `export const AUCTION_REGIONS: AuctionRegion[] = ${JSON.stringify(regions, null, 2)}` : ''
  const stageAspect = frameSize.width && frameSize.height ? `${frameSize.width} / ${frameSize.height}` : '16 / 9'

  async function copyCode() {
    if (!code) return
    await navigator.clipboard.writeText(code)
    setCopied(true); setMessage('Four-area configuration copied. Replace AUCTION_REGIONS in src/engine/auction/auctionRegion.ts with the copied configuration.')
  }
  function downloadJson() {
    if (regions.length !== 4) return
    const blob = new Blob([JSON.stringify({ regions, frame: frameSize, coordinateSystem: 'normalized-0-to-1', composition: 'horizontal', uniformHeight: true }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'liontactic-auction-regions.json'; anchor.click(); URL.revokeObjectURL(url)
  }
  function reset() { setRegions([]); setActiveIndex(0); setDragStart(null); setDragEnd(null); setCompositePreview(''); setCopied(false); setMessage('Selection cleared. Select Position, Age, OVR and Auction price.') }
  function disconnect() { streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null; setStream(null); reset() }

  return <main className="auction-debug-page">
    <header className="auction-debug-header"><div><span className="auction-debug-kicker">DEVELOPER TOOL · CALIBRATION</span><h1>Smart Auction Region Debug</h1><p>Saved calibration: Position, Age, OVR and Auction price. All four crops share one vertical band and are joined horizontally.</p></div><a href="/" className="auction-debug-back"><ArrowLeft size={16}/> Back to LionTactic</a></header>
    <section className="auction-debug-notice"><MousePointer2 size={18}/><span>{message}</span></section>
    <section className="auction-debug-toolbar"><button className="auction-debug-primary" onClick={() => void connect()}><MonitorUp size={16}/> {stream ? 'RECONNECT SCREEN' : 'SHARE GAME WINDOW'}</button><button className="auction-debug-secondary" onClick={reset} disabled={!regions.length}><RefreshCw size={15}/> RESET AREAS</button><button className="auction-debug-secondary" onClick={disconnect} disabled={!stream}><X size={15}/> DISCONNECT</button></section>
    <section className="auction-debug-panel">
      <div className="auction-debug-panel-title"><div><span>STEP 01</span><h2>Screen preview · select 4 areas</h2></div><span className={stream ? 'auction-debug-live' : 'auction-debug-offline'}>{stream ? 'SCREEN CONNECTED' : 'NOT CONNECTED'}</span></div>
      <div className="auction-debug-region-steps">{REGION_LABELS.map((label, index) => <button key={label} className={index === activeIndex ? 'active' : regions[index] ? 'done' : ''} onClick={() => { if (regions[index]) setActiveIndex(index) }} disabled={!regions[index] && index !== regions.length}><i style={{ background: REGION_COLORS[index] }}>{index + 1}</i><span>{label}</span><b>{regions[index] ? '✓' : index === activeIndex ? 'SELECT' : 'WAIT'}</b></button>)}</div>
      {stream ? <div className="auction-debug-stage" style={{ aspectRatio: stageAspect }} onPointerDown={startSelection} onPointerMove={moveSelection} onPointerUp={finishSelection} onPointerCancel={() => { setDragStart(null); setDragEnd(null) }}>
        <video ref={videoRef} autoPlay muted playsInline onLoadedMetadata={event => setFrameSize({ width: event.currentTarget.videoWidth, height: event.currentTarget.videoHeight })}/>
        {regions.map((region, index) => <div key={index} className="auction-debug-selection" style={{ left: `${region.x*100}%`, top: `${region.y*100}%`, width: `${region.width*100}%`, height: `${region.height*100}%`, borderColor: REGION_COLORS[index], background: `${REGION_COLORS[index]}22`, boxShadow: 'none' }}><span style={{ background: REGION_COLORS[index], color: '#101018' }}>{REGION_LABELS[index].toUpperCase()}</span></div>)}
        {liveRect && <div className="auction-debug-selection is-drawing" style={{ ...liveRect, borderColor: REGION_COLORS[activeIndex] }}><span style={{ background: REGION_COLORS[activeIndex] }}>{REGION_LABELS[activeIndex].toUpperCase()}</span></div>}
        {regions.length === 0 && !dragStart && <div className="auction-debug-hint"><Square size={22}/> Drag to select Position</div>}
        {regions.length === 4 && <div className="auction-debug-complete">4 AREAS CONFIGURED · EDIT EXACT VALUES BELOW</div>}
      </div> : <div className="auction-debug-empty"><MonitorUp size={30}/><strong>No screen shared</strong><span>Choose the Top Eleven game window or the full screen in the browser permission dialog.</span></div>}
      {frameSize.width > 0 && <div className="auction-debug-frame-meta">SOURCE FRAME: {frameSize.width} × {frameSize.height} PX · NORMALIZED COORDINATES</div>}
      {regions.length > 0 && <div className="auction-debug-coordinate-editor"><div className="auction-debug-coordinate-heading"><div><strong>Precise crop coordinates</strong><small>Change X and Width independently. Y and Height are shared by all four regions.</small></div></div><div className="auction-debug-coordinate-grid"><div className="coordinate-labels"><span>REGION</span><span>X</span><span>Y · SHARED</span><span>WIDTH</span><span>HEIGHT · SHARED</span></div>{REGION_LABELS.map((label,index) => <div className="coordinate-row" key={label}><strong><i style={{background:REGION_COLORS[index]}}/>{label}</strong><label><input aria-label={`${label} X`} type="number" min="0" max="1" step="0.001" value={(regions[index]?.x ?? 0).toFixed(3)} onChange={e=>updateRegion(index,'x',Number(e.target.value))}/></label><label><input aria-label={`${label} Y`} type="number" min="0" max="1" step="0.001" value={(regions[index]?.y ?? 0).toFixed(3)} onChange={e=>updateRegion(index,'y',Number(e.target.value))}/></label><label><input aria-label={`${label} Width`} type="number" min="0.001" max="1" step="0.001" value={(regions[index]?.width ?? 0).toFixed(3)} onChange={e=>updateRegion(index,'width',Number(e.target.value))}/></label><label><input aria-label={`${label} Height`} type="number" min="0.001" max="1" step="0.001" value={(regions[index]?.height ?? 0).toFixed(3)} onChange={e=>updateRegion(index,'height',Number(e.target.value))}/></label></div>)}</div><p className="auction-debug-explain">Coordinates are normalized from 0 to 1. Editing Y or Height in any row updates that shared value for all four crops, guaranteeing identical vertical alignment.</p></div>}
    </section>
    <section className="auction-debug-panel"><div className="auction-debug-panel-title"><div><span>STEP 02</span><h2>Combined image preview · horizontal 1 → 2 → 3 → 4</h2></div><Check size={18}/></div>{compositePreview ? <div className="auction-debug-composite-wrap"><img className="auction-debug-composite" src={compositePreview} alt="Four auction regions combined horizontally in order: Position, Age, OVR and Auction price"/></div> : <p className="auction-debug-placeholder">The horizontal combined image will appear after all four areas have been selected.</p>}</section>
    <section className="auction-debug-panel"><div className="auction-debug-panel-title"><div><span>STEP 03</span><h2>Project configuration</h2></div><Check size={18}/></div>{regions.length === 4 ? <><div className="auction-debug-values">{regions.map((region,index)=><div key={index}><small>AREA {index+1} · {REGION_LABELS[index].toUpperCase()}</small><strong>X {region.x.toFixed(3)} · Y {region.y.toFixed(3)}</strong><small>W {region.width.toFixed(3)} × H {region.height.toFixed(3)}</small></div>)}</div><p className="auction-debug-explain">Four crops with exactly the same height are joined horizontally in the order Position, Age, OVR and Auction price.</p><div className="auction-debug-actions"><button className="auction-debug-primary" onClick={() => void copyCode()}><Copy size={15}/>{copied ? 'COPIED' : 'COPY PROJECT CONFIG'}</button><button className="auction-debug-secondary" onClick={downloadJson}><Download size={15}/> DOWNLOAD JSON</button></div><pre className="auction-debug-code">{code}</pre></> : <p className="auction-debug-placeholder">Select all four areas or load the saved calibration to generate the project configuration.</p>}</section>
    <footer className="auction-debug-footer">This developer page is available only in the local Vite development build. Screen images remain in the browser; only the exported coordinates are copied or downloaded.</footer>
  </main>
}
