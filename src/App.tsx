import { useState, type ReactNode } from 'react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import {
  BookOpen, Crown, Dumbbell, Gavel, Home as HomeIcon, LogOut, Menu, Shield, Trophy, Users, X, House,
} from 'lucide-react'
import { Background } from './components/background/Background'
import { Header } from './components/layout/Header'
import { Sidebar, navigationItems, type NavKey } from './components/layout/Sidebar'
import { BottomPanel } from './components/layout/BottomPanel'
import { AuthProvider, useAuth } from './components/auth/AuthProvider'
import { Home } from './components/home/Home'
import { Album } from './components/album/Album'
import { Auction } from './components/auction/Auction'
import { Premium } from './components/premium/Premium'
import { AuthRecoveryScreen, AuthScreen } from './components/auth/AuthScreen'
import { AuctionRegionDebug } from './components/auction/debug/AuctionRegionDebug'
import { Teams, type TeamRecord } from './components/teams/Teams'
import { Players } from './components/players/Players'
import { Confederation } from './components/confederation/Confederation'
import { Training } from './components/training/Training'
// @ts-ignore Legacy JSX module
import Competitions from './components/competition/Competitions'
import { ClubProfileGate } from './components/profile/ClubProfileGate'

const pageTitles: Record<NavKey, string> = {
  home: 'Home', teams: 'Teams', confederation: 'Confederation', auction: 'Auction Simulator',
  training: 'Training Simulator', album: 'Album', competition: 'Competition', premium: 'Lion Premium', logout: 'Logout',
}

const mobilePrimary: { key: NavKey; label: string; icon: ReactNode }[] = [
  { key: 'home', label: 'Home', icon: <HomeIcon /> },
  { key: 'teams', label: 'Teams', icon: <Users /> },
  { key: 'confederation', label: 'Confed.', icon: <Shield /> },
  { key: 'competition', label: 'Competition', icon: <Trophy /> },
]

function Application() {
  const { user, loading, configured, signOut } = useAuth()
  const routerNavigate = useNavigate()
  const [activePage, setActivePage] = useState<NavKey>(() => window.location.pathname.startsWith('/app/competitions') ? 'competition' : 'home')
  const [selectedTeam, setSelectedTeam] = useState<TeamRecord | null>(null)
  const [sidebarExpanded, setSidebarExpanded] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [recoveryMode] = useState(() => new URLSearchParams(window.location.search).get('reset-password') === '1')

  const navigate = async (page: NavKey) => {
    if (page === 'logout') {
      try { await signOut() } catch (error) { console.error('Falha ao sair:', error) }
      return
    }
    setActivePage(page)
    routerNavigate(page === 'competition' ? '/app/competitions' : '/')
    if (page !== 'teams') setSelectedTeam(null)
    setMobileMenuOpen(false)
    setSidebarExpanded(false)
  }

  if (loading) {
    return <div className="auth-loading"><span className="auth-brand-emblem"><Shield size={24}/></span><span>LION<span>TACTIC</span></span><i/></div>
  }
  if (recoveryMode && user) return <AuthRecoveryScreen />
  if (!configured || !user) return <AuthScreen />

  const displayName = String(user.user_metadata?.display_name || user.email?.split('@')[0] || 'Manager')

  return (
    <div className="app-shell">
      <Background />
      <Header onMenuClick={() => setMobileMenuOpen(true)} activeTitle={selectedTeam && activePage === 'teams' ? 'Players' : pageTitles[activePage]} displayName={displayName} email={user.email ?? ''} />
      <div className="app-body">
        <Sidebar activePage={activePage} onNavigate={navigate} expanded={sidebarExpanded} onExpandedChange={setSidebarExpanded} />
        <main className="main-content" aria-label={`${pageTitles[activePage]} workspace`}>{activePage === 'home' && <Home onNavigate={navigate} />}{activePage === 'teams' && (selectedTeam ? <Players team={selectedTeam} onBack={() => setSelectedTeam(null)} /> : <Teams onOpenTeam={setSelectedTeam} />)}{activePage === 'confederation' && <Confederation />}{activePage === 'album' && <Album onNavigate={navigate} />}{activePage === 'auction' && <Auction />}{activePage === 'training' && <Training />}{activePage === 'premium' && <Premium />}{activePage === 'competition' && <Routes><Route path="/app/competitions/*" element={<Competitions />} /></Routes>}</main>
      </div>
      <BottomPanel />

      {mobileMenuOpen && (
        <div className="mobile-drawer-backdrop" onClick={() => setMobileMenuOpen(false)}>
          <div className="mobile-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="drawer-top">
              <span className="brand-mark"><Shield size={19} /></span>
              <strong>LION<span>TACTIC</span></strong>
              <button className="icon-button" onClick={() => setMobileMenuOpen(false)} aria-label="Fechar menu"><X size={19} /></button>
            </div>
            <div className="drawer-label">ALL DESTINATIONS</div>
            <MobileDrawerNav activePage={activePage} onNavigate={navigate} />
          </div>
        </div>
      )}

      <nav className="mobile-bottom-nav" aria-label="Navegação principal">
        {mobilePrimary.map((item) => (
          <MobileNavItem key={item.key} icon={item.icon} label={item.label} active={activePage === item.key} onClick={() => void navigate(item.key)} />
        ))}
        <MobileNavItem icon={<Menu />} label="More" active={mobileMenuOpen || navigationItems.some((item) => item.key === activePage && !mobilePrimary.some((primary) => primary.key === item.key))} onClick={() => setMobileMenuOpen(true)} />
      </nav>
    </div>
  )
}

function MobileDrawerNav({ activePage, onNavigate }: { activePage: NavKey; onNavigate: (page: NavKey) => void }) {
  const icons: Record<NavKey, ReactNode> = {
    home: <House />, teams: <Users />, confederation: <Shield />, auction: <Gavel />,
    training: <Dumbbell />, album: <BookOpen />, competition: <Trophy />, premium: <Crown />, logout: <LogOut />,
  }
  return (
    <div className="drawer-nav">
      {navigationItems.map((item) => (
        <button key={item.key} className={`drawer-nav-item ${activePage === item.key ? 'active' : ''} ${item.key === 'logout' ? 'drawer-logout' : ''}`} onClick={() => void onNavigate(item.key)}>
          {icons[item.key]}<span>{item.label}</span>{activePage === item.key && <span className="nav-active-mark" />}
        </button>
      ))}
    </div>
  )
}

function MobileNavItem({ icon, label, active, onClick }: { icon: ReactNode; label: string; active: boolean; onClick: () => void }) {
  return <button className={`mobile-nav-item ${active ? 'active' : ''}`} onClick={onClick}>{icon}<span>{label}</span></button>
}

export default function App() {
  if (import.meta.env.DEV && window.location.pathname === '/debug') return <AuctionRegionDebug />
  return <AuthProvider><ClubProfileGate><Application /></ClubProfileGate></AuthProvider>
}
