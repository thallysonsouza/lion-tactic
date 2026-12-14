import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Crown,
  Gavel,
  Home,
  LogOut,
  Shield,
  ShieldCheck,
  Trophy,
  Users,
  Dumbbell,
} from 'lucide-react'
import type { ReactNode } from 'react'

export type NavKey =
  | 'home'
  | 'teams'
  | 'confederation'
  | 'auction'
  | 'training'
  | 'album'
  | 'competition'
  | 'premium'
  | 'logout'

type Item = { key: NavKey; label: string; icon: ReactNode; group: string }

const items: Item[] = [
  { key: 'home', label: 'Home', icon: <Home />, group: 'WORKSPACE' },
  { key: 'teams', label: 'Teams', icon: <Users />, group: 'MANAGEMENT' },
  { key: 'confederation', label: 'Confederation', icon: <Shield />, group: 'MANAGEMENT' },
  { key: 'auction', label: 'Auction Simulator', icon: <Gavel />, group: 'SIMULATORS' },
  { key: 'training', label: 'Training Simulator', icon: <Dumbbell />, group: 'SIMULATORS' },
  { key: 'album', label: 'Album', icon: <BookOpen />, group: 'INTERACTION' },
  { key: 'competition', label: 'Competition', icon: <Trophy />, group: 'INTERACTION' },
  { key: 'premium', label: 'Lion Premium', icon: <Crown />, group: 'ACCOUNT' },
  { key: 'logout', label: 'Logout', icon: <LogOut />, group: 'ACCOUNT' },
]

export const navigationItems = items

export function Sidebar({
  activePage,
  onNavigate,
  expanded,
  onExpandedChange,
}: {
  activePage: NavKey
  onNavigate: (page: NavKey) => void
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
}) {
  const groups = [...new Set(items.map((item) => item.group))]

  return (
    <aside
      className={`sidebar ${expanded ? 'expanded' : ''}`}
      onMouseEnter={() => onExpandedChange(true)}
      onMouseLeave={() => onExpandedChange(false)}
      aria-label="Navegação principal"
    >
      <button
        className="sidebar-collapse"
        onClick={() => onExpandedChange(!expanded)}
        aria-label={expanded ? 'Recolher menu' : 'Expandir menu'}
        aria-expanded={expanded}
      >
        {expanded ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
      </button>
      <div className="sidebar-inner">
        {groups.map((group) => (
          <div className="sidebar-group" key={group}>
            <div className="sidebar-group-label">{group}</div>
            {items.filter((item) => item.group === group).map((item) => (
              <button
                key={item.key}
                title={!expanded ? item.label : undefined}
                className={`sidebar-link ${activePage === item.key ? 'active' : ''} ${item.key === 'logout' ? 'sidebar-logout' : ''}`}
                onClick={() => onNavigate(item.key)}
                aria-current={activePage === item.key ? 'page' : undefined}
              >
                <span className="sidebar-link-icon">{item.icon}</span>
                <span className="sidebar-link-label">{item.label}</span>
                {activePage === item.key && <span className="sidebar-indicator" />}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="sidebar-bottom">
        <div className="sidebar-security"><ShieldCheck size={17} /><span className="sidebar-link-label">Ambiente seguro</span><span className="security-dot" /></div>
        <div className="sidebar-version">LIONTACTIC <span>v2.0</span></div>
      </div>
    </aside>
  )
}
