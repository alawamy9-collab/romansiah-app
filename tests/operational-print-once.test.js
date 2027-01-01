import test from 'node:test';
import assert from 'node:assert/strict';
import {printableTickets,allTicketsPrinted,failedPrintOutcome} from '../src/operational-print-once.js';
const main=state=>({key:'main',state});
const dept=(name,state)=>({key:'department:'+name,state});
test('printed tickets cannot be dispatched again and known unsent tickets can resume',()=>{
 assert.deepEqual(printableTickets([main('printed'),dept('البروست','printed'),dept('الشاورما','pending')]).map(t=>t.key),['department:الشاورما']);
 assert.equal(printableTickets([main('uncertain'),dept('البروست','pending')]).length,0);
 assert.equal(printableTickets([main('sending'),dept('البروست','pending')]).length,0);
 assert.equal(allTicketsPrinted([main('printed'),dept('البروست','printed')]),true);
 assert.equal(allTicketsPrinted([main('printed'),dept('البروست','pending')]),false);
 assert.equal(failedPrintOutcome({code:'NOT_SENT'}),'not_sent');
 assert.equal(failedPrintOutcome({code:'UNCERTAIN'}),'uncertain');
 assert.equal(failedPrintOutcome(new Error('disconnected')),'uncertain');
});
