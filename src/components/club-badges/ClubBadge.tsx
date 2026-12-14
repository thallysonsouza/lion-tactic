import { useId } from "react";
import "./clubBadges.css";

type BadgeDesign = {
  label: string;
  colors: [string, string, string];
  animal: "lion" | "wolf" | "dragon" | "eagle";
};

const designs: Record<string, BadgeDesign> = {
  "royal-lion": { label: "Royal Lion", colors: ["#f8d76a", "#8e5d0b", "#171717"], animal: "lion" },
  "arctic-wolf": { label: "Arctic Wolf", colors: ["#8ce6ff", "#c8d8ef", "#102447"], animal: "wolf" },
  "emerald-dragon": { label: "Emerald Dragon", colors: ["#62f2a2", "#a8b7b2", "#073322"], animal: "dragon" },
  "imperial-eagle": { label: "Imperial Eagle", colors: ["#ff5555", "#e2e5eb", "#350d14"], animal: "eagle" },
  "obsidian-panther": { label: "Obsidian Panther", colors: ["#c78cff", "#77708f", "#21142f"], animal: "wolf" },
  "crimson-phoenix": { label: "Crimson Phoenix", colors: ["#ff865c", "#f4c66e", "#421a16"], animal: "eagle" },
  "titan-bull": { label: "Titan Bull", colors: ["#e7a66c", "#d9d0bd", "#39251b"], animal: "lion" },
  "frost-falcon": { label: "Frost Falcon", colors: ["#8bdcff", "#e4f4ff", "#102b42"], animal: "eagle" },
  "venom-cobra": { label: "Venom Cobra", colors: ["#a8ed65", "#d2dca9", "#20351a"], animal: "dragon" },
  "storm-shark": { label: "Storm Shark", colors: ["#70c9df", "#c3d6df", "#142b3b"], animal: "wolf" },
  "royal-stag": { label: "Royal Stag", colors: ["#d9b56d", "#f0dfb4", "#342817"], animal: "eagle" },
  "inferno-tiger": { label: "Inferno Tiger", colors: ["#ff9b45", "#f5d18c", "#401d12"], animal: "lion" },
  "midnight-fox": { label: "Midnight Fox", colors: ["#f08caa", "#e8d4e0", "#321b35"], animal: "wolf" },
  "steel-bear": { label: "Steel Bear", colors: ["#aab9c8", "#e0e6ec", "#202b38"], animal: "lion" },
};

function Animal({ type, accent }: { type: BadgeDesign["animal"]; accent: string }) {
  if (type === "lion") return <g fill="none" stroke={accent} strokeWidth="5" strokeLinejoin="round"><path d="M100 47 113 59 132 55 137 74 153 85 145 103 151 121 132 130 124 149 104 143 88 154 76 137 56 134 60 114 48 99 62 83 62 64 83 62Z" fill={`${accent}22`}/><path d="M74 89 88 75 100 85 112 75 126 89 122 111 111 126 99 132 87 126 76 111Z" fill="#d8ad42"/><path d="M85 101h7m16 0h7M93 116l7 4 7-4" stroke="#171717" strokeWidth="4" strokeLinecap="round"/></g>;
  if (type === "wolf") return <g fill="none" stroke={accent} strokeWidth="5" strokeLinejoin="round"><path d="M63 72 54 43 86 60 100 52 114 60 146 43 137 76 144 104 126 132 100 151 74 132 56 104Z" fill={`${accent}20`}/><path d="M72 82 91 89 100 82 109 89 128 82 119 113 100 132 81 113Z" fill="#d8e6f5"/><path d="m83 98 10 3m14 0 10-3m-17 18 7 0" stroke="#102447" strokeWidth="4" strokeLinecap="round"/></g>;
  if (type === "dragon") return <g fill="none" stroke={accent} strokeWidth="5" strokeLinejoin="round"><path d="M100 53c-24-20-39-6-34 13-18-3-27 12-12 25-8 19 5 32 23 26 1 20 20 31 35 18 14 7 29-3 27-19 18-8 17-28 1-34 7-20-11-33-28-20Z" fill={`${accent}20`}/><path d="M76 93c18-20 40-17 54 0-13 0-18 9-23 19l-8 19-8-17c-4-9-8-15-15-21Z" fill="#9ce6bd"/><path d="m111 91 10 3m-26 19 9 3" stroke="#073322" strokeWidth="4" strokeLinecap="round"/></g>;
  return <g fill="none" stroke={accent} strokeWidth="5" strokeLinejoin="round"><path d="M99 63 70 40 73 78 49 96 68 111 62 139 91 126 100 146 109 126 138 139 132 111 151 96 127 78 130 40Z" fill={`${accent}20`}/><path d="M100 68 86 90 91 111 100 125 109 111 114 90Z" fill="#e5e8ef"/><path d="m87 92 8 3m10 0 8-3m-13 18 0 7" stroke="#350d14" strokeWidth="4" strokeLinecap="round"/></g>;
}

export function ClubBadge({ design = "royal-lion", clubName = "YOUR CLUB", size = 180, className = "" }: { design?: string; clubName?: string; size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const config = designs[design] || designs["royal-lion"];
  const safeName = (clubName || "YOUR CLUB").trim().slice(0, 24).toUpperCase();
  const text = safeName.length > 17 ? `${safeName.slice(0, 16)}…` : safeName;
  return (
    <svg className={`club-badge ${className}`} width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={`${config.label} badge for ${safeName}`}>
      <defs>
        <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1"><stop stopColor={config.colors[0]}/><stop offset=".48" stopColor="#fff2c0"/><stop offset="1" stopColor={config.colors[1]}/></linearGradient>
        <linearGradient id={`${id}-field`} x1="0" y1="0" x2="1" y2="1"><stop stopColor={config.colors[2]}/><stop offset="1" stopColor="#080a0e"/></linearGradient>
        <path id={`${id}-arc`} d="M 28 98 A 72 72 0 0 1 172 98" />
        <filter id={`${id}-shadow`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.5"/></filter>
      </defs>
      <circle cx="100" cy="100" r="96" fill="#050505" stroke={`${config.colors[0]}55`} strokeWidth="2"/>
      <circle cx="100" cy="100" r="88" fill={`url(#${id}-field)`} stroke={`url(#${id}-metal)`} strokeWidth="4"/>
      <circle cx="100" cy="100" r="78" fill="none" stroke={config.colors[0]} strokeWidth="1.5" opacity=".75"/>
      <path d="M100 31 151 50 160 112 100 174 40 112 49 50Z" fill={`url(#${id}-field)`} stroke={`url(#${id}-metal)`} strokeWidth="4"/>
      <path d="M100 39 143 55 150 108 100 160 50 108 57 55Z" fill="none" stroke={config.colors[0]} strokeWidth="1.4" opacity=".7"/>
      <path d="M83 34 100 17 117 34 111 43 89 43Z" fill={`url(#${id}-metal)`} stroke={config.colors[1]} strokeWidth="1"/>
      <Animal type={config.animal} accent={config.colors[0]}/>
      <circle cx="100" cy="151" r="11" fill="#101318" stroke={`url(#${id}-metal)`} strokeWidth="2"/>
      <path d="M94 146 100 143 106 146 106 153 100 158 94 153Z" fill={config.colors[0]}/>
      <text fill={config.colors[0]} fontSize="10" fontWeight="800" letterSpacing="1.5"><textPath href={`#${id}-arc`} startOffset="50%" textAnchor="middle">{text}</textPath></text>
      <circle cx="26" cy="101" r="3" fill={config.colors[0]}/><circle cx="174" cy="101" r="3" fill={config.colors[0]}/>
      <text x="100" y="188" fill="#d5d5d5" fontSize="6" textAnchor="middle" letterSpacing="2">LIONTACTIC CLUB</text>
    </svg>
  );
}

export const CLUB_BADGE_OPTIONS = Object.entries(designs).map(([id, item]) => ({ id, label: item.label }));
