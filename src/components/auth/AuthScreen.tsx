import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Facebook, LockKeyhole, Mail, Shield, UserRound, Zap } from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'

type AuthMode = 'login' | 'signup' | 'forgot' | 'reset'
type Props = { initialMode?: AuthMode }

function readableError(message: string) {
  const value = message.toLowerCase()
  if (value.includes('invalid login credentials')) return 'E-mail ou senha incorretos.'
  if (value.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar.'
  if (value.includes('user already registered')) return 'Este e-mail já possui uma conta. Entre ou recupere sua senha.'
  if (value.includes('password should be at least')) return 'A senha precisa ter pelo menos 6 caracteres.'
  if (value.includes('rate limit')) return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'
  if (value.includes('invalid api key') || value.includes('apikey')) return 'A chave pública do Supabase parece inválida. Confira o VITE_SUPABASE_PUBLISHABLE_KEY no .env.local.'
  if (value.includes('failed to fetch') || value.includes('network')) return 'Não foi possível conectar ao Supabase. Confira a URL do projeto, sua conexão e as configurações de rede.'
  if (value.includes('provider is not enabled') || value.includes('unsupported provider')) return 'O login com Facebook ainda não está habilitado em Authentication → Sign In / Providers no Supabase.'
  return message
}

export function AuthScreen({ initialMode = 'login' }: Props) {
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const changeMode = (next: AuthMode) => {
    setMode(next)
    setMessage('')
    setError('')
    setPassword('')
    setConfirmPassword('')
  }

  async function handleFacebookLogin() {
    setMessage('')
    setError('')
    if (!supabase) {
      setError('Configure a URL e a chave pública do Supabase no arquivo .env.local.')
      return
    }

    setBusy(true)
    try {
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: 'facebook',
        options: {
          // Retorna à raiz da SPA; o Supabase processa o callback pela sessão na URL.
          redirectTo: window.location.origin,
        },
      })
      if (authError) throw authError
    } catch (oauthError) {
      setError(readableError(oauthError instanceof Error ? oauthError.message : 'Não foi possível iniciar o login com Facebook.'))
      setBusy(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setError('')
    if (!supabase) return
    if (mode === 'signup' && password.length < 8) {
      setError('Crie uma senha com pelo menos 8 caracteres.')
      return
    }
    if ((mode === 'signup' || mode === 'reset') && password !== confirmPassword) {
      setError('As senhas não coincidem.')
      return
    }

    setBusy(true)
    try {
      if (mode === 'login') {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (authError) throw authError
      } else if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { display_name: name.trim() },
            emailRedirectTo: window.location.origin,
          },
        })
        if (authError) throw authError
        if (data.session) setMessage('Conta criada! Estamos preparando seu acesso...')
        else setMessage('Cadastro recebido! Confira seu e-mail para confirmar a conta.')
      } else if (mode === 'forgot') {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/?reset-password=1`,
        })
        if (authError) throw authError
        setMessage('Se houver uma conta com esse e-mail, enviaremos um link para redefinir sua senha.')
      } else {
        const { error: authError } = await supabase.auth.updateUser({ password })
        if (authError) throw authError
        setMessage('Senha atualizada. Você já pode continuar no LionTactic.')
        changeMode('login')
      }
    } catch (submitError) {
      setError(readableError(submitError instanceof Error ? submitError.message : 'Não foi possível concluir a solicitação.'))
    } finally {
      setBusy(false)
    }
  }

  const titles: Record<AuthMode, { eyebrow: string; title: string; subtitle: string; action: string }> = {
    login: { eyebrow: 'WELCOME BACK', title: 'Entre no jogo.', subtitle: 'Acesse seu centro de comando e continue evoluindo sua equipe.', action: 'Entrar na plataforma' },
    signup: { eyebrow: 'JOIN THE PLATFORM', title: 'Crie sua conta.', subtitle: 'Comece gratuitamente e tenha suas ferramentas em um só lugar.', action: 'Criar minha conta' },
    forgot: { eyebrow: 'ACCOUNT RECOVERY', title: 'Recupere o acesso.', subtitle: 'Informe seu e-mail e enviaremos as instruções para redefinir sua senha.', action: 'Enviar link de recuperação' },
    reset: { eyebrow: 'NEW CREDENTIALS', title: 'Nova senha.', subtitle: 'Escolha uma nova senha segura para sua conta.', action: 'Salvar nova senha' },
  }
  const copy = titles[mode]

  return (
    <main className="auth-screen">
      <div className="auth-atmosphere" aria-hidden="true" />
      <section className="auth-brand-panel">
        <div className="auth-brand-lockup">
          <span className="auth-brand-emblem"><Shield size={25} /></span>
          <span className="auth-brand-name">LION<span>TACTIC</span><small>FOOTBALL INTELLIGENCE</small></span>
        </div>
        <div className="auth-brand-message">
          <span className="auth-kicker"><i /> THE NEXT LEVEL OF MANAGEMENT</span>
          <h1>Inteligência para<br /><span>vencer.</span></h1>
          <p>Transforme informação em estratégia. Gerencie seu elenco, analise desempenho e tome decisões com confiança.</p>
        </div>
        <div className="auth-brand-footer"><span>BUILT FOR MANAGERS</span><span>© LIONTACTIC 2026</span></div>
        <div className="auth-orbit" aria-hidden="true"><div className="orbit-ring orbit-ring-one"/><div className="orbit-ring orbit-ring-two"/><div className="orbit-core"><Shield size={56}/><b>LT</b></div><span className="orbit-tag">TACTICAL ENGINE <i /></span></div>
      </section>

      <section className="auth-form-panel">
        <div className="auth-mobile-brand"><span className="auth-brand-emblem"><Shield size={22}/></span><b>LION<span>TACTIC</span></b></div>
        <div className="auth-form-wrap">
          <div className="auth-form-heading">
            <span className="auth-kicker"><i /> {copy.eyebrow}</span>
            <h2>{copy.title}</h2>
            <p>{copy.subtitle}</p>
          </div>

          {!isSupabaseConfigured && (
            <div className="auth-config-notice" role="status">
              <LockKeyhole size={17}/><div><strong>Conexão pendente</strong><span>Configure a URL e a chave pública do Supabase no arquivo .env.local para ativar a autenticação.</span></div>
            </div>
          )}
          {error && <div className="auth-alert error" role="alert">{error}</div>}
          {message && <div className="auth-alert success" role="status"><CheckCircle2 size={17}/>{message}</div>}

          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === 'signup' && <label className="auth-field"><span>Nome</span><div className="auth-input-wrap"><UserRound size={17}/><input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Como podemos chamar você?" required minLength={2}/></div></label>}
            {mode !== 'reset' && <label className="auth-field"><span>E-mail</span><div className="auth-input-wrap"><Mail size={17}/><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="seuemail@exemplo.com" required/></div></label>}
            {mode !== 'forgot' && <label className="auth-field"><span>Senha</span><div className="auth-input-wrap"><LockKeyhole size={17}/><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={mode === 'login' ? 'Digite sua senha' : 'Mínimo de 8 caracteres'} required minLength={mode === 'login' ? 1 : 8}/><button type="button" className="auth-password-toggle" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>}
            {(mode === 'signup' || mode === 'reset') && <label className="auth-field"><span>Confirmar senha</span><div className="auth-input-wrap"><LockKeyhole size={17}/><input type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Digite a senha novamente" required minLength={8}/></div></label>}
            {mode === 'login' && <div className="auth-form-options"><span><Shield size={13}/> Conexão segura</span><button type="button" onClick={() => changeMode('forgot')}>Esqueceu a senha?</button></div>}
            <button className="auth-submit" type="submit" disabled={busy || !isSupabaseConfigured}>{busy ? 'Aguarde...' : copy.action}<ArrowRight size={17}/></button>
          </form>

          {(mode === 'login' || mode === 'signup') && (
            <>
              <div className="auth-divider"><span />OU<span /></div>
              <button
                className="auth-facebook"
                type="button"
                onClick={() => void handleFacebookLogin()}
                disabled={busy || !isSupabaseConfigured}
              >
                <Facebook size={17} fill="currentColor" />
                Continuar com Facebook
              </button>
            </>
          )}

          <div className="auth-switch">
            {mode === 'login' ? <>Ainda não tem uma conta? <button onClick={() => changeMode('signup')}>Criar conta</button></> : mode === 'signup' ? <>Já possui uma conta? <button onClick={() => changeMode('login')}>Fazer login</button></> : <button className="auth-back" onClick={() => changeMode('login')}><ArrowLeft size={14}/> Voltar para o login</button>}
          </div>
          <div className="auth-trust"><span><LockKeyhole size={13}/> Seus dados protegidos</span><span><Zap size={13}/> Acesso seguro</span></div>
        </div>
        <div className="auth-mobile-footer">LIONTACTIC · FOOTBALL INTELLIGENCE</div>
      </section>
    </main>
  )
}

export function AuthRecoveryScreen() {
  return <AuthScreen initialMode="reset" />
}
