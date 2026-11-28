import {describe,it,expect} from 'vitest';
import {parseMediaRange} from '../src/lib/learning/range';
describe('Private media byte range',()=>{it('handles bounded, open and suffix requests',()=>{expect(parseMediaRange('bytes=2-4',10)).toEqual({start:2,end:4});expect(parseMediaRange('bytes=8-',10)).toEqual({start:8,end:9});expect(parseMediaRange('bytes=-3',10)).toEqual({start:7,end:9});});it('rejects multiple or invalid ranges',()=>{for(const x of ['bytes=10-','bytes=5-2','bytes=0-1,3-4','bytes=-0'])expect(()=>parseMediaRange(x,10)).toThrow();});});
