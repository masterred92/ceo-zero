import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {duties,dutyCoverage} from '../duties.js';
test('capability registry is unique, honest and references existing modules',()=>{assert.equal(new Set(duties.map(d=>d.id)).size,duties.length);assert.equal(dutyCoverage().liveAuthority,0);for(const d of duties){assert.equal(d.liveAuthority,false);if(d.module)assert.ok(existsSync(new URL('../'+d.module,import.meta.url)));}});
