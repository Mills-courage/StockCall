// ---------- Firebase (lazy-loaded once user supplies config) ----------
let fbApp = null, db = null, auth = null, unsub = null, currentUser = null;
let items = []; // local cache: {id, name, category, qty, price, reorder}
let usingCloud = false;
let authMode = 'signin'; // or 'signup'

const LS_CONFIG_KEY = 'stockcall_fb_config';

// Accepts either strict JSON or the raw snippet Firebase's console gives you
// (unquoted keys, a `const firebaseConfig = ` prefix, trailing semicolon).
function parseFirebaseConfig(raw){
  let text = raw.trim();
  text = text.replace(/^\s*(?:export\s+)?(?:const|let|var)\s+\w+\s*=\s*/, '');
  text = text.replace(/;\s*$/, '');
  try {
    return JSON.parse(text);
  } catch (e) {
    // fall back to evaluating as a JS object literal (handles unquoted keys)
    // safe here: this only ever runs on text the user themselves pasted in.
    return new Function('return (' + text + ')')();
  }
}

async function initFirebase(config){
  fbApp = firebase.initializeApp(config);
  db = firebase.firestore();
  auth = firebase.auth();
  usingCloud = true;

  auth.onAuthStateChanged((user) => {
    currentUser = user;
    if (user) {
      showScreen('main');
      document.getElementById('userEmail').textContent = user.email;
      document.getElementById('settingsEmail').textContent = user.email;
      startInventorySync();
    } else {
      if (unsub) { unsub(); unsub = null; }
      showScreen('login');
    }
  });
}

function startInventorySync(){
  if (unsub) unsub();
  unsub = db.collection('inventory').onSnapshot((snap) => {
    items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    setSyncStatus('online');
    render();
  }, (err) => {
    console.error(err);
    setSyncStatus('offline');
    toast('Sync error — check your Firestore rules');
  });
}

function setSyncStatus(state){
  const dot = document.getElementById('syncDot');
  dot.classList.remove('online','offline');
  dot.classList.add(state);
  dot.title = state === 'online' ? 'Synced with cloud' : 'Reconnecting…';
}

function showScreen(name){
  document.getElementById('connectScreen').hidden = name !== 'connect';
  document.getElementById('loginScreen').hidden = name !== 'login';
  document.getElementById('mainApp').hidden = name !== 'main';
}

// ---------- Item CRUD ----------
async function upsertItem(item){
  const id = item.id || crypto.randomUUID();
  await db.collection('inventory').doc(id).set({
    name: item.name, category: item.category || '', qty: item.qty,
    price: item.price, reorder: item.reorder || 0,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    updatedBy: currentUser ? currentUser.email : null
  });
}

async function removeItem(id){
  await db.collection('inventory').doc(id).delete();
}

function findItemByName(name){
  const n = name.trim().toLowerCase();
  // exact match first, then "contains"
  return items.find(i => i.name.toLowerCase() === n) ||
         items.find(i => i.name.toLowerCase().includes(n) || n.includes(i.name.toLowerCase()));
}

// ---------- Rendering ----------
function render(){
  const search = document.getElementById('searchBox').value.trim().toLowerCase();
  const cat = document.getElementById('categoryFilter').value;

  // rebuild category filter options
  const catSel = document.getElementById('categoryFilter');
  const cats = [...new Set(items.map(i => i.category).filter(Boolean))].sort();
  const prevVal = catSel.value;
  catSel.innerHTML = '<option value="">All categories</option>' +
    cats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  catSel.value = cats.includes(prevVal) ? prevVal : '';

  const catList = document.getElementById('catList');
  catList.innerHTML = cats.map(c => `<option value="${escapeHtml(c)}">`).join('');

  let filtered = items.filter(i =>
    (!search || i.name.toLowerCase().includes(search)) &&
    (!cat || i.category === cat)
  );
  filtered.sort((a,b) => a.name.localeCompare(b.name));

  const ledger = document.getElementById('ledger');
  const empty = document.getElementById('emptyState');
  ledger.innerHTML = '';

  if (items.length === 0){
    empty.hidden = false;
  } else {
    empty.hidden = true;
    filtered.forEach(i => {
      const isLow = i.reorder && i.qty <= i.reorder;
      const row = document.createElement('div');
      row.className = 'ledger-row' + (isLow ? ' low' : '');
      row.innerHTML = `
        <span class="row-name">${escapeHtml(i.name)}</span>
        <span class="row-cat">${escapeHtml(i.category || '—')}</span>
        <span class="row-price">$${Number(i.price || 0).toFixed(2)}</span>
        <span class="row-qty ${isLow ? 'low' : ''}">${i.qty}</span>
        <span class="row-caret">›</span>
      `;
      row.addEventListener('click', () => openEditModal(i));
      ledger.appendChild(row);
    });
  }

  // summary stats
  document.getElementById('statTotal').textContent = items.length;
  document.getElementById('statLow').textContent = items.filter(i => i.reorder && i.qty <= i.reorder).length;
  const totalValue = items.reduce((s,i) => s + (Number(i.qty)||0) * (Number(i.price)||0), 0);
  document.getElementById('statValue').textContent = '$' + totalValue.toLocaleString(undefined, {maximumFractionDigits:0});
}

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

// ---------- Item modal ----------
function openAddModal(){
  document.getElementById('modalTitle').textContent = 'Add item';
  document.getElementById('itemId').value = '';
  document.getElementById('fName').value = '';
  document.getElementById('fCategory').value = '';
  document.getElementById('fQty').value = '';
  document.getElementById('fPrice').value = '';
  document.getElementById('fReorder').value = '';
  document.getElementById('deleteItemBtn').hidden = true;
  document.getElementById('itemModal').hidden = false;
}
function openEditModal(item){
  document.getElementById('modalTitle').textContent = 'Edit item';
  document.getElementById('itemId').value = item.id;
  document.getElementById('fName').value = item.name;
  document.getElementById('fCategory').value = item.category || '';
  document.getElementById('fQty').value = item.qty;
  document.getElementById('fPrice').value = item.price;
  document.getElementById('fReorder').value = item.reorder || '';
  document.getElementById('deleteItemBtn').hidden = false;
  document.getElementById('itemModal').hidden = false;
}
function closeItemModal(){ document.getElementById('itemModal').hidden = true; }

document.getElementById('addItemBtn').addEventListener('click', openAddModal);
document.getElementById('closeModalBtn').addEventListener('click', closeItemModal);
document.getElementById('itemModal').addEventListener('click', (e) => {
  if (e.target.id === 'itemModal') closeItemModal();
});

document.getElementById('itemForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('itemId').value || undefined;
  await upsertItem({
    id,
    name: document.getElementById('fName').value.trim(),
    category: document.getElementById('fCategory').value.trim(),
    qty: Number(document.getElementById('fQty').value),
    price: Number(document.getElementById('fPrice').value),
    reorder: Number(document.getElementById('fReorder').value) || 0
  });
  closeItemModal();
  toast('Saved');
});

document.getElementById('deleteItemBtn').addEventListener('click', async () => {
  const id = document.getElementById('itemId').value;
  if (id) await removeItem(id);
  closeItemModal();
  toast('Deleted');
});

document.getElementById('searchBox').addEventListener('input', render);
document.getElementById('categoryFilter').addEventListener('change', render);

// ---------- Account modal ----------
document.getElementById('settingsBtn').addEventListener('click', () => {
  document.getElementById('settingsModal').hidden = false;
});
document.getElementById('closeSettingsBtn').addEventListener('click', () => {
  document.getElementById('settingsModal').hidden = true;
});
document.getElementById('settingsModal').addEventListener('click', (e) => {
  if (e.target.id === 'settingsModal') document.getElementById('settingsModal').hidden = true;
});
document.getElementById('signOutBtn').addEventListener('click', async () => {
  await auth.signOut();
  document.getElementById('settingsModal').hidden = true;
});
document.getElementById('disconnectBtn').addEventListener('click', async () => {
  if (auth) { try { await auth.signOut(); } catch(e){} }
  localStorage.removeItem(LS_CONFIG_KEY);
  document.getElementById('settingsModal').hidden = true;
  location.reload();
});

// ---------- Connect screen (first-run Firebase config) ----------
document.getElementById('connectForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const raw = document.getElementById('fbConfigFirstRun').value.trim();
  const errEl = document.getElementById('connectError');
  errEl.hidden = true;
  try {
    const config = parseFirebaseConfig(raw);
    await initFirebase(config);
    localStorage.setItem(LS_CONFIG_KEY, raw);
    // initFirebase's onAuthStateChanged will route to login/main automatically
  } catch (err) {
    console.error(err);
    errEl.textContent = 'Could not connect — check the JSON matches your Firebase web app config.';
    errEl.hidden = false;
  }
});

// ---------- Login / signup screen ----------
document.getElementById('toggleAuthModeBtn').addEventListener('click', () => {
  authMode = authMode === 'signin' ? 'signup' : 'signin';
  document.getElementById('loginHint').textContent = authMode === 'signin'
    ? "Sign in to your shop's inventory."
    : "Create the account your team will use to sign in.";
  document.getElementById('loginSubmitBtn').textContent = authMode === 'signin' ? 'Sign in' : 'Create account';
  document.getElementById('toggleAuthModeBtn').textContent = authMode === 'signin'
    ? 'First time? Create an account'
    : 'Already have an account? Sign in';
  document.getElementById('loginError').hidden = true;
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const errEl = document.getElementById('loginError');
  errEl.hidden = true;
  try {
    if (authMode === 'signin') {
      await auth.signInWithEmailAndPassword(email, password);
    } else {
      await auth.createUserWithEmailAndPassword(email, password);
    }
    // onAuthStateChanged handles routing to main app
  } catch (err) {
    errEl.textContent = friendlyAuthError(err.code);
    errEl.hidden = false;
  }
});

function friendlyAuthError(code){
  const map = {
    'auth/invalid-email': 'That email address looks invalid.',
    'auth/user-not-found': 'No account with that email — try creating one.',
    'auth/wrong-password': 'Wrong password.',
    'auth/invalid-credential': 'Email or password is incorrect.',
    'auth/email-already-in-use': 'An account already exists with that email — sign in instead.',
    'auth/weak-password': 'Password should be at least 6 characters.',
  };
  return map[code] || 'Something went wrong — please try again.';
}

// ---------- Toast ----------
let toastTimer;
function toast(msg){
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

// ---------- Voice ----------
const NUM_WORDS = {
  zero:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10,
  eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15, sixteen:16, seventeen:17,
  eighteen:18, nineteen:19, twenty:20, thirty:30, forty:40, fifty:50, sixty:60,
  seventy:70, eighty:80, ninety:90, hundred:100, a:1, an:1, couple:2, few:3, dozen:12
};

function wordsToNumber(text){
  // try plain digits first e.g. "12"
  const digitMatch = text.match(/\d+(\.\d+)?/);
  if (digitMatch) return parseFloat(digitMatch[0]);

  const tokens = text.toLowerCase().split(/[\s-]+/);
  let total = 0, current = 0, found = false;
  for (const t of tokens){
    if (t in NUM_WORDS){
      found = true;
      const val = NUM_WORDS[t];
      if (val === 100) current = (current || 1) * val;
      else current += val;
    } else if (found) {
      break; // stop at first non-number word after we started collecting
    }
  }
  total = current;
  return found ? total : null;
}

function parseCommand(raw){
  const text = raw.trim().toLowerCase();

  // SEARCH / LOOKUP: "how many <item>", "how much <item>", "check <item>", "look up <item>"
  let m = text.match(/^(?:how many|how much)\s+(.+?)(?:\s+(?:do we have|are there|is there|left|in stock))?\??$/) ||
          text.match(/^(?:check|look up|find|search(?: for)?)\s+(.+)$/);
  if (m) return { action: 'lookup', item: m[1].trim() };

  // SET PRICE: "set price of <item> to <num>", "<item> price is <num>"
  m = text.match(/^set price of (.+?) to\s+(.+)$/) || text.match(/^(.+?) price is\s+(.+)$/);
  if (m) {
    const num = wordsToNumber(m[2]);
    if (num !== null) return { action:'setPrice', item: m[1].trim(), price: num };
  }

  // REMOVE / USE UP: "remove 5 gloves", "use 3 boxes of masks", "take out 2 mops"
  m = text.match(/^(?:remove|use|take out|used|subtract)\s+(.+)$/);
  if (m) {
    const rest = m[1];
    const qty = wordsToNumber(rest);
    const item = stripQtyWords(rest);
    if (qty !== null && item) return { action:'remove', item, qty };
  }

  // ADD: "add 12 boxes of gloves", "add gloves", "received 20 masks"
  m = text.match(/^(?:add|received|restock(?:ed)?)\s+(.+)$/);
  if (m) {
    const rest = m[1];
    const qty = wordsToNumber(rest);
    const item = stripQtyWords(rest);
    if (item) return { action:'add', item, qty: qty === null ? 1 : qty };
  }

  // DELETE: "delete <item>", "remove item <item>"
  m = text.match(/^delete\s+(.+)$/);
  if (m) return { action:'delete', item: m[1].trim() };

  return { action:'unknown', raw: text };
}

// strip leading quantity words/digits and filler ("boxes of", "units of", "of") to get item name
function stripQtyWords(text){
  let t = text;
  // remove leading number word sequence
  const tokens = t.split(/\s+/);
  let i = 0;
  while (i < tokens.length && (tokens[i] in NUM_WORDS || /^\d+$/.test(tokens[i]))) i++;
  t = tokens.slice(i).join(' ');
  // remove common unit/filler words
  t = t.replace(/^(boxes?|units?|packs?|bottles?|bags?|rolls?|pieces?|items?)\s+of\s+/i, '');
  t = t.replace(/^of\s+/i, '');
  return t.trim();
}

async function handleVoiceCommand(raw){
  const cmd = parseCommand(raw);
  const tickerText = document.getElementById('tickerText');

  switch (cmd.action) {
    case 'lookup': {
      const found = findItemByName(cmd.item);
      if (found) {
        tickerText.textContent = `${found.name}: ${found.qty} in stock, $${Number(found.price).toFixed(2)} each`;
        speak(`You have ${found.qty} ${found.name} in stock.`);
      } else {
        tickerText.textContent = `Couldn't find "${cmd.item}"`;
        speak(`I couldn't find ${cmd.item}.`);
      }
      break;
    }
    case 'add': {
      let found = findItemByName(cmd.item);
      if (found) {
        await upsertItem({ ...found, qty: (Number(found.qty)||0) + cmd.qty });
        tickerText.textContent = `Added ${cmd.qty} to ${found.name} — now ${(Number(found.qty)||0) + cmd.qty}`;
        speak(`Added ${cmd.qty} to ${found.name}.`);
      } else {
        await upsertItem({ name: titleCase(cmd.item), qty: cmd.qty, price: 0, category: '', reorder: 0 });
        tickerText.textContent = `Created new item "${titleCase(cmd.item)}" with quantity ${cmd.qty}`;
        speak(`Created a new item, ${cmd.item}, with quantity ${cmd.qty}.`);
      }
      break;
    }
    case 'remove': {
      const found = findItemByName(cmd.item);
      if (found) {
        const newQty = Math.max(0, (Number(found.qty)||0) - cmd.qty);
        await upsertItem({ ...found, qty: newQty });
        tickerText.textContent = `Removed ${cmd.qty} from ${found.name} — now ${newQty}`;
        speak(`Removed ${cmd.qty} from ${found.name}. ${newQty} left.`);
      } else {
        tickerText.textContent = `Couldn't find "${cmd.item}" to remove stock from`;
        speak(`I couldn't find ${cmd.item}.`);
      }
      break;
    }
    case 'setPrice': {
      const found = findItemByName(cmd.item);
      if (found) {
        await upsertItem({ ...found, price: cmd.price });
        tickerText.textContent = `${found.name} price set to $${cmd.price.toFixed(2)}`;
        speak(`${found.name} price set to ${cmd.price} dollars.`);
      } else {
        tickerText.textContent = `Couldn't find "${cmd.item}"`;
      }
      break;
    }
    case 'delete': {
      const found = findItemByName(cmd.item);
      if (found) {
        await removeItem(found.id);
        tickerText.textContent = `Deleted ${found.name}`;
        speak(`Deleted ${found.name}.`);
      } else {
        tickerText.textContent = `Couldn't find "${cmd.item}" to delete`;
      }
      break;
    }
    default:
      tickerText.textContent = `Didn't catch a command in "${raw}"`;
  }
}

function titleCase(s){
  return s.replace(/\w\S*/g, t => t[0].toUpperCase() + t.slice(1));
}

function speak(text){
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1.05;
  window.speechSynthesis.speak(u);
}

// ---------- Speech recognition ----------
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognizer = null;
let listening = false;

function initRecognizer(){
  if (!SpeechRecognition) return null;
  const r = new SpeechRecognition();
  r.lang = 'en-US';
  r.continuous = false;
  r.interimResults = true;

  r.onresult = (e) => {
    let text = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      text += e.results[i][0].transcript;
    }
    document.getElementById('tickerText').textContent = text;
    if (e.results[e.results.length-1].isFinal) {
      handleVoiceCommand(text);
    }
  };
  r.onerror = (e) => {
    document.getElementById('tickerText').textContent = 'Mic error: ' + e.error;
    stopListening();
  };
  r.onend = () => stopListening();
  return r;
}

function startListening(){
  if (!SpeechRecognition){
    toast('Voice recognition isn\'t supported in this browser — try Chrome');
    return;
  }
  if (!recognizer) recognizer = initRecognizer();
  listening = true;
  document.getElementById('micBtn').classList.add('listening');
  document.getElementById('orbLabel').textContent = 'LISTENING…';
  document.getElementById('tickerText').textContent = 'listening…';
  try { recognizer.start(); } catch(e) { /* already started */ }
}
function stopListening(){
  listening = false;
  document.getElementById('micBtn').classList.remove('listening');
  document.getElementById('orbLabel').textContent = 'TAP TO SPEAK';
  if (recognizer) { try { recognizer.stop(); } catch(e){} }
}

document.getElementById('micBtn').addEventListener('click', () => {
  if (listening) stopListening();
  else startListening();
});

// ---------- Init ----------
(function init(){
  const saved = localStorage.getItem(LS_CONFIG_KEY);
  if (saved) {
    try {
      initFirebase(parseFirebaseConfig(saved));
      // onAuthStateChanged (inside initFirebase) will show login or main
    } catch (e) {
      console.error(e);
      showScreen('connect');
    }
  } else {
    showScreen('connect');
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  }
})();
