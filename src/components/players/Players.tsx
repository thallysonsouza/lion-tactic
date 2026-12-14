import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Plus, UserRound, Pencil, Trash2, X, ChevronRight, Shield, Swords, Dumbbell, Check, Crown, MoreHorizontal, CalendarSync, RotateCcw } from 'lucide-react'
import './Players.css'
import { LineupAnalysis } from './LineupAnalysis'
import type { TeamRecord } from '../teams/Teams'
type Player={id?:string|number;name?:string;age?:number;marketValue?:string;position1?:string;position2?:string;position3?:string;skills?:Record<string,number|string>;createdAt?:string;updatedAt?:string;[key:string]:unknown}
const KEY='te-tools.teams', POS=['---','GK','DL','DC','DR','DMC','ML','MC','MR','AML','AMC','AMR','ST']
const SECOND:Record<string,string[]>={GK:['---'],DL:['---','DC','ML'],DC:['---','DL','DR','DMC'],DR:['---','DC','MR'],DMC:['---','DC','MC'],ML:['---','DL','MC','AML'],MC:['---','DMC','ML','MR','AMC'],MR:['---','DR','MC','AMR'],AML:['---','ML','AMC','ST'],AMC:['---','MC','AML','AMR','ST'],AMR:['---','MR','AMC','ST'],ST:['---','AML','AMC','AMR']}
const FIELD=[{label:'Defense',icon:Shield,fields:['tackling','marking','positioning','heading','bravery']},{label:'Attack',icon:Swords,fields:['passing','dribbling','crossing','shooting','finishing']},{label:'Physical',icon:Dumbbell,fields:['fitness','strength','aggression','speed','creativity']}]
const KEEPER=[{label:'Defense',icon:Shield,fields:['reflexes','agility','anticipation','rushingOut','communication']},{label:'Attack',icon:Swords,fields:['throwing','kicking','punching','aerialReach','concentration']},FIELD[2]]
const STEPS=[{label:'Information',icon:UserRound},{label:'Positions',icon:Shield},{label:'Defense',icon:Shield},{label:'Attack',icon:Swords},{label:'Physical',icon:Dumbbell}]
const emptySkills=()=>Object.fromEntries([...FIELD.flatMap(g=>g.fields),...KEEPER.flatMap(g=>g.fields)].map(k=>[k,'']))
function saveTeamPlayers(teamId:string|number,players:Player[]){let teams:TeamRecord[]=[];try{teams=JSON.parse(localStorage.getItem(KEY)||'[]')}catch{};localStorage.setItem(KEY,JSON.stringify(teams.map(t=>String(t.id)===String(teamId)?{...t,players,updatedAt:new Date().toISOString()}:t)))}
const FIELD_SKILLS=['tackling','marking','positioning','heading','bravery','passing','dribbling','crossing','shooting','finishing','fitness','strength','aggression','speed','creativity']
const GK_SKILLS=['reflexes','agility','anticipation','rushingOut','communication','throwing','kicking','punching','aerialReach','concentration','fitness','strength','aggression','speed','creativity']
function playerOverall(player:Player){
 const keys=player.position1==='GK'?GK_SKILLS:FIELD_SKILLS
 const sum=keys.reduce((total,key)=>total+(Number(player.skills?.[key])||0),0)
 return Number((sum/15).toFixed(1))
}
function playerStars(overall:number){return overall<20?1:overall<40?2:overall<60?3:overall<80?4:overall<100?5:overall<120?6:overall<140?7:overall<160?8:9}
function playerUpdated(value?:string){
 if(!value)return 'Player profile'
 const date=new Date(value);if(Number.isNaN(date.getTime()))return 'Player profile'
 const days=Math.floor((Date.now()-date.getTime())/86400000)
 if(days<=0)return 'Updated today';if(days===1)return 'Updated yesterday'
 if(days<7)return `Updated ${days} days ago`
 return `Updated ${date.toLocaleDateString()}`
}
function changePlayerSeason(player:Player,direction:1|-1):Player{
 const skills=Object.fromEntries(Object.entries(player.skills||{}).map(([key,value])=>[key,Number(value)-20*direction]))
 return {...player,age:Math.max(1,Number(player.age||18)+direction),skills,updatedAt:new Date().toISOString()}
}
function averageOf(values:Array<number|string|undefined>){
 const complete=values.every(v=>v!==undefined&&String(v).trim()!=='')
 const nums=values.map(Number)
 return complete&&nums.length===5&&nums.every(Number.isFinite)?nums.reduce((a,b)=>a+b,0)/5:null
}
function allSkillsAverage(skills:Record<string,number|string|undefined>,keys:string[]){
 const complete=keys.every(k=>skills[k]!==undefined&&String(skills[k]).trim()!=='')
 const nums=keys.map(k=>Number(skills[k]))
 return complete&&nums.length===15&&nums.every(Number.isFinite)?nums.reduce((a,b)=>a+b,0)/15:null
}
function averageLabel(value:number|null){return value===null?'—':value.toFixed(1)}
function PlayerForm({initial,onClose,onSave}:{initial:Player|null;onClose:()=>void;onSave:(p:Player)=>void}){
 const [step,setStep]=useState(0),[form,setForm]=useState<Player>(()=>initial?{...initial,skills:{...emptySkills(),...initial.skills}}:{id:Date.now(),name:'',age:18,marketValue:'',position1:'---',position2:'---',position3:'---',skills:emptySkills()})
 const skillInputRefs=useRef<Array<HTMLInputElement|null>>([])
 const groups=form.position1==='GK'?KEEPER:FIELD, group=groups[step-2], groupAverage=group?averageOf(group.fields.map(k=>form.skills?.[k])):null, overallAverage=allSkillsAverage(form.skills||{},groups.flatMap(g=>g.fields)), change=(k:string,v:string|number)=>setForm(p=>({...p,[k]:v})),skill=(k:string,v:string)=>setForm(p=>({...p,skills:{...p.skills,[k]:v}}))
 const next=()=>{if(step===0&&!(form.name || '').trim()||step===1&&form.position1==='---')return;setStep(s=>Math.min(4,s+1))}
 return <div className="players-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section className="players-modal"><header className="players-form-head"><div><small>PLAYER MANAGEMENT</small><h2>{initial?'Edit Player':'Add Player'}</h2></div><button type="button" className="p-modal-close" onClick={onClose} aria-label="Close form"><X size={18}/></button></header><div className="p-steps">{STEPS.map((s,i)=>{const I=s.icon;return <button key={s.label} className={step===i?'active':step>i?'done':''} onClick={()=>i<=step&&setStep(i)}><span>{step>i?<Check size={13}/>:<I size={13}/>}</span><small>{s.label}</small></button>})}</div><div className="p-form-body">
 {step===0&&<><h3>Player Information</h3><label>Player Name<input autoFocus maxLength={30} value={form.name} onChange={e=>change('name',e.target.value)} placeholder="Enter player name"/></label><div className="p-form-row"><label>Age<input type="number" min="15" max="50" value={form.age} onChange={e=>change('age',e.target.value)}/></label><label>Market Value<input value={form.marketValue} onChange={e=>change('marketValue',e.target.value)} placeholder="e.g. 12.5M"/></label></div></>}
 {step===1&&<><h3>Player Positions</h3><label>Primary Position<select value={form.position1} onChange={e=>setForm(p=>({...p,position1:e.target.value,position2:'---',position3:'---'}))}>{POS.map(v=><option key={v}>{v}</option>)}</select></label><div className="p-form-row"><label>Secondary Position<select value={form.position2} onChange={e=>change('position2',e.target.value)}>{(SECOND[form.position1 || '---']||['---']).map((v:string)=><option key={v}>{v}</option>)}</select></label><label>Third Position<select value={form.position3} onChange={e=>change('position3',e.target.value)}>{['---',...POS.filter(v=>v!=='---'&&v!==form.position1&&v!==form.position2)].map(v=><option key={v}>{v}</option>)}</select></label></div></>}
 {step>=2&&group&&<><h3>{group.label} Attributes</h3><p>Enter the attributes exactly as shown in Top Eleven. Press Enter to move to the next field.</p><div className="p-skills">{group.fields.map((k,index)=><label key={k}>{k.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase())}<input ref={el=>{skillInputRefs.current[index]=el}} type="number" min="-999" max="999" value={String(form.skills?.[k]??'')} onChange={e=>skill(k,e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(index<group.fields.length-1){skillInputRefs.current[index+1]?.focus()}else if(step<4){next()}else{onSave({...form,name:(form.name||'').trim(),age:Number(form.age)||18})}}}} placeholder="—"/></label>)}</div><div className="p-average-panel"><div><small>{group.label.toUpperCase()} AVERAGE</small><strong>{averageLabel(groupAverage)}</strong></div><div><small>PLAYER OVERALL</small><strong>{averageLabel(overallAverage)}</strong></div></div></>}
 </div><footer><button className="p-secondary" onClick={()=>step===0?onClose():setStep(s=>s-1)}>{step===0?'Cancel':'Back'}</button><span>STEP {step+1} / 5</span>{step===4?<button className="p-primary" disabled={!(form.name || '').trim()} onClick={()=>onSave({...form,name:(form.name||'').trim(),age:Number(form.age)||18})}>Save Player <Check size={14}/></button>:<button className="p-primary" disabled={step===0&&!(form.name || '').trim()||step===1&&form.position1==='---'} onClick={next}>Continue <ChevronRight size={14}/></button>}</footer></section></div>
}
export function Players({team,onBack}:{team:TeamRecord;onBack:()=>void}){
 const [players,setPlayers]=useState<Player[]>(team.players||[]),[form,setForm]=useState(false),[editing,setEditing]=useState<Player|null>(null),[deleting,setDeleting]=useState<Player|null>(null)
 const [menuPlayer,setMenuPlayer]=useState<string|number|null>(null)
 const [seasonAction,setSeasonAction]=useState<{kind:'new'|'undo';player:Player}|null>(null)
 const [notice,setNotice]=useState('')
 const [workspaceTab,setWorkspaceTab]=useState<'players'|'lineup'>('players')
 const save=(p:Player)=>{const now=new Date().toISOString();const saved={...p,createdAt:p.createdAt||now,updatedAt:now};const next=editing?players.map(x=>x.id===p.id?saved:x):[...players,saved];setPlayers(next);saveTeamPlayers(team.id,next);setForm(false);setEditing(null);setNotice(editing?'Player updated successfully.':'Player added successfully.')}
 const remove=()=>{if(!deleting)return;const next=players.filter(p=>p.id!==deleting.id);setPlayers(next);saveTeamPlayers(team.id,next);setDeleting(null);setNotice('Player deleted successfully.')}
 const applySeason=()=>{if(!seasonAction)return;const {kind,player}=seasonAction;const next=players.map(p=>p.id===player.id?changePlayerSeason(p,kind==='new'?1:-1):p);setPlayers(next);saveTeamPlayers(team.id,next);setSeasonAction(null);setMenuPlayer(null);setNotice(kind==='new'?'New Season completed successfully.':'Previous season restored successfully.')}
 const positions=(p:Player)=>[p.position1,p.position2,p.position3].filter(v=>v&&v!=='---').join(' · ')||'No position'
 return <section className="players-page">
  <div className="players-navigation">
   {workspaceTab==='players'
    ? <><button className="players-back" onClick={onBack}><ArrowLeft size={15}/> Back to Teams</button><button className="players-forward" onClick={()=>setWorkspaceTab('lineup')}>Lineup <ArrowRight size={15}/></button></>
    : <button className="players-back" onClick={()=>setWorkspaceTab('players')}><ArrowLeft size={15}/> Back to Players</button>}
  </div>
  <header className="players-heading"><div><small>SQUAD MANAGEMENT / {team.name.toUpperCase()}</small><h1>{workspaceTab==='players'?'Players':'Lineup & Team Analysis'}</h1><p>{workspaceTab==='players'?'Manage your squad, player attributes and development.':'Build your starting lineup and analyze team performance.'}</p></div>{workspaceTab==='players'&&<div><button className="p-scan" disabled title="Premium OpenAI Vision scanner will be connected in the next stage"><Crown size={14}/> Scan Player <b>PREMIUM</b></button><button className="p-primary" disabled={players.length>=11} onClick={()=>{setEditing(null);setForm(true)}}><Plus size={15}/> Add Player</button></div>}</header>
  {workspaceTab==='lineup' ? <LineupAnalysis team={team}/> : <>
   {notice&&<div className="players-notice" role="status">{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss"><X size={14}/></button></div>}
   {players.length===0?<div className="players-empty"><span><UserRound size={25}/></span><h2>Your squad starts here</h2><p>Add players manually. The Premium AI scanner will be connected in the next stage.</p><button className="p-primary" onClick={()=>setForm(true)}><Plus size={15}/> Add First Player</button></div>:<div className="players-grid">{players.map(p=>{const overall=playerOverall(p);return <article className={`player-card${menuPlayer===p.id?' player-card-menu-open':''}`} key={p.id}>
    <button className="player-card-main" onClick={()=>{setEditing(p);setForm(true)}} aria-label={`Edit ${p.name||'player'}`}>
     <span className="player-avatar"><UserRound size={19}/></span>
     <span className="player-card-identity"><strong>{p.name||'Unnamed Player'}</strong><small>{positions(p)}</small></span>
     <span className="player-card-stats"><span className="player-card-stat"><small>PLAYER OVERALL</small><span className="player-overall-line"><b>{overall.toFixed(1)}</b><span className="player-stars">{Array.from({length:playerStars(overall)},(_,i)=><span key={i}>★</span>)}</span></span></span><span className="player-card-stat player-age-stat"><small>AGE</small><b>{p.age??'—'}</b></span></span>
     <span className="player-card-bottom"><span>{playerUpdated(p.updatedAt||p.createdAt)}</span><span className="player-open-label">EDIT PLAYER <ChevronRight size={13}/></span></span>
    </button>
    <div className="player-menu-wrap"><button className="player-menu-trigger" onClick={()=>setMenuPlayer(menuPlayer===p.id?null:p.id??null)} aria-label={`Actions for ${p.name}`}><MoreHorizontal size={19}/></button>{menuPlayer===p.id&&<div className="player-actions-menu"><button onClick={()=>{setEditing(p);setForm(true);setMenuPlayer(null)}}><Pencil size={14}/> Edit Player</button><button onClick={()=>{setSeasonAction({kind:'new',player:p});setMenuPlayer(null)}}><CalendarSync size={14}/> New Season</button><button onClick={()=>{setSeasonAction({kind:'undo',player:p});setMenuPlayer(null)}}><RotateCcw size={14}/> Undo Season</button><button className="danger" onClick={()=>{setDeleting(p);setMenuPlayer(null)}}><Trash2 size={14}/> Delete Player</button></div>}</div>
   </article>})}</div>}
   {form&&<PlayerForm initial={editing} onClose={()=>{setForm(false);setEditing(null)}} onSave={save}/>}
   {deleting&&<div className="players-overlay"><section className="p-confirm"><h2>Delete Player</h2><p>Delete <b>{deleting.name||'this player'}</b> from {team.name}?</p><footer><button className="p-secondary" onClick={()=>setDeleting(null)}>Cancel</button><button className="p-danger" onClick={remove}>Delete Player</button></footer></section></div>}
   {seasonAction&&<div className="players-overlay"><section className="p-confirm"><h2>{seasonAction.kind==='new'?'Start New Season':'Undo Season'}</h2><p>{seasonAction.kind==='new'?`Start a new season for ${seasonAction.player.name||'this player'}? The player's age will increase by 1 year and all 15 skills will decrease by 20.`:`Restore the previous season for ${seasonAction.player.name||'this player'}? The player's age will decrease by 1 year and all 15 skills will increase by 20.`}</p><footer><button className="p-secondary" onClick={()=>setSeasonAction(null)}>Cancel</button><button className="p-primary" onClick={applySeason}>{seasonAction.kind==='new'?'Start Season':'Undo Season'}</button></footer></section></div>}
  </>}
 </section>
}
