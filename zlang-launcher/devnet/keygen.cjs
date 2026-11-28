const {Keypair,Connection,LAMPORTS_PER_SOL}=require('@solana/web3.js');const fs=require('fs');
const f='test-keys/DEVNET-ONLY-throwaway.json';fs.mkdirSync('test-keys',{recursive:true,mode:0o700});
let kp; if(fs.existsSync(f)){kp=Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(f))));} else {kp=Keypair.generate();fs.writeFileSync(f,JSON.stringify(Array.from(kp.secretKey)),{mode:0o600});}
console.log('pubkey',kp.publicKey.toBase58());
(async()=>{const c=new Connection('https://api.devnet.solana.com','confirmed');
 console.log('bal',(await c.getBalance(kp.publicKey))/LAMPORTS_PER_SOL);
 try{const s=await c.requestAirdrop(kp.publicKey,2*LAMPORTS_PER_SOL);await c.confirmTransaction(s,'confirmed');console.log('airdrop ok',s)}catch(e){console.log('airdrop err',e.message.slice(0,200))}
 console.log('bal',(await c.getBalance(kp.publicKey))/LAMPORTS_PER_SOL);})();
