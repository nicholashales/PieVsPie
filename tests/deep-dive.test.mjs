import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';

test('public deep-dive data returns aggregate notes, matrix scores and 2025 standings', async () => {
  const current = [
    {code:'0001', red:'Bruno Marzipan', white:'Dr Choux', red_votes:2, white_votes:1,
      note_text:'Buttery pastry\u001eGood spice'},
    {code:'0002', red:'Ariana Gran-dough', white:'Tom Crust', red_votes:0, white_votes:0, note_text:null}
  ];
  const legacy = [
    {year:'2025', code:'A', red:'Bruno Marzipan', white:'Dr Choux', red_votes:3, white_votes:1},
    {year:'2025', code:'B', red:'Dr Choux', white:'Tom Crust', red_votes:2, white_votes:1}
  ];
  const env = {DB:{prepare(sql){return {async all(){return {results:sql.includes('registered_fights') ? current : legacy}}}}}};
  const response = await worker.fetch(new Request('https://pievspie.online/api/deep-dive-data'), env);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.matches[0].notes, ['Buttery pastry', 'Good spice']);
  assert.equal(body.matches[1].red_votes, 0);
  assert.equal(body.history['2025'][0].rank, 1);
  assert.equal(JSON.stringify(body).includes('judge_id'), false);
});
