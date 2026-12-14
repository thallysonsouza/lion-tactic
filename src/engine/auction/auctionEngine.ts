import marketValues from './auctionMarketValues.js'

export type AuctionInput = { accountLevel: number; age: number; overall: number; marketValue: string | number }
export type AuctionAnalysis = { baseOverall: number; fairPrice: number; normalizedMarketValue: number; score: number; classification: string; recommendation: string }

function normalizeMarketValue(value: string | number) {
  const text = String(value ?? '').trim().replace(',', '.').replace(/\s+/g, '').toUpperCase()
  const match = text.match(/^(\d+(?:\.\d+)?)(K|M)?$/)
  if (!match) return 0
  const amount = Number(match[1])
  return amount * (match[2] === 'K' ? 0.001 : 1)
}

export function analyzeAuction(input: AuctionInput): AuctionAnalysis | null {
  const { accountLevel, age, overall } = input
  if (![accountLevel, age, overall].every(Number.isFinite) || accountLevel < 1 || age < 18 || age > 21 || overall < 1) return null
  const baseOverall = overall - (5 - accountLevel) * 20
  const fairPrice = Number((marketValues as Record<string, Record<string, number>>)[String(age)]?.[String(baseOverall)] ?? 0)
  const normalizedMarketValue = normalizeMarketValue(input.marketValue)
  const score = fairPrice > 0 ? normalizedMarketValue / fairPrice : 0
  let classification = 'RUIM'
  if (score >= .98) classification = 'FENÔMENO'
  else if (score >= .95) classification = 'EXCELENTE'
  else if (score >= .9) classification = 'ÓTIMO'
  else if (score >= .8) classification = 'BOM'
  else if (score >= .6) classification = 'NORMAL'
  const recommendation = ['FENÔMENO','EXCELENTE'].includes(classification) ? 'GASTE AGORA!!' : classification === 'ÓTIMO' ? 'BOA!!' : 'TESTE OUTRO JOGADOR'
  return { baseOverall, fairPrice, normalizedMarketValue, score, classification, recommendation }
}
