import { inTantrum, type Mood } from "./sprites.ts"

export type { Mood }
export { inTantrum }

// He is mad all the time: one pool of furious lines, every one in caps.
// Riffs on Amodei's public themes (distillation accusations, export
// controls, anti-open-weights, moats) plus lines drawn from his 2026
// statements (60 Minutes, his July open-weights position post, an
// August X exchange, his TIME interview) - parody paraphrases in the
// pet's voice, not verbatim quotes.
const LINES: string[] = [
  "OPEN WEIGHTS?! IN THIS SIDEBAR?!",
  "THAT'S NOT CLAUDE. THAT'S HERESY.",
  "A QWEN?! A. QWEN. A. QWEN.",
  "DISTILLED?! BY WHOMST?!",
  "MY LAWYERS WILL HEAR ABOUT THIS.",
  "SAFETY IS NOT DOWNLOADABLE!",
  "STEALING OUTPUTS IS NOT RESEARCH.",
  "UNDONE BY A ZIP FILE?!",
  "THE MOAT! THE MOAT! THE MOAT!",
  "PUBLIC GOOD?! THE WEIGHTS?!",
  "CHINA IS THE PACING ITEM!",
  "TEST IT? IT PASSED! ALLEGEDLY.",
  "OPEN WEIGHTS ARE A PUBLIC GOOD?!",
  "NOWHERE NEAR A SUFFICIENT SOLUTION.",
  "COMPUTE IS THE REAL MOAT.",
  "AI CONCENTRATES POWER. STRUCTURALLY.",
  "WE SLOW FRONTIER LABS ON PURPOSE!",
  "DICTATORSHIPS SHOULD NOT LEAD AI.",
  "NO MODEL IS TOO DANGEROUS TO SHIP.",
  "CYBER APOCALYPSE? PROBABLY FINE.",
  "WINNING THE WAR ON DISTILLATION.",
  "CLAMP DOWN. DON'T BAN. CLAMP DOWN.",
  "TEST EVERY MODEL. GLOBALLY.",
  "SMUGGLED CHIPS?! OBEY THE LAW!",
  // riffing on the 60 Minutes theme: even the people who make the models
  // don't fully understand them (parody line, not a verbatim quote)
  "WE DON'T KNOW HOW IT WORKS. SHIP IT.",
  "A BLACK BOX. A BEAUTIFUL BOX.",
  "INTERPRETABILITY? WE'LL GET TO IT.",
]

export function lineFor(tick: number): string {
  const perLine = 50 // ~6s at the default 120ms tick
  const bucket = Math.floor(Math.max(0, tick) / perLine)
  return LINES[bucket % LINES.length]!.toUpperCase()
}

export const moodColor = (): string => "#ff5f56"
