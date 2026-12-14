import { useState } from 'react'
import {
  BadgeCheck,
  Check,
  Crown,
  LockKeyhole,
  Sparkles,
} from 'lucide-react'
import './Premium.css'

type BillingCycle = 'monthly' | 'yearly'

const plans = {
  starter: {
    name: 'Starter',
    monthly: 39.9,
    yearly: 399,
    dailyScans: 60,
    description: 'AI-powered scouting for managers who want better decisions.',
    features: [
      'OpenAI Vision player scanner',
      '60 AI scans per day',
      'Manual Auction Analyzer with AI',
      'Player data extraction and validation',
      'Full access to the LionTactic core tools',
    ],
  },
  pro: {
    name: 'Pro',
    monthly: 79.9,
    yearly: 799,
    dailyScans: 120,
    description: 'The complete intelligence suite, including automated auction monitoring.',
    features: [
      'Everything included in Starter',
      '120 AI scans per day',
      'Smart Auction desktop monitoring',
      'Automatic player matching',
      'Sound alerts for target matches',
      'Screen-disconnection alerts',
      'Priority access to new Premium tools',
    ],
  },
}

function formatPrice(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function Premium() {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly')
  const yearly = billingCycle === 'yearly'

  return (
    <section className="premium-workspace">
      <div className="premium-grid-bg" />

      <div className="premium-pricing-heading">
        <div>
          <span className="premium-section-kicker">CHOOSE YOUR PLAN</span>
          <h2>One goal. Two ways to get there.</h2>
          <p>Choose the level of intelligence that fits your management style.</p>
        </div>
        <div className="premium-billing-control" role="group" aria-label="Billing period">
          <button className={!yearly ? 'selected' : ''} onClick={() => setBillingCycle('monthly')} aria-pressed={!yearly}>Monthly</button>
          <button className={yearly ? 'selected' : ''} onClick={() => setBillingCycle('yearly')} aria-pressed={yearly}>
            Yearly <span>2 MONTHS FREE</span>
          </button>
        </div>
      </div>

      <div className="premium-plans">
        <article className="premium-plan starter-plan">
          <div className="plan-heading">
            <div className="plan-icon"><BadgeCheck size={19} /></div>
            <div><span>YOUR STARTING POINT</span><h3>{plans.starter.name}</h3></div>
            <div className="plan-status">ESSENTIAL AI</div>
          </div>
          <p className="plan-description">{plans.starter.description}</p>
          <div className="plan-price">
            <strong>{formatPrice(yearly ? plans.starter.yearly : plans.starter.monthly)}</strong>
            <span>/{yearly ? 'year' : 'month'}</span>
          </div>
          {yearly && <div className="plan-billing-note">Equivalent to {formatPrice(plans.starter.yearly / 12)} per month · 2 months free</div>}
          <div className="plan-quota">
            <div><Sparkles size={16} /><span>DAILY AI ALLOWANCE</span></div>
            <strong>{plans.starter.dailyScans} <small>scans / day</small></strong>
            <p>Daily allowance resets every day. Unused scans do not roll over.</p>
          </div>
          <div className="plan-divider" />
          <div className="plan-feature-label">STARTER INCLUDES</div>
          <ul>{plans.starter.features.map((feature) => <li key={feature}><Check size={15} />{feature}</li>)}</ul>
          <button className="premium-plan-cta" disabled><LockKeyhole size={14} /> Available at launch</button>
        </article>

        <article className="premium-plan paid-plan">
          <div className="premium-plan-glow" />
          <div className="plan-popular"><Crown size={12} /> MOST COMPLETE</div>
          <div className="plan-heading">
            <div className="plan-icon premium-icon"><Crown size={19} /></div>
            <div><span>FOR SERIOUS MANAGERS</span><h3>{plans.pro.name}</h3></div>
            <div className="plan-status coming-status">PRO ACCESS</div>
          </div>
          <p className="plan-description">{plans.pro.description}</p>
          <div className="plan-price">
            <strong>{formatPrice(yearly ? plans.pro.yearly : plans.pro.monthly)}</strong>
            <span>/{yearly ? 'year' : 'month'}</span>
          </div>
          {yearly && <div className="plan-billing-note">Equivalent to {formatPrice(plans.pro.yearly / 12)} per month · 2 months free</div>}
          <div className="plan-quota pro-quota">
            <div><Sparkles size={16} /><span>DAILY AI ALLOWANCE</span></div>
            <strong>{plans.pro.dailyScans} <small>scans / day</small></strong>
            <p>Daily allowance resets every day. Unused scans do not roll over.</p>
          </div>
          <div className="plan-divider" />
          <div className="plan-feature-label">EVERYTHING IN STARTER, PLUS</div>
          <ul>{plans.pro.features.map((feature) => <li key={feature}><Check size={15} />{feature}</li>)}</ul>
          <button className="premium-plan-cta premium-cta" disabled><LockKeyhole size={14} /> Available at launch</button>
        </article>
      </div>

      <div className="premium-footline"><span>LIONTACTIC PREMIUM</span><span>FOOTBALL INTELLIGENCE</span></div>
    </section>
  )
}
