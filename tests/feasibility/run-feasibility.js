// מריץ את בדיקות ההיתכנות F1–F4, F6, F7 ב-Chrome וב-Edge מ-file://.
// הרצה מתיקיית הפרויקט: node tests/feasibility/run-feasibility.js [chrome|edge]
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, fileUrl, sleep, waitFor } = require('../tools/cdp');

const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

const EMOJI = ['🦉','🐕','🍌','🦇','🐟','🐊','🦁','🌙','☀️','🐈','🍎','🚗','🏠','⚽','🔴','🔵','🐻','🦊','🐸','🐢',
  '🦀','🐙','🦋','🐝','🌵','🌻','🍄','🧀','🥕','🍇','🎈','🎁','🔑','✂️','🧦','👑','🪁','🦒','🦓','🦔','🛶','🧸','🪑',
  '💤','🍽️','🐿️','🦢','🦩','🦥','🧅','🫐','🫖','🪴',''];

async function runBrowser(name) {
  const res = { browser: name, variants: {} };
  const profile = path.join(OUT, name + '-profile');
  fs.rmSync(profile, { recursive: true, force: true });
  let b = await launch(name, profile);
  res.version = await b.evaluate('navigator.userAgent');

  // F2 + F3: שלוש גרסאות CSP
  for (const v of ['none', 'self', 'file']) {
    b.consoleMsgs.length = 0;
    await b.navigate(fileUrl(path.join(__dirname, `feas-${v}.html`)));
    await waitFor(() => b.evaluate('document.getElementById("status") && document.getElementById("status").textContent === "ready"').catch(() => false), 8000).catch(() => {});
    const r = {};
    r.scripts = await b.evaluate('window.FEAS ? FEAS.scripts() : {feas:false}');
    r.net = await b.evaluate('window.FEAS ? FEAS.net() : null');
    r.console = b.consoleMsgs.slice(0, 10);
    res.variants[v] = r;
  }

  // F1: כתיבה, סגירת הדפדפן, פתיחה מחדש עם אותו פרופיל, קריאה
  const page = fileUrl(path.join(__dirname, 'feas-self.html'));
  const token = 'v-' + Date.now();
  await b.navigate(page);
  res.F1 = { written: await b.evaluate(`FEAS.lsWrite(${JSON.stringify(token)})`) };
  await b.close();
  await sleep(1000);
  b = await launch(name, profile);
  await b.navigate(page);
  res.F1.readAfterRestart = await b.evaluate('FEAS.lsRead()');
  res.F1.pass = res.F1.readAfterRestart === token;
  await b.evaluate('FEAS.lsClear()');

  // F4: קולות + השמעה בלי לחיצה ועם לחיצה (volume 0, כדי לא להשמיע רעש)
  res.F4 = { voicesEarly: (await b.evaluate('FEAS.voices()')).length };
  await sleep(4000);
  res.F4.voices = await b.evaluate('speechSynthesis.getVoices().map(function(v){return {name:v.name,lang:v.lang,local:v.localService}})');
  await b.evaluate("FEAS.speak('dog','en',0)");
  await sleep(2500);
  res.F4.noGesture = await b.evaluate('FEAS.speakResults.slice()');
  await b.evaluate('FEAS.speakResults.length = 0');
  await b.clickSelector('#speakBtn');
  await sleep(12000);
  res.F4.withGesture = await b.evaluate('FEAS.speakResults.slice()');

  // F6: אימוג'י
  res.F6 = await b.evaluate(`FEAS.emojiProbe(${JSON.stringify(EMOJI)})`);
  await b.screenshot(path.join(OUT, `${name}-page.png`));

  // F7: ייצוא (הורדה) וייבוא (input file)
  const dl = path.join(OUT, name + '-downloads');
  fs.rmSync(dl, { recursive: true, force: true }); fs.mkdirSync(dl, { recursive: true });
  await b.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
  const exported = await b.evaluate('FEAS.exportTest()');
  const dlFile = path.join(dl, 'learntune-feas-export.json');
  const got = await waitFor(() => fs.existsSync(dlFile) && fs.statSync(dlFile).size > 0, 8000).catch(() => false);
  res.F7 = { exportOk: !!got && fs.readFileSync(dlFile, 'utf8') === exported };
  const impFile = path.join(OUT, 'import-sample.json');
  fs.writeFileSync(impFile, JSON.stringify({ app: 'LearnTune', sample: 'יבוא' }));
  const doc = await b.send('DOM.getDocument');
  const q = await b.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#imp' });
  await b.send('DOM.setFileInputFiles', { nodeId: q.nodeId, files: [impFile] });
  const imp = await waitFor(() => b.evaluate('FEAS.imported'), 5000).catch(() => null);
  res.F7.importOk = !!imp && imp.text === fs.readFileSync(impFile, 'utf8');
  res.F7.imported = imp;

  res.consoleEnd = b.consoleMsgs.slice(-10);
  await b.close();
  return res;
}

(async () => {
  const which = process.argv[2] ? [process.argv[2]] : ['chrome', 'edge'];
  for (const name of which) {
    try {
      const r = await runBrowser(name);
      fs.writeFileSync(path.join(OUT, `results-${name}.json`), JSON.stringify(r, null, 2));
      console.log(JSON.stringify(r, null, 1));
    } catch (e) {
      console.error(name, 'FAILED', e.stack);
    }
  }
})();
