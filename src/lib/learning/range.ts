export function parseMediaRange(value:string|null,size:number):{start:number;end:number}|null {
 if(!value)return null;
 const m=/^bytes=(\d*)-(\d*)$/.exec(value);
 if(!m||(!m[1]&&!m[2])||!Number.isSafeInteger(size)||size<=0)throw new Error('Invalid range');
 let start:number,end:number;
 if(!m[1]){const n=Number(m[2]);if(!Number.isSafeInteger(n)||n<=0)throw new Error('Invalid suffix');start=Math.max(0,size-n);end=size-1;}
 else {start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),size-1):size-1;}
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)throw new Error('Invalid range');
 return {start,end};
}
