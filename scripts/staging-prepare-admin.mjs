// Run in a trusted interactive local terminal only, never in CI or chat.
// Creates a private one-time bootstrap file using an operator-owned authenticator.
import {createInterface} from 'node:readline/promises';
import {open,realpath} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import path from 'node:path';
import * as OTPAuth from 'otpauth';
import assert from 'node:assert/strict';

async function main(){
 assert.ok(process.stdin.isTTY&&process.stdout.isTTY&&!process.env.CI,'trusted interactive terminal required');
 const file=process.env.CAMS_BOOTSTRAP_INPUT_FILE;
 assert.ok(file&&path.isAbsolute(file),'absolute protected output path required');
 const cwd=await realpath(process.cwd()),parent=await realpath(path.dirname(file));
 assert.ok(parent!==cwd&&!parent.startsWith(cwd+path.sep),'private output outside repository required');
 const rl=createInterface({input:process.stdin,output:process.stdout});
 try{
  const email=(await rl.question('Authorized administrator email: ')).trim().toLowerCase();
  const fullName=(await rl.question('Full name: ')).trim();
  const legalName=(await rl.question('Organization legal name: ')).trim();
  assert.ok(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&email.length<=180&&fullName&&fullName.length<=200&&legalName&&legalName.length<=250,'valid operator details required');
  const secret=new OTPAuth.Secret({size:20});
  const totp=new OTPAuth.TOTP({issuer:process.env.MFA_ISSUER??'RTI CyberAcademy Staging',label:email,algorithm:'SHA1',digits:6,period:30,secret});
  console.log('Add this key to your authenticator on your device (time-based, six digits): '+secret.base32);
  const mfaCode=(await rl.question('Current authenticator code: ')).trim();
  assert.ok(/^\d{6}$/.test(mfaCode)&&totp.validate({token:mfaCode,window:1})!==null,'authenticator proof failed');
  const password=randomBytes(24).toString('base64url');
  const handle=await open(file,'wx',0o600);
  try{await handle.writeFile(JSON.stringify({email,fullName,legalName,password,mfaSecret:secret.base32,mfaCode}));}finally{await handle.close();}
  console.log('Save this generated password in your personal password manager: '+password);
  console.log('Private bootstrap input created. Run bootstrap immediately before the TOTP expires. Never share this file or terminal output.');
 }finally{rl.close();}
}
main().catch(()=>{console.error('Enrollment preparation failed. No account was created.');process.exitCode=1;});
