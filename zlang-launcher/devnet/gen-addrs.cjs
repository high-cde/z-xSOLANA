const {Keypair}=require('@solana/web3.js');const fs=require('fs');
for(const n of ['party-pool','service']){const f=`test-keys/DEVNET-ONLY-${n}.json`;let kp;
 if(fs.existsSync(f))kp=Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(f))));else{kp=Keypair.generate();fs.writeFileSync(f,JSON.stringify(Array.from(kp.secretKey)),{mode:0o600});}
 console.log(n,kp.publicKey.toBase58());}
