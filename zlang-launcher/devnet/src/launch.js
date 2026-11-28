// ZLang by ZDOS — flusso di lancio reale (solo devnet nel launcher). Costruisce transazioni nel browser; la firma resta al wallet.
import {
  Connection, PublicKey, Keypair, Transaction, TransactionInstruction, SystemProgram, ComputeBudgetProgram,
  spl, Buffer, priorityIxs, confirmSig, MEMO_PROGRAM, METADATA_PROGRAM, TOKEN_PROGRAM, TOKEN_2022_PROGRAM
} from './core.js';
import { createInitializeInstruction, createUpdateAuthorityInstruction, pack } from '@solana/spl-token-metadata';
import { CpAmm, ActivationType, BaseFeeMode, CollectFeeMode, MIN_SQRT_PRICE, MAX_SQRT_PRICE, getBaseFeeParams } from '@meteora-ag/cp-amm-sdk';
import BN from 'bn.js';

export { Keypair, PublicKey };

function str(s) { const b = Buffer.from(s, 'utf8'); const l = Buffer.alloc(4); l.writeUInt32LE(b.length); return Buffer.concat([l, b]); }

/** createMetadataAccountV3 scritto a mano (nessuna libreria in più). */
export function metadataV3Ix({ mint, authority, payer, name, symbol, uri, isMutable }) {
  const [pda] = PublicKey.findProgramAddressSync([Buffer.from('metadata'), METADATA_PROGRAM.toBuffer(), mint.toBuffer()], METADATA_PROGRAM);
  const fee = Buffer.alloc(2);
  const data = Buffer.concat([Buffer.from([33]), str(name), str(symbol), str(uri || ''), fee, Buffer.from([0, 0, 0]), Buffer.from([isMutable ? 1 : 0]), Buffer.from([0])]);
  return new TransactionInstruction({
    programId: METADATA_PROGRAM, data,
    keys: [
      { pubkey: pda, isSigner: false, isWritable: true },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: authority, isSigner: true, isWritable: false },
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
  });
}

export function memoIx(text, signer) {
  return new TransactionInstruction({ programId: MEMO_PROGRAM, data: Buffer.from(text, 'utf8'), keys: signer ? [{ pubkey: signer, isSigner: true, isWritable: false }] : [] });
}

/**
 * Costruisce i passi del lancio.
 * p: {name,symbol,decimals,supply(BigInt),uri,std:'spl'|'t22',transferFeeBps,transferFeeMax(BigInt),revokeMint,revokeFreeze,lock,immutableMeta,
 *     seedLamports,poolPct,feeBps,zdosLamports,partyLamports,partyPool,service,specHash}
 */
export function planLaunch(conn, creator, mintKp, p, settings) {
  const mint = mintKp.publicKey, mintProgram = p.std === 't22' ? TOKEN_2022_PROGRAM : TOKEN_PROGRAM;
  const prio = () => priorityIxs(settings);
  const positionNft = Keypair.generate();
  const steps = [];

  // 1 · token: mint, metadati, conio, revoca autorità
  steps.push({
    id: 'mint', label: 'Crea il token, i metadati e conia la supply',
    async build() {
      const ixs = [...prio()];
      const ata = spl.getAssociatedTokenAddressSync(mint, creator, false, mintProgram);
      if (p.std === 't22') {
        const exts = [spl.ExtensionType.MetadataPointer]; if (p.transferFeeBps > 0) exts.push(spl.ExtensionType.TransferFeeConfig);
        const space = spl.getMintLen(exts);
        const meta = { mint, name: p.name, symbol: p.symbol, uri: p.uri || '', additionalMetadata: [] };
        const metaLen = spl.TYPE_SIZE + spl.LENGTH_SIZE + pack({ ...meta, updateAuthority: creator }).length;
        const lamports = await conn.getMinimumBalanceForRentExemption(space + metaLen);
        ixs.push(SystemProgram.createAccount({ fromPubkey: creator, newAccountPubkey: mint, space, lamports, programId: TOKEN_2022_PROGRAM }));
        ixs.push(spl.createInitializeMetadataPointerInstruction(mint, creator, mint, TOKEN_2022_PROGRAM));
        if (p.transferFeeBps > 0) ixs.push(spl.createInitializeTransferFeeConfigInstruction(mint, creator, creator, p.transferFeeBps, p.transferFeeMax, TOKEN_2022_PROGRAM));
        ixs.push(spl.createInitializeMint2Instruction(mint, p.decimals, creator, creator, TOKEN_2022_PROGRAM));
        ixs.push(createInitializeInstruction({ programId: TOKEN_2022_PROGRAM, metadata: mint, updateAuthority: creator, mint, mintAuthority: creator, name: p.name, symbol: p.symbol, uri: p.uri || '' }));
      } else {
        const lamports = await conn.getMinimumBalanceForRentExemption(spl.MINT_SIZE);
        ixs.push(SystemProgram.createAccount({ fromPubkey: creator, newAccountPubkey: mint, space: spl.MINT_SIZE, lamports, programId: TOKEN_PROGRAM }));
        ixs.push(spl.createInitializeMint2Instruction(mint, p.decimals, creator, creator, TOKEN_PROGRAM));
        ixs.push(metadataV3Ix({ mint, authority: creator, payer: creator, name: p.name, symbol: p.symbol, uri: p.uri || '', isMutable: !p.immutableMeta }));
      }
      ixs.push(spl.createAssociatedTokenAccountIdempotentInstruction(creator, ata, creator, mint, mintProgram));
      ixs.push(spl.createMintToInstruction(mint, ata, creator, p.supply, [], mintProgram));
      if (p.std === 't22' && p.immutableMeta) ixs.push(createUpdateAuthorityInstruction({ programId: TOKEN_2022_PROGRAM, metadata: mint, oldAuthority: creator, newAuthority: null }));
      if (p.std === 't22' && p.transferFeeBps > 0) ixs.push(spl.createSetAuthorityInstruction(mint, creator, spl.AuthorityType.TransferFeeConfig, null, [], TOKEN_2022_PROGRAM));
      if (p.revokeMint) ixs.push(spl.createSetAuthorityInstruction(mint, creator, spl.AuthorityType.MintTokens, null, [], mintProgram));
      if (p.revokeFreeze) ixs.push(spl.createSetAuthorityInstruction(mint, creator, spl.AuthorityType.FreezeAccount, null, [], mintProgram));
      return { ixs, signers: [mintKp] };
    },
  });

  // 2 · pool di liquidità (protocollo Solana standard) + blocco LP nella stessa transazione
  steps.push({
    id: 'pool', label: p.lock ? 'Crea il pool di liquidità e blocca la liquidità' : 'Crea il pool di liquidità',
    async build() {
      const cp = new CpAmm(conn);
      const wsol = spl.NATIVE_MINT;
      const tokenAmt = new BN(((p.supply * BigInt(p.poolPct)) / 100n).toString());
      const solAmt = new BN(String(p.seedLamports));
      // ordine dei mint: A è la chiave più piccola
      const mintIsA = Buffer.compare(mint.toBuffer(), wsol.toBuffer()) < 0;
      const A = mintIsA ? mint : wsol, B = mintIsA ? wsol : mint;
      const aAmt = mintIsA ? tokenAmt : solAmt, bAmt = mintIsA ? solAmt : tokenAmt;
      const aProg = mintIsA ? mintProgram : TOKEN_PROGRAM, bProg = mintIsA ? TOKEN_PROGRAM : mintProgram;
      const collectFeeMode = CollectFeeMode.BothToken;
      const { initSqrtPrice, liquidityDelta } = cp.preparePoolCreationParams({ tokenAAmount: aAmt, tokenBAmount: bAmt, minSqrtPrice: MIN_SQRT_PRICE, maxSqrtPrice: MAX_SQRT_PRICE, collectFeeMode });
      const baseFee = getBaseFeeParams({ baseFeeMode: BaseFeeMode.FeeTimeSchedulerLinear, feeTimeSchedulerParam: { startingFeeBps: p.feeBps, endingFeeBps: p.feeBps, numberOfPeriod: 0, totalDuration: 0 } });
      const r = await cp.createCustomPool({
        payer: creator, creator, positionNft: positionNft.publicKey, tokenAMint: A, tokenBMint: B, tokenAAmount: aAmt, tokenBAmount: bAmt,
        sqrtMinPrice: MIN_SQRT_PRICE, sqrtMaxPrice: MAX_SQRT_PRICE, liquidityDelta, initSqrtPrice,
        poolFees: { baseFee, compoundingFeeBps: 0, padding: 0, dynamicFee: null }, hasAlphaVault: false,
        activationType: ActivationType.Timestamp, collectFeeMode, activationPoint: null, tokenAProgram: aProg, tokenBProgram: bProg, isLockLiquidity: !!p.lock,
      });
      steps.poolAddress = r.pool; steps.positionAddress = r.position;
      return { ixs: [...prio(), ...r.tx.instructions], signers: [positionNft], cuManaged: true, meta: { pool: r.pool.toBase58(), position: r.position && r.position.toBase58 ? r.position.toBase58() : null } };
    },
  });

  // 3 · commissione ZDOS (router) + ricevuta ZLang (Memo)
  steps.push({
    id: 'fee', label: 'Paga la commissione ZDOS e scrive la ricevuta ZLang',
    async build() {
      const ixs = [...prio()];
      ixs.push(SystemProgram.transfer({ fromPubkey: creator, toPubkey: p.partyPool, lamports: p.partyLamports }));
      ixs.push(SystemProgram.transfer({ fromPubkey: creator, toPubkey: p.service, lamports: p.zdosLamports - p.partyLamports }));
      ixs.push(memoIx('ZLANG:LAUNCH:v1:' + p.specHash, creator));
      return { ixs, signers: [] };
    },
  });
  steps.mint = mint; steps.positionNft = positionNft.publicKey;
  return steps;
}

/** Esegue un passo: costruisce, firma in locale ciò che serve, simula, chiede la firma al wallet, invia e conferma. */
export async function runStep(conn, wallet, step, hooks = {}) {
  const b = await step.build();
  const tx = new Transaction();
  b.ixs.forEach(ix => tx.add(ix));
  tx.feePayer = wallet.publicKey;
  const bh = await conn.getLatestBlockhash('confirmed');
  tx.recentBlockhash = bh.blockhash;
  if (b.signers.length) tx.partialSign(...b.signers);
  const sim = await conn.simulateTransaction(tx);
  if (sim.value.err) {
    const logs = (sim.value.logs || []).slice(-6).join(' | ');
    throw new Error('Simulazione fallita: ' + JSON.stringify(sim.value.err) + (logs ? ' · ' + logs : ''));
  }
  hooks.onSimulated && hooks.onSimulated(sim.value.unitsConsumed);
  const signed = await wallet.signTransaction(tx);
  const raw = signed.serialize();
  const sig = await conn.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 3 });
  hooks.onSent && hooks.onSent(sig);
  await confirmSig(conn, sig);
  return { sig, meta: b.meta };
}
