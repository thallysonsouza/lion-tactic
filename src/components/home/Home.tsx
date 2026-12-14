import {
  ArrowUpRight,
  Dumbbell,
  Gavel,
  Trophy,
  Users,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { NavKey } from '../layout/Sidebar'
import './Home.css'

type HomeProps = {
  onNavigate: (page: NavKey) => void
}

type Player = {
  id: string
  number: number
  x: number
  y: number
}

const yellowTeam: Player[] = [
  { id: 'y1', number: 1, x: 50, y: 89 },
  { id: 'y2', number: 2, x: 34, y: 73 },
  { id: 'y3', number: 3, x: 50, y: 77 },
  { id: 'y4', number: 4, x: 66, y: 73 },
  { id: 'y5', number: 5, x: 39, y: 57 },
  { id: 'y6', number: 6, x: 61, y: 57 },
  { id: 'y7', number: 7, x: 26, y: 39 },
  { id: 'y8', number: 8, x: 50, y: 43 },
  { id: 'y9', number: 9, x: 74, y: 39 },
  { id: 'y10', number: 10, x: 42, y: 22 },
  { id: 'y11', number: 11, x: 58, y: 22 },
]

const whiteTeam: Player[] = [
  { id: 'w1', number: 1, x: 50, y: 11 },
  { id: 'w2', number: 2, x: 34, y: 27 },
  { id: 'w3', number: 3, x: 50, y: 23 },
  { id: 'w4', number: 4, x: 66, y: 27 },
  { id: 'w5', number: 5, x: 39, y: 43 },
  { id: 'w6', number: 6, x: 61, y: 43 },
  { id: 'w7', number: 7, x: 26, y: 61 },
  { id: 'w8', number: 8, x: 50, y: 57 },
  { id: 'w9', number: 9, x: 74, y: 61 },
  { id: 'w10', number: 10, x: 42, y: 78 },
  { id: 'w11', number: 11, x: 58, y: 78 },
]

const quickLinks: {
  key: NavKey
  number: string
  eyebrow: string
  title: string
  description: string
  icon: ReactNode
  tone: string
}[] = [
  {
    key: 'teams',
    number: '01',
    eyebrow: 'MANAGE',
    title: 'TEAMS',
    description: 'Squads, players, and lineups.',
    icon: <Users />,
    tone: 'green',
  },
  {
    key: 'auction',
    number: '02',
    eyebrow: 'ANALYZE',
    title: 'AUCTION',
    description: 'Find the right players.',
    icon: <Gavel />,
    tone: 'blue',
  },
  {
    key: 'training',
    number: '03',
    eyebrow: 'IMPROVE',
    title: 'TRAINING',
    description: 'Plan player development.',
    icon: <Dumbbell />,
    tone: 'gold',
  },
]

function TacticalPlayer({ player, team, index }: { player: Player; team: 'yellow' | 'white'; index: number }) {
  return (
    <div
      className={`tactical-player ${team}-player player-motion-${(index % 6) + 1}`}
      style={{
        left: `${player.x}%`,
        top: `${player.y}%`,
        animationDelay: `${index * (team === 'yellow' ? 0.13 : 0.1)}s`,
      }}
      aria-hidden="true"
    >
      <span>{player.number}</span>
    </div>
  )
}

function TacticalBoard() {
  return (
    <div className="tactical-stage" aria-label="Animated tactical pitch">
      <div className="tactical-aura" />
      <div className="tactical-perspective">
        <div className="tactical-pitch">
          <div className="pitch-stripe" />
          <div className="pitch-halfway" />
          <div className="pitch-center-circle" />
          <div className="pitch-center-dot" />
          <div className="pitch-box pitch-box-top"><div /></div>
          <div className="pitch-box pitch-box-bottom"><div /></div>
          <div className="pitch-penalty-dot top" />
          <div className="pitch-penalty-dot bottom" />
          <div className="pitch-route route-one" />
          <div className="pitch-route route-two" />
          <div className="pitch-route route-three" />
          <div className="pitch-team">
            {yellowTeam.map((player, index) => (
              <TacticalPlayer key={player.id} player={player} team="yellow" index={index} />
            ))}
          </div>
          <div className="pitch-team">
            {whiteTeam.map((player, index) => (
              <TacticalPlayer key={player.id} player={player} team="white" index={index} />
            ))}
          </div>
          <div className="tactical-ball" />
        </div>
      </div>
      <div className="tactical-label label-engine"><span /> TACTICAL ENGINE</div>
      <div className="tactical-label label-season">PERFORMANCE / 2026</div>
      <div className="tactical-analytics">
        <div className="analytics-top"><span>PLAYER DEVELOPMENT</span><strong>+8.7</strong></div>
        <svg viewBox="0 0 220 76" preserveAspectRatio="none" role="img" aria-label="Illustrative player development chart">
          <path d="M0 63 L38 55 L72 59 L105 39 L137 44 L168 23 L192 17 L220 6" fill="none" stroke="rgba(105,217,155,.9)" strokeWidth="2" />
          {[38, 105, 168, 220].map((x, i) => <circle key={x} cx={x} cy={[55,39,23,6][i]} r="2.8" fill="#8be8ae" />)}
        </svg>
        <div className="analytics-bottom"><span>87.4</span><span>91.2</span><span>96.1</span></div>
      </div>
      <div className="tactical-live"><i /> SYSTEM ONLINE</div>
    </div>
  )
}

export function Home({ onNavigate }: HomeProps) {
  return (
    <main className="home-workspace">
      <div className="home-atmosphere-grid" />
      <div className="home-atmosphere-glow glow-one" />
      <div className="home-atmosphere-glow glow-two" />

      <section className="home-hero">
        <div className="home-hero-topline">
          <div className="home-mini-brand"><span><Trophy size={15} /></span><strong>LIONTACTIC</strong></div>
          <nav className="home-shortcuts" aria-label="Quick links">
            <button onClick={() => onNavigate('teams')}>TEAMS</button>
            <button onClick={() => onNavigate('auction')}>AUCTION</button>
            <button onClick={() => onNavigate('training')}>TRAINING</button>
          </nav>
        </div>

        <div className="home-hero-copy">
          <div className="home-eyebrow"><span /> FOOTBALL MANAGEMENT INTELLIGENCE</div>
          <h1>TAKE CONTROL<br /><em>OF YOUR TEAM</em></h1>
          <p>Manage. Analyze. Train.</p>
          <button className="home-explore-button" onClick={() => onNavigate('teams')}>
            EXPLORE TOOLS <ArrowUpRight size={16} />
          </button>
        </div>

        <TacticalBoard />
        <div className="home-hero-index">01 <span>/ 04</span></div>
      </section>

      <section className="home-quick-section">
        <div className="home-section-heading">
          <div><span>THREE CORE TOOLS</span><h2>Quick Access</h2></div>
          <button onClick={() => onNavigate('teams')}>EXPLORE PLATFORM <ArrowUpRight size={14} /></button>
        </div>
        <div className="home-quick-grid">
          {quickLinks.map((item) => (
            <button className="home-quick-card" key={item.key} onClick={() => onNavigate(item.key)}>
              <div className="quick-card-top"><span>{item.number}</span><i className={`quick-card-icon ${item.tone}`}>{item.icon}</i></div>
              <div className="quick-card-copy"><span>{item.eyebrow}</span><strong>{item.title}</strong><small>{item.description}</small></div>
              <ArrowUpRight className="quick-card-arrow" size={17} />
            </button>
          ))}
        </div>
      </section>

      <footer className="home-page-footer">
        <span>ROYAL LION</span>
        <span>BUILD. ANALYZE. IMPROVE.</span>
        <span>© 2026 LIONTACTIC</span>
      </footer>
    </main>
  )
}
