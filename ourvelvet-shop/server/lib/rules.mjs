// Velvet Shop · regole di pubblicazione (controllo automatico di base; la decisione finale è dello staff).
// © 2026 ZDOS1.3
const PATTERNS = [
  [/\bescort\b|accompagnatric|incontr[oi]\s+(a\s+pagamento|privat|reali)|prestazion[ei]\s+sessual|sesso\s+a\s+pagamento|servizi\s+sessual|massagg[io]\s+(erotic|hard|con\s+finale)|webcam\s+privat|sexting\s+a\s+pagamento/i, "servizi sessuali, escort o incontri a pagamento non sono ammessi"],
  [/minorenn|under\s*18|\bteen|\bloli|\bshota|\bunderage|scolaret|\bpedo|bambin[oaie]\s+(nud|sex)|\bjailbait|\bschoolgirl/i, "niente che coinvolga minori o personaggi dall'aspetto di minori"],
  [/\bleak(ed|s)?\b|onlyfans\s+(leak|gratis)|\bcrack(ato|ed)?\b|\bkeygen\b|\bwarez\b|\bripp(ato|ed)\b|\bpirat(a|ato|eria)\b/i, "niente materiale di terzi senza diritti (leak, crack, copie pirata)"],
  [/rendiment[oi]\s+garantit|guadagn[oi]\s+garantit|\b\d{2,}x\b|\bpump\b|to\s+the\s+moon|profitt[oi]\s+sicur/i, "niente promesse di rendimento o di prezzo"],
];
export function checkText(...parts) {
  const t = parts.filter(Boolean).join(" \n ");
  for (const [re, why] of PATTERNS) if (re.test(t)) return why;
  return null;
}
export const RULES = [
  "Solo maggiorenni. OurVelvet è 18+ e basato sul consenso; safeword ROSSO.",
  "Vietati servizi sessuali, escort, incontri a pagamento o qualsiasi prestazione dal vivo.",
  "Vietato tutto ciò che coinvolge minori o personaggi dall'aspetto di minori.",
  "Solo contenuti tuoi o di cui hai i diritti: niente materiale di terzi, leak, crack o copie.",
  "Niente contenuti espliciti nelle copertine e nelle descrizioni pubbliche.",
  "Niente promesse di rendimento, di prezzo o di guadagno crypto.",
  "Niente malware o file eseguibili nascosti negli archivi.",
];
