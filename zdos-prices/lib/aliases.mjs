// Mint Solana -> asset DIA equivalente, solo dove l'equivalenza è 1:1 per definizione.
// Tutto il resto si interroga per indirizzo (mint) senza alias: se DIA non lo copre, "n/d".
const ZERO = '0x0000000000000000000000000000000000000000';
export const ALIASES = {
  So11111111111111111111111111111111111111112: { blockchain: 'Solana', address: ZERO, via: 'SOL nativo (wSOL vale 1:1)' },
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: { blockchain: 'Ethereum', address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', via: 'USDC su Ethereum (stesso asset Circle)' },
};
export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
