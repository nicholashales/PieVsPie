import { fighters } from './roster.mjs';
import { qualifyingCandidates } from './qualifying-roster.mjs';
import { parseFightLink } from './fight-link.mjs?v=2';
import { manualProof, syncDistinctChoices } from './fighter-verification.mjs';

const byId = id => document.getElementById(id);
const codeInput = byId('pieCode');
const verifyButton = byId('verifyFight');
const finalIds=new Set([6,38,35,25,40,34,27,4,43,44,37,41,42,11,33,9,12,7,36,31,5,16,45,8,30,47,29,13,49,32,50,39,10]);
const verifiedCandidates=qualifyingCandidates.filter(f=>finalIds.has(f.id)).sort((a,b)=>a.name.localeCompare(b.name));
const isSecureCode=code=>/^\d{4}$/.test(code);
const verification=new Map();
function saveProof(code,proof){
 verification.set(code,proof);
 try{sessionStorage.setItem('pvp-fight-proof:'+code,JSON.stringify(proof));}catch{}
}
function forgetProof(code) {
 verification.delete(code);
 try{sessionStorage.removeItem('pvp-fight-proof:'+code);}catch{}
}
function getProof(code){
 if(verification.has(code))return verification.get(code);
 try{const value=JSON.parse(sessionStorage.getItem('pvp-fight-proof:'+code));if(value){verification.set(code,value);return value;}}catch{}
 return null;
}
const notes = byId('tastingNotes');
const radios = [...document.querySelectorAll('input[name="winner"]')];
const corners = [
  {select: byId('redFighter'), label: byId('redLabel'), value: 'red', x: .3, y: .35},
  {select: byId('whiteFighter'), label: byId('whiteLabel'), value: 'white', x: .7, y: .38}
];
const canvas = byId('arenaCanvas');
const context = canvas.getContext('2d');
const arena = new Image();
arena.onload = draw;
arena.src = '/images/other/original/Arena.png';

const isQualifying = location.pathname === '/qualifying/';
const isPlayground = !isQualifying && new URLSearchParams(location.search).get('playground') === '1';
if (isQualifying) {
  document.body.classList.add('qualifying');
  canvas.height = 620;
}
const isTrial = document.querySelector('meta[name=pvp-mode]')?.content === 'test';
const prefix = isQualifying ? 'pvp-qualifying-vote:' : isTrial ? 'pvp-trial-judge-event:' : 'pvp-judge-event:';
const endpoint = isQualifying ? '/api/qualifying' : isTrial ? '/api/trial-battle' : '/api/battle';
const nextPair = byId('nextPair');
let round = null;
let dock, dockConfirm, dockNext, dockHint, notesPanel;
let celebrationTimer;
let currentVoteId = null;
function celebrateVote(operation) {
  const overlay = byId('voteCelebration');
  byId('celebrationWinner').textContent = operation.label + ' gets your vote!';
  clearTimeout(celebrationTimer);
  overlay.hidden = true;
  void overlay.offsetWidth;
  overlay.hidden = false;
  celebrationTimer = setTimeout(() => { overlay.hidden = true; }, 1650);
}
let qualifyingArt = {};
let battle = null;
let editing = null;
let replacing = null;
let generation = 0;
let verifyingCode = null;
let flushing = false;
let retryTimer;
let delay = 1000;

const mobileArena = window.matchMedia('(max-width: 799px)');
function draw() {
  const mobile = mobileArena.matches;
  // Taller mobile composition keeps even the raised victory props inside the canvas.
  const targetHeight = mobile ? 740 : isQualifying ? 620 : 740;
  if (canvas.height !== targetHeight) canvas.height = targetHeight;
  context.clearRect(0, 0, canvas.width, canvas.height);
  const ringScale = mobile ? 1.15 : 1;
  const ringWidth = canvas.width * ringScale;
  const ringHeight = 542 * ringScale;
  const footY = mobile ? 535 : canvas.height - 542 + 235;
  const ringTop = mobile ? footY - 235 * ringScale : canvas.height - 542;
  if (arena.complete && arena.naturalWidth) context.drawImage(arena, (canvas.width - ringWidth) / 2, ringTop, ringWidth, ringHeight);
  for (const corner of corners) {
    if (!corner.image?.naturalWidth) continue;
    const bespoke = qualifyingArt[corner.value];
    const width = canvas.width * (bespoke && (mobile || !isQualifying) ? .55 : .4);
    const height = width * corner.image.naturalHeight / corner.image.naturalWidth;
    const top = bespoke ? footY - height * (900 / 1024) : canvas.height * corner.y - height / 2;
    const x = mobile ? (corner.value === 'red' ? .28 : .72) : corner.x;
    context.drawImage(corner.image, canvas.width * x - width / 2, top, width, height);
  }
}
mobileArena.addEventListener('change', draw);

// Retain decoded sprites for the current pairing so selecting a winner never
// needs to start a new network request for the victory or defeat pose.
const poseCache = new Map();
function spriteURL(corner, number) {
  const id = qualifyingArt[corner.value];
  const filename = encodeURIComponent(corner.select.value.replaceAll(' ', '-'));
  return id
    ? '/images/qualifying/' + id + '-' + corner.value + '-' + ['neutral', 'win', 'lose'][number - 1] + '.png'
    : '/images/fighters/800h/' + filename + '-' + number + '.png';
}
function getSprite(url, priority = 'auto') {
  if (poseCache.has(url)) return poseCache.get(url);
  const image = new Image();
  image.fetchPriority = priority;
  const entry = {image, ready: false, failed: false};
  poseCache.set(url, entry);
  image.onload = async () => {
    try { await image.decode(); } catch {}
    entry.ready = true;
    if (corners.some(corner => corner.requestedSprite === url)) setArtwork();
  };
  image.onerror = () => {
    entry.failed = true;
    if (corners.some(corner => corner.requestedSprite === url)) setArtwork();
  };
  image.src = url;
  return entry;
}
function setArtwork() {
  const selected = radios.find(radio => radio.checked)?.value;
  for (const corner of corners) {
    const name = corner.select.value;
    corner.label.textContent = name || (corner.value === 'red' ? 'Red corner' : 'White corner');
    if (!name || (!isQualifying && !battle)) {
      corner.image = null;
      corner.requestedSprite = null;
      continue;
    }
    const pose = selected ? (selected === corner.value ? 2 : 3) : 1;
    const url = spriteURL(corner, pose);
    corner.requestedSprite = url;
    const entry = getSprite(url, pose === 1 ? 'high' : 'auto');
    const neutral = getSprite(spriteURL(corner, 1), 'high');
    // Keep the neutral artwork visible until the selected pose is decoded.
    corner.image = entry.ready ? entry.image : neutral.ready ? neutral.image : null;
  }
  draw();
  if (isQualifying) updateVoteDock(); else updateChampionshipControls();
}
function preloadPair() {
  for (const corner of corners) {
    if (!corner.select.value) continue;
    for (const pose of [2, 3]) getSprite(spriteURL(corner, pose));
  }
}

// Fictional trading-card ratings; heights are studio design estimates, not measured human heights.
// Portrait framing uses the neutral sprite's calibrated head landmarks.
const fighterCardData = new Map([[1,173,557,417,238,465,412,238,88,62,81,95,68,"Star Baker"],[2,165,531,449,257,493,443,243,91,66,77,65,79,"Extermibake"],[3,152,496,464,257,508,455,257,94,68,82,88,93,"Quite Intoxicating"],[4,177,526,367,173,510,370,180,95,91,72,63,85,"Protocol Pastry"],[5,173,549,388,187,499,387,187,93,79,70,82,86,"Royal Whisk"],[6,165,539,407,228,486,396,228,92,75,74,85,90,"The Strictly Crumble"],[7,167,525,395,167,476,392,159,85,76,84,55,82,"Rain of Raisins"],[8,160,513,427,175,454,444,175,91,62,76,80,85,"Son of a Baker Man"],[9,183,537,358,199,526,338,199,98,90,88,74,65,"Everlong Crust"],[10,191,550,261,185,505,332,202,94,85,91,79,92,"Choux Is Who"],[11,203,517,424,216,494,378,216,99,98,95,77,64,"The Taskmaster Bake"],[12,178,555,380,210,481,387,228,96,83,80,91,85,"Royal Icing"],[13,165,547,414,185,494,420,200,90,94,87,66,99,"The Ultra Bake"],[14,193,546,318,191,504,308,191,72,92,96,53,87,"The Mince Sweep"],[15,188,548,376,274,450,372,265,89,94,95,64,63,"The Lunchbox Dash"],[16,190,596,370,276,473,383,301,98,91,94,78,85,"Use the Fork"],[17,165,510,398,155,518,404,166,94,77,88,68,53,"Wrecking Bowl"],[18,178,533,401,247,508,392,233,96,99,98,45,62,"The Uppercrust"],[19,189,550,353,236,512,361,251,92,78,99,82,48,"100 Pies in 24 Hours"],[21,173,554,375,168,485,366,147,91,92,88,69,89,"The Marathon Mince"],[25,109,506,597,157,486,596,157,99,96,70,89,95,"Beep, Boop, Bake"],[26,173,542,396,209,514,403,209,98,97,93,71,99,"The Pain Crust"],[27,195,539,330,228,501,331,228,96,80,76,90,98,"Quite Incredible Filling"],[28,170,549,392,175,498,386,163,98,85,91,86,88,"The Golden Raisin"],[29,183,526,346,178,515,350,184,88,91,92,62,77,"The Walker Bake"],[30,182,551,373,231,521,384,231,98,78,75,47,94,"Raisin a Complaint"],[31,180,568,377,214,496,395,200,92,91,94,71,91,"The Fastest Flake"],[32,175,556,383,167,521,388,160,92,88,95,70,84,"Pole Patisserie"],[33,185,545,337,165,494,356,172,96,73,85,94,82,"Can't Get You Out of My Tin"],[34,173,520,365,144,526,347,144,96,79,89,87,82,"New Bakes"],[35,178,514,385,230,551,378,230,95,82,87,94,85,"The Naked Baker"],[36,165,565,409,176,495,404,170,98,78,92,82,90,"24 Carat Crust"],[37,183,548,388,258,500,393,275,98,84,83,65,99,"The Crumb Is Afoot"],[38,170,504,376,256,520,376,256,97,86,93,76,90,"Pie-anetics"],[39,175,527,405,238,477,408,238,96,77,95,89,77,"Rolling in the Dough"],[40,178,560,403,255,479,366,273,99,81,91,84,88,"Shake It Off the Sieve"],[41,155,577,379,176,480,379,182,93,74,85,96,78,"Spice Up Your Pie"],[42,170,534,389,168,490,384,159,96,76,88,76,84,"Am I Bovvered?"],[43,169,583,400,186,479,407,186,97,86,96,86,91,"Single Fillings"],[44,173,538,370,156,471,369,151,95,81,91,78,90,"Crumbrella"],[45,170,517,386,165,521,382,165,96,70,90,80,87,"Thank U, Next Pie"],[46,195,536,319,207,510,307,207,98,76,85,52,94,"Fleabake"],[47,180,526,355,173,504,366,173,98,78,84,74,88,"The Soup-er Sponge"],[49,180,556,352,166,499,341,148,99,80,90,98,81,"Nine to Pie"],[50,186,545,374,261,532,372,252,98,92,95,66,98,"Licence to Fill"]].map(row => [row[0],row]));
const statNames = ['Pun quality','Style','Humour','Detail','Finishing Moves'];
const ratingKeys = ["pun_quality","style","humour","detail","finishing_moves"];
function resetRatings() {
  for (const corner of corners) for (const slider of Object.values(corner.card?.ratings || {})) {
    slider.value = '50';
    slider.dataset.rated = '';
    slider.nextElementSibling.textContent = '—';
  }
}
function collectRatings() {
  return Object.fromEntries(corners.map(c => [c.value,Object.fromEntries(ratingKeys.map(k => {
    const slider = c.card.ratings[k];
    return [k,slider.dataset.rated ? Number(slider.value) : null];
  }))]));
}
function initialiseFighterCards() {
  for (const corner of corners) {
    const input = radios.find(radio => radio.value === corner.value);
    const oldCard = input.closest('label');
    const card = document.createElement('div');
    card.className = oldCard.className;
    oldCard.replaceWith(card);
    input.setAttribute('aria-labelledby', corner.label.id);
    // Native radio activation is never cancelled. Card taps use the same checked state.
    const kicker = document.createElement('span');
    kicker.className = 'corner-kicker';
    kicker.textContent = corner.value + ' corner';
    const portrait = document.createElement('span');
    portrait.className = 'fighter-portrait';
    const img = document.createElement('img');
    img.alt = '';
    portrait.append(img);
    const stats = document.createElement('span');
    stats.className = 'fighter-stats';
    const move = document.createElement('span');
    move.className = 'special-move';
    const choose = document.createElement('span');
    choose.className = 'choose-corner';
    choose.append(input, document.createTextNode(' CHOOSE WINNER'));
    // Range inputs must not be inside the winner label (which would hijack taps).
    const panel = document.createElement('div');
    panel.className = 'rating-panel';
    card.replaceChildren(kicker,corner.label,portrait,move,choose);
    const wrapper = document.createElement('div');
    wrapper.className = 'fighter-rating-card';
    wrapper.dataset.corner = corner.value;
    card.before(wrapper);
    wrapper.append(card);
    if (isQualifying) wrapper.append(panel);
    if (isQualifying) panel.append(stats);
    const ratings = {};
    for (const [i,key] of (isQualifying ? ratingKeys.entries() : [])) {
      const line = document.createElement('div');
      line.className = 'rating-line';
      const label = document.createElement('label');
      label.textContent = statNames[i];
      const slider = document.createElement('input');
      slider.type = 'range'; slider.min = '0'; slider.max = '100'; slider.step = '1'; slider.value = '50';
      slider.id = 'rating-'+corner.value+'-'+key;
      label.htmlFor = slider.id;
      slider.setAttribute('aria-label',corner.value+' corner '+statNames[i]);
      const value = document.createElement('output');
      value.textContent = '—';
      const mark = () => { slider.dataset.rated = 'yes'; value.textContent = slider.value; };
      slider.addEventListener('input',mark);
      slider.addEventListener('change',mark);
      slider.addEventListener('click',mark);
      line.append(label,slider,value);
      panel.append(line);
      ratings[key] = slider;
    }
    corner.card = {img,stats,move,kicker,ratings,element:card};
  }
}
function updateFighterCards() {
  for (const corner of corners) {
    if (!corner.card) continue;
    const {img,stats,move,kicker} = corner.card;
    const id = qualifyingArt[corner.value];
    const row = fighterCardData.get(id);
    if (corner.card.id === id) continue;
    corner.card.id = id;
    kicker.textContent = corner.value + ' corner' + (id ? ' · #' + id : '');
    stats.replaceChildren();
    move.replaceChildren();
    if (!row) { img.removeAttribute('src'); continue; }
    const offset = corner.value === 'red' ? 2 : 5;
    const [x,y,h] = row.slice(offset,offset+3);
    img.style.width = (1024 / (h*1.8)*100) + '%';
    img.style.transform = 'translate(' + (-x/1024*100) + '%, ' + (-y/1024*100) + '%)';
    img.src = spriteURL(corner,1);
    function line(label,value) {
      const span = document.createElement('span');
      span.className = 'stat-line';
      const name = document.createElement('span');
      name.textContent = label;
      const score = document.createElement('b');
      score.textContent = value;
      span.append(name,score);
      stats.append(span);
    }
    line('Height',row[1]+' cm');
    const heading = document.createElement('small');
    heading.textContent = 'SPECIAL MOVE';
    const title = document.createElement('b');
    title.textContent = row[13];
    move.append(heading,title);
  }
}

function setPair(pair, practiceSetup) {
  poseCache.clear();
  corners.forEach((corner, index) => {
    const names = practiceSetup ? fighters.map(fighter => fighter.name) : pair ? [pair[corner.value]] : [''];
    corner.select.replaceChildren(...names.map(name => new Option(name || '—', name)));
    corner.select.selectedIndex = practiceSetup ? index : 0;
    corner.select.disabled = !practiceSetup;
  });
  setArtwork();
  preloadPair();
  updateFighterCards();
}

function currentManualProof() {
  return manualProof(corners[0].select.value, corners[1].select.value, verifiedCandidates);
}

function setVerificationChoices(proof = null) {
  const ids = [proof?.redId, proof?.whiteId];
  corners.forEach((corner,index) => {
    const select = corner.select;
    select.replaceChildren(new Option('Choose a fighter',''),...verifiedCandidates.map(f=>new Option(f.name,f.name)));
    select.value = verifiedCandidates.find(f=>f.id===ids[index])?.name ?? '';
    select.disabled = false;
  });
  syncDistinctChoices(...corners.map(c=>c.select));
}

function updateVerifyButton() {
  if (isQualifying) return;
  const code = codeInput.value.trim();
  const verified = !!battle?.pair && battle.code === code;
  const busy = !!verifyingCode && verifyingCode === code;
  const ready = isSecureCode(code) ? !!currentManualProof() : !isTrial && !!code && !/^\d{1,3}$/.test(code);
  verifyButton.disabled = busy || verified || !ready;
  verifyButton.dataset.verified = String(verified);
  verifyButton.textContent = verified ? '✓ Fight verified' : busy ? 'Verifying…' : 'Verify fight';
}

function invalidateVerification(message = 'Choose the two fighters shown on your card, then verify.') {
  ++generation;
  verifyingCode = null;
  battle = null;
  qualifyingArt = {};
  poseCache.clear();
  document.body.classList.add('awaiting-verification');
  byId('judgeControls').disabled = true;
  clearForm();
  renderVotes();
  byId('battleStatus').textContent = message;
  updateVerifyButton();
}

function clearForm() {
  editing = null;
  replacing = null;
  notes.value = '';
  radios.forEach(radio => {radio.checked = false;});
  byId('submitBtn').textContent = 'ADD JUDGE VOTE 🥊';
  byId('cancelEdit').hidden = true;
  setArtwork();
}

function button(label, action) {
  const control = document.createElement('button');
  control.type = 'button';
  control.className = 'battle-action';
  control.textContent = label;
  control.onclick = action;
  return control;
}

function renderVotes() {
  const votes = battle?.votes ?? [];
  byId('score').textContent = battle?.pair
    ? votes.length
      ? battle.pair.red + ' ' + battle.redScore.toFixed(2) + ' — ' + battle.whiteScore.toFixed(2) + ' ' + battle.pair.white +
        ' (' + votes.length + (votes.length === 1 ? ' judge)' : ' judges)')
      : 'No judge votes yet.'
    : '';
  byId('voteHistory').hidden = !votes.length && !entries().length;
  byId('nextSteps').hidden = !votes.length;
  byId('votes').replaceChildren(...votes.map(vote => {
    const row = document.createElement('li');
    const text = document.createElement('p');
    text.textContent = vote.winner + (vote.notes ? ' — ' + vote.notes : '');
    row.append(text, button('Edit vote', () => editVote(vote)), button('Remove vote', () => {
      if (confirm('Remove this vote from the score? The audit history will retain it.')) {
        enqueue('remove', vote, vote.winner, vote.notes);
        if (editing?.judge_id === vote.judge_id) clearForm();
      }
    }));
    return row;
  }));
}

function editVote(vote, draft = vote, rejectedKey = null) {
  editing = vote;
  replacing = rejectedKey;
  for (const radio of radios) radio.checked = draft.winner === battle.pair[radio.value];
  notes.value = draft.notes;
  byId('submitBtn').textContent = 'SAVE CORRECTION';
  byId('cancelEdit').hidden = false;
  setArtwork();
  radios.find(r=>r.checked)?.focus({preventScroll:true});
}

async function load(code, fresh = true) {
  const request = ++generation;
  const proof = getProof(code);
  if (fresh) {
    battle = null;
    qualifyingArt = {};
    poseCache.clear();
    verifyingCode = code || null;
    document.body.classList.add('awaiting-verification');
    setVerificationChoices(proof);
    clearForm();
    renderVotes();
    byId('judgeControls').disabled = true;
    byId('battleStatus').textContent = code ? 'Loading fight…' : 'Scan your card, or enter its number and select both fighters.';
    updateVerifyButton();
  }
  try {
    if (!code) return false;
    if (isSecureCode(code) && !proof) {
      byId('battleStatus').textContent = 'Choose the two fighters shown on your card, then verify.';
      return false;
    }
    const response = isSecureCode(code)
      ? await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'verify',code,verification:proof}),signal:AbortSignal.timeout(10000)})
      : await fetch(endpoint+'?code=' + encodeURIComponent(code), {signal: AbortSignal.timeout(10000)});
    const data = await response.json();
    if (request !== generation) return false;
    if (response.status === 404 && /^DEMO-/.test(code) && !isTrial) {
      battle = {code, votes: []};
      setPair(null, true);
      syncDistinctChoices(...corners.map(c=>c.select));
      byId('battleStatus').textContent = 'Practice fight. Choose the pairing before casting the first vote.';
    } else {
      if (!response.ok) throw new Error(data.error);
      const changePair = !battle?.pair || battle.pair.code !== data.pair.code;
      battle = {...data, code};
      qualifyingArt = data.art || {};
      if (changePair) {
        if (isSecureCode(code)) {
          setVerificationChoices({redId: data.art.red, whiteId: data.art.white});
          setArtwork();
          preloadPair();
        } else setPair(battle.pair, false);
      }
      byId('battleStatus').textContent = /^DEMO-/.test(code) ? 'Practice fight ' + code : 'Ready to declare your verdict.';
    }
    document.body.classList.remove('awaiting-verification');
    byId('judgeControls').disabled = false;
    updateFighterCards();
    updateChampionshipControls();
    renderVotes();
    return true;
  } catch (error) {
    if (request === generation) byId('battleStatus').textContent = error.message || 'Could not load fight.';
    return false;
  } finally {
    if (request === generation && fresh) {
      verifyingCode = null;
      updateVerifyButton();
    }
  }
}

function entries() {
  const pending = [];
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix)) continue;
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    try {
      const stored = JSON.parse(raw);
      // The previous practice UI saved the operation directly.
      const item = stored.operation ?? stored;
      if (item.operationId && prefix + item.operationId === key) pending.push({key, operation: item, rejected: stored.rejected});
    } catch {
      // Keep unreadable records in local storage for manual recovery.
      byId('voteStatus').textContent = 'A saved vote could not be read. Its local record has been retained.';
    }
  }
  return pending;
}

function renderQueue(pending = entries()) {
  if (!isQualifying && !isPlayground) byId('voteHistory').hidden = !pending.length && !battle?.votes?.length;
  if (isQualifying) byId('voteHistory').hidden = !pending.some(entry => entry.rejected) && !byId('voteStatus').textContent.startsWith('Pending votes');
  byId('outbox').replaceChildren(...pending.map(({key, operation, rejected}) => {
    const row = document.createElement('li');
    const text = document.createElement('p');
    text.textContent = (isQualifying ? operation.label : operation.code + ' · ' + operation.action + ' · ' + operation.winner) +
      (rejected ? ' · Needs review: ' + rejected : ' · Pending confirmation') +
      (operation.notes ? '\n' + operation.notes : '');
    row.append(text);
    if (rejected) {
      if (!isQualifying) row.append(button('Review current votes', async () => {
        if (operation.verification) saveProof(operation.code, operation.verification);
        openCode(operation.code);
        if (!await load(operation.code)) return;
        const vote = battle.votes.find(item => item.judge_id === operation.judgeId);
        if (vote && operation.action === 'edit') editVote(vote, operation, key);
      }));
      row.append(button('Discard local operation', () => {
        if (!confirm('Discard this rejected local operation?')) return;
        try {
          localStorage.removeItem(key);
          renderQueue();
        } catch {
          byId('voteStatus').textContent = 'Could not remove the rejected record from browser storage.';
        }
      }));
    } else {
      row.append(button('Retry pending vote', flush));
    }
    return row;
  }));
}

function enqueue(action, vote, winner, tastingNotes, rejectedKey = null) {
  if (!battle || isPlayground) return false;
  try {
    if (vote && entries().some(entry => !entry.rejected && entry.operation.code === battle.code &&
        entry.operation.judgeId === vote.judge_id)) {
      byId('voteStatus').textContent = 'There is already a pending correction for this judge.';
      return false;
    }
    const [red, white] = corners.map(corner => corner.select.value);
    if (red === white) {
      byId('voteStatus').textContent = 'Choose two different fighters.';
      return false;
    }
    const operation = {operationId: crypto.randomUUID(), judgeId: vote?.judge_id ?? crypto.randomUUID(),
      code: battle.code, ...(isSecureCode(battle.code)?{verification:getProof(battle.code)}:{}), red, white, action, revision: vote ? vote.revision + 1 : 1, winner, notes: tastingNotes};
    localStorage.setItem(prefix + operation.operationId, JSON.stringify({operation}));
    if (action !== 'remove') currentVoteId = operation.operationId;
    if (rejectedKey) localStorage.removeItem(rejectedKey);
    byId('voteStatus').textContent = 'Saved on this device. Awaiting confirmation.';
    renderQueue();
    void flush();
    return true;
  } catch {
    byId('voteStatus').textContent = 'Browser storage is unavailable. The vote could not be queued.';
    return false;
  }
}

async function flush() {
  if (flushing || isPlayground) return;
  flushing = true;
  clearTimeout(retryTimer);
  let retry = false;
  try {
    const refreshed = new Set();
    for (const {key, operation, rejected} of entries()) {
      if (rejected) continue;
      try {
        const body = isQualifying ? {token: operation.token, winner: operation.winner, notes: operation.notes, ratings: operation.ratings} : operation;
        const response = await fetch(endpoint, {
          method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body),
          signal: AbortSignal.timeout(10000)
        });
        const data = await response.json();
        if (response.ok && data.success === true && data.operationId === operation.operationId) {
          localStorage.removeItem(key);
          refreshed.add(operation.code);
          if (isQualifying) {
            if (operation.operationId === currentVoteId) celebrateVote(operation);
          } else {
            byId('voteStatus').textContent = 'Vote confirmed. Receipt: ' + operation.operationId;
            if (operation.operationId === currentVoteId && operation.action !== 'remove') celebrateVote({...operation,label:operation.winner});
          }
        } else if ([400, 403, 404, 409, 413, 415].includes(response.status)) {
          if (localStorage.getItem(key)) {
            localStorage.setItem(key, JSON.stringify({operation, rejected: data.error || 'Request rejected'}));
          }
          refreshed.add(operation.code);
          byId('voteStatus').textContent = 'A local vote needs review.';
        } else {
          retry = true;
        }
      } catch {
        retry = true;
      }
    }
    const visibleCode = new URLSearchParams(location.search).get('code');
    if (!isQualifying && battle?.code === visibleCode && refreshed.has(visibleCode)) await load(visibleCode, false);
    const remaining = entries();
    renderQueue(remaining);
    if (remaining.some(entry => !entry.rejected)) {
      if (retry) {
        byId('voteStatus').textContent = 'Pending votes are saved on this device. Retrying automatically.';
        if (isQualifying) byId('voteHistory').hidden = false;
      }
      retryTimer = setTimeout(flush, retry ? delay : 0);
      delay = retry ? Math.min(delay * 2, 30000) : 1000;
    } else {
      delay = 1000;
      if (isQualifying && !remaining.length && byId('voteStatus').textContent.startsWith('Pending votes')) {
        byId('voteStatus').textContent = '';
        byId('voteHistory').hidden = true;
      }
    }
  } catch {
    byId('voteStatus').textContent = 'Unable to read browser storage.';
  } finally {
    flushing = false;
  }
}

function openCode(code) {
  codeInput.value = code;
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  if (code) url.searchParams.set('code', code);
  history.replaceState(null, '', url);
}

byId('loadBattle').onsubmit = event => {
  event.preventDefault();
  const code = codeInput.value.trim();
  if (isSecureCode(code)) {
    const proof = currentManualProof();
    if (!proof) {
      byId('battleStatus').textContent = 'Choose two different fighters in the correct corners.';
      return;
    }
    const previous = getProof(code);
    // Preserve a scanned credential when rechecking the very same pair.
    saveProof(code, previous?.redId === proof.redId && previous?.whiteId === proof.whiteId ? previous : proof);
  } else if (isTrial || !code || /^\d{1,3}$/.test(code)) {
    byId('battleStatus').textContent = 'Enter the four-digit Mince Meet number.';
    return;
  }
  openCode(code);
  void load(code);
};
if (!isQualifying) codeInput.addEventListener('input', () => {
  const previousCode = new URLSearchParams(location.search).get('code') || '';
  const code = codeInput.value.trim();
  if (code === previousCode) return;
  if (battle || verifyingCode) setVerificationChoices();
  // Editing a code is a new manual attempt, never a reuse of a previous QR proof.
  forgetProof(code);
  openCode(code);
  invalidateVerification('Enter the four-digit number and choose both fighters.');
});
byId('judgeForm').onsubmit = event => {
  event.preventDefault();
  const selected = radios.find(radio => radio.checked);
  if (!selected) return;
  if (isPlayground) { celebrateVote({label:corners.find(c=>c.value===selected.value).select.value}); byId('nextPair').hidden=false; return; }
  if (isQualifying) {
    confirmQualifyingWinner();
    return;
  }
  const winner = corners.find(corner => corner.value === selected.value).select.value;
  if (byId('judgeControls').disabled || byId('submitBtn').dataset.corner !== selected.value || byId('submitBtn').textContent !== championshipConfirmText(winner)) { setArtwork(); return; }
  if (enqueue(editing ? 'edit' : 'add', editing, winner, notes.value.trim(), replacing)) clearForm();
};
byId('cancelEdit').onclick = clearForm;
for (const radio of radios) radio.onchange = setArtwork;
for (const corner of corners) corner.select.onchange = () => {
  if (isQualifying) return setArtwork();
  syncDistinctChoices(corners[0].select,corners[1].select,corner.select);
  if (battle && /^DEMO-/.test(battle.code) && !battle.pair) return setArtwork();
  forgetProof(codeInput.value.trim());
  invalidateVerification();
};
for (const event of ['online', 'pageshow']) window.addEventListener(event, flush);
window.addEventListener('storage', event => {
  if (event.key?.startsWith(prefix)) {
    void flush();
    if (event.oldValue && !event.newValue && battle?.code) void load(battle.code, false);
  }
});
document.addEventListener('visibilitychange', () => {if (!document.hidden) void flush();});

function championshipConfirmText(winner) { return (editing ? 'Confirm correction: ' : 'Confirm victory: ') + winner; }
function updateChampionshipControls() {
  if (isQualifying) return;
  const selected = radios.find(r => r.checked);
  const ready = !!battle && !byId('judgeControls').disabled;
  const submit = byId('submitBtn');
  submit.hidden = !ready || !selected;
  submit.dataset.corner = selected?.value || '';
  submit.textContent = selected ? championshipConfirmText(corners.find(c=>c.value===selected.value).select.value) : 'Confirm vote';
  notes.closest('.tasting-notes').hidden = isPlayground || !ready || !selected;
  for (const corner of corners) if (corner.card) corner.card.element.classList.toggle('selected', selected?.value === corner.value);
}
function initialiseChampionship() {
  document.body.classList.add('championship');
  initialiseFighterCards();
  const stage = document.createElement('div'); stage.className='championship-stage';
  const ring = canvas.closest('.ring'); ring.before(stage); stage.append(ring,byId('judgeForm'));
  byId('anotherTaster').onclick=()=>{clearForm(); stage.scrollIntoView({block:'start',behavior:'smooth'});};
  for (const corner of corners) corner.card.element.addEventListener('click', event => {
    if (!event.target.closest('input')) selectQualifyingWinner(corner.value);
  });
  canvas.addEventListener('click', event => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX-rect.left)/rect.width;
    if (x > .08 && x < .92) selectQualifyingWinner(x < .5 ? 'red' : 'white');
  });
  updateChampionshipControls();
}
function selectQualifyingWinner(value) {
  if (!(isQualifying ? round : battle) || byId('judgeControls').disabled) return;
  const radio = radios.find(r => r.value === value);
  if (!radio) return;
  radio.checked = true;
  setArtwork();
}

function confirmQualifyingWinner() {
  if (!round || byId('judgeControls').disabled) return;
  const selected = radios.find(r => r.checked);
  // Refuse to submit if the visible confirmation and checked state ever diverge.
  // Refresh the preview instead, requiring a fresh explicit confirmation.
  if (!selected || dock.dataset.corner !== selected.value ||
      dockConfirm.textContent !== 'Confirm ' + round[selected.value] + ' victory') {
    setArtwork();
    return;
  }
  submitQualifying(selected.value);
}

function updateVoteDock() {
  if (!dock) return;
  const selected = radios.find(radio => radio.checked);
  const ready = !!round && !byId('judgeControls').disabled;
  dock.dataset.corner = selected?.value || '';
  dockConfirm.hidden = !ready || !selected;
  dockConfirm.textContent = selected ? 'Confirm ' + corners.find(c => c.value === selected.value).select.value + ' victory' : 'Confirm vote';
  dockNext.hidden = nextPair.hidden;
  dockNext.textContent = nextPair.textContent;
  notesPanel.hidden = !ready || !selected;
  dockHint.hidden = ready ? !!selected : !nextPair.hidden;
  dockHint.textContent = ready ? 'Tap either fighter to preview the result' : 'Drawing a pair…';
}
function initialiseVoteDock() {
  dock = document.createElement('div');
  dock.className = 'vote-dock';
  dockHint = document.createElement('span');
  dockHint.className = 'dock-hint';
  dockConfirm = button('Confirm vote', confirmQualifyingWinner);
  dockConfirm.className = 'dock-confirm';
  dockNext = button('Next battle', () => nextPair.click());
  dockNext.className = 'dock-next';
  notesPanel = document.createElement('div');
  notesPanel.className = 'dock-notes';
  notesPanel.hidden = true;
  notesPanel.append(notes.closest('.tasting-notes'));
  dock.append(notesPanel,dockHint,dockConfirm,dockNext);
  document.body.append(dock);
  // Keep the textarea associated with the original form after relocating it.
  notes.setAttribute('form','judgeForm');
  // A native radio click changes checked before click dispatch and can roll it
  // back if cancelled. Never cancel it; its change event updates the preview.
  // Non-radio card clicks and canvas taps select explicitly, without scrolling.
  for (const corner of corners) {
    corner.card.element.addEventListener('click', event => {
      if (event.target.closest('input')) return;
      selectQualifyingWinner(corner.value);
    });
  }
  canvas.addEventListener('click', event => {
    if (!round || byId('judgeControls').disabled) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    if (y < .02 || y > .88 || x < .1 || x > .9) return;
    selectQualifyingWinner(x < .5 ? 'red' : 'white');
  });
  updateVoteDock();
}

async function loadQualifyingPair() {
  round = null;
  currentVoteId = null;
  byId('voteCelebration').hidden = true;
  nextPair.hidden = true;
  byId('judgeControls').disabled = true;
  byId('battleStatus').textContent = 'Drawing a pair…';
  if (notesPanel) notesPanel.hidden = true;
  updateVoteDock();
  try {
    const response = await fetch(endpoint, {signal: AbortSignal.timeout(10000)});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    round = data;
    qualifyingArt = data.art;
    radios.forEach(radio => {radio.checked = false;});
    notes.value = '';
    resetRatings();
    setPair(round, false);
    byId('battleStatus').textContent = 'Rate either character using the sliders, then choose your winner.';
    byId('judgeControls').disabled = false;
    updateVoteDock();
  } catch (error) {
    byId('battleStatus').textContent = error.message || 'Could not draw a pair.';
    nextPair.textContent = 'Try again';
    nextPair.hidden = false;
    updateVoteDock();
  }
}

function submitQualifying(winner) {
  if (!round || byId('judgeControls').disabled || radios.find(r => r.checked)?.value !== winner) return;
  const operation = {operationId: round.id, token: round.token, winner, label: round[winner], notes: notes.value.trim(), ratings: collectRatings()};
  try {
    localStorage.setItem(prefix + round.id, JSON.stringify({operation}));
  } catch {
    byId('voteStatus').textContent = 'Browser storage is unavailable. The vote could not be queued.';
    return;
  }
  currentVoteId = operation.operationId;
  round = null;
  byId('judgeControls').disabled = true;
  if (!byId('voteStatus').textContent.startsWith('Pending votes') && !byId('voteStatus').textContent.includes('review')) byId('voteStatus').textContent = '';
  nextPair.textContent = 'Next battle';
  nextPair.hidden = false;
  if (notesPanel) notesPanel.hidden = true;
  updateVoteDock();
  renderQueue();
  void flush();
}

if (isQualifying) {
  initialiseFighterCards();
  byId('qualifyingHeading').hidden = false;
  byId('votesHeading').textContent = 'Votes awaiting confirmation';
  byId('submitBtn').textContent = 'CAST VOTE 🥊';
  notes.placeholder = 'What made you choose this character? (optional)';
  notes.previousElementSibling.querySelector('label').textContent = 'NOTES (OPTIONAL)';
  nextPair.onclick = loadQualifyingPair;
  initialiseVoteDock();
  void loadQualifyingPair();
} else if (isPlayground) {
  initialiseChampionship();
  document.body.classList.add('playground');
  byId('qualifyingHeading').hidden=false; byId('qualifyingHeading').textContent='Playground — just for fun';
  byId('voteCelebration').querySelector('strong').textContent='Victory!';
  const drawPair=()=>{ const pool=[...verifiedCandidates]; const red=pool.splice(Math.floor(Math.random()*pool.length),1)[0]; const white=pool[Math.floor(Math.random()*pool.length)]; battle={pair:{red:red.name,white:white.name},votes:[]}; qualifyingArt={red:red.id,white:white.id}; byId('judgeControls').disabled=false; clearForm(); setPair(battle.pair,false); nextPair.hidden=true; byId('battleStatus').textContent='Choose your winner. Nothing is recorded.'; };
  nextPair.textContent='Next battle'; nextPair.onclick=drawPair; drawPair();
} else {
  initialiseChampionship();
  byId('loadBattle').hidden = false;
  byId('verifyControls').hidden = false;
  byId('voteHistory').hidden = true;
  document.body.classList.add('awaiting-verification');
  const link=parseFightLink(location.search,location.hash);
  const initialCode=link.code;
  if(link.proof){
    saveProof(initialCode,link.proof);
  } else if(link.qrLink) {
    // Malformed/ambiguous QR data must not silently reuse a previous verification.
    forgetProof(initialCode);
  }
  openCode(initialCode);
  void load(initialCode);
}
void flush();
