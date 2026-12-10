// The Plateau Checker page: takes a file (chosen, dropped, or the sample), hands its text to
// plateau.js and draws what comes back. Everything from the file goes in as text, never as
// markup, and nothing leaves the page: there is no request in here at all.
(() => {
  const check = window.PlateauCheck;
  const $ = (id) => document.getElementById(id);
  const start = $('start'), drop = $('drop'), input = $('file'), error = $('error'), result = $('result');

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const svg = (tag, attributes) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attributes).forEach((key) => node.setAttribute(key, attributes[key]));
    return node;
  };

  // What's on the page now: the parsed file, the unit it's read in, and whether it's the sample.
  let parsed = null, unit = 'kg', isSample = false, outcome = null;

  const messages = {
    empty: 'This file has no rows. Choose the CSV file your workout app exported.',
    columns: 'This doesn\'t look like a workout log. It needs a column for the date and one for the exercise, with one row per set.',
    nosets: 'There are no logged sets in this file.',
    type: 'The checker reads CSV files. Export your workouts as CSV and choose that file.',
    size: 'This file is too large to be a workout log.',
    unreadable: 'This file can\'t be read. Choose the CSV file your workout app exported.',
  };

  function fail(code) {
    error.textContent = messages[code] || messages.unreadable;
    error.hidden = false;
  }

  // MARK: Drawing

  // A lift's best set, session by session: a small line, with the sessions it's judged on dotted.
  function spark(values, dots) {
    if (values.length < 2) return null;
    const width = 112, height = 40, pad = 4;
    const low = Math.min(...values), high = Math.max(...values);
    const x = (i) => pad + (i * (width - 2 * pad)) / (values.length - 1);
    const y = (value) => (high - low < 1e-9 ? height / 2 : height - pad - ((value - low) / (high - low)) * (height - 2 * pad));
    const node = svg('svg', { class: 'spark', viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true' });
    node.append(svg('polyline', { points: values.map((value, i) => `${x(i).toFixed(1)},${y(value).toFixed(1)}`).join(' ') }));
    values.forEach((value, i) => {
      if (i >= values.length - dots) node.append(svg('circle', { cx: x(i).toFixed(1), cy: y(value).toFixed(1), r: 3 }));
    });
    return node;
  }

  function findingTile(finding) {
    const tile = el('article', 'finding');
    const head = el('div', 'finding-head');
    const titles = el('div');
    titles.append(el('h3', '', finding.name));
    titles.append(el('p', 'where', finding.kind === 'same'
      ? `${finding.plan} · the same ${finding.sameCount} sessions in a row since ${check.day(finding.since)}`
      : finding.kind === 'stuck'
      ? `${finding.plan} · no step up and no better set, the last 3 sessions`
      : `${finding.plan} · ${check.trailText(finding, outcome.unit)}`));
    head.append(titles);
    const line = spark(finding.series, finding.kind === 'same' ? Math.min(finding.sameCount, finding.series.length)
      : finding.kind === 'stuck' ? Math.min(3, finding.series.length) : 1);
    if (line) head.append(line);
    tile.append(head);

    const sets = el('p', 'sets');
    sets.append(el('span', '', finding.kind === 'same' ? 'Every time: ' : 'Last time: '), finding.sets.join(' · '));
    tile.append(sets);

    if (finding.options.length) {
      const box = el('div', 'try');
      box.append(el('p', 'try-label', 'Try'));
      box.append(el('p', 'try-title', finding.options[0].title));
      box.append(el('p', 'try-detail', finding.options[0].detail));
      const others = finding.options.slice(1, 3).map((option) => option.title);
      if (others.length) box.append(el('p', 'try-or', `Or: ${others.join(' · ')}`));
      tile.append(box);
    }
    return tile;
  }

  function stat(count, label) {
    const item = el('li', count ? '' : 'none');
    item.append(el('b', '', String(count)), el('span', '', label));
    return item;
  }

  function draw() {
    outcome = check.check(parsed, unit);
    result.replaceChildren();

    const stats = el('ul', 'stats');
    stats.append(stat(outcome.stalled.length, 'stuck'), stat(outcome.declining.length, 'going down'), stat(outcome.moving.length, 'moving'));
    result.append(stats);

    const lifts = `${outcome.tracked} ${outcome.tracked === 1 ? 'lift' : 'lifts'} with enough history`;
    const workouts = `${outcome.workouts} ${outcome.workouts === 1 ? 'workout' : 'workouts'}`;
    const head = el('div');
    head.append(el('p', 'readline', `${workouts} · ${check.dayYear(outcome.first)} – ${check.dayYear(outcome.last)} · ${lifts}`));
    if (isSample) head.append(el('p', 'sampleline', 'A made-up sample log, to show what a result looks like.'));
    {
      // Every weight in the unit picked, converted from the file's own (kilograms when the
      // file doesn't say); the suggestions land on 2.5 kg or 5 lb steps.
      const row = el('div', 'unit');
      row.append(el('span', '', 'Weights in'));
      const keys = el('div');
      keys.setAttribute('role', 'group');
      keys.setAttribute('aria-label', 'Weight unit');
      ['kg', 'lb'].forEach((choice) => {
        const key = el('button', '', choice);
        key.type = 'button';
        key.setAttribute('aria-pressed', String(choice === unit));
        key.addEventListener('click', () => { unit = choice; draw(); });
        keys.append(key);
      });
      row.append(keys);
      head.append(row);
    }
    result.append(head);

    const body = el('div');
    if (!outcome.stalled.length && !outcome.declining.length) {
      const calm = el('div', 'calm');
      if (outcome.tracked) {
        calm.append(el('p', '', 'Nothing is stuck right now.'), el('p', '', 'Every lift has moved in its last three sessions. Check again in a few weeks.'));
      } else {
        calm.append(el('p', '', 'Not enough history yet.'),
          el('p', '', 'A lift is judged once it has three sessions of the same workout, by workout name. This file doesn\'t have one yet.'));
      }
      body.append(calm);
    }
    if (outcome.stalled.length) {
      body.append(el('h2', '', 'Stuck right now'));
      outcome.stalled.forEach((finding) => body.append(findingTile(finding)));
    }
    if (outcome.declining.length) {
      body.append(el('h2', '', 'Going down over the last three weeks'));
      outcome.declining.forEach((finding) => body.append(findingTile(finding)));
    }
    if (outcome.moving.length) {
      body.append(el('h2', '', 'Moving fine'));
      const shown = outcome.moving.slice(0, 12).join(', ');
      body.append(el('p', 'moving', outcome.moving.length > 12 ? `${shown} and ${outcome.moving.length - 12} more.` : `${shown}.`));
    }
    if (outcome.past.count > 0) {
      const weeks = Math.max(1, Math.round(outcome.past.days / 7));
      body.append(el('p', 'past', `Over the whole log: ${outcome.past.count} ${outcome.past.count === 1 ? 'stretch' : 'stretches'} of three or more identical sessions. `
        + `The longest was ${outcome.past.name}, ${outcome.past.sessions} sessions (about ${weeks} ${weeks === 1 ? 'week' : 'weeks'}).`));
    }
    if (outcome.stalled.length || outcome.declining.length) {
      body.append(el('p', 'howto', 'How to use it: pick one change per lift, run it for two weeks, then compare your numbers with before. If it didn\'t help, go back and try the next one.'));
    }

    const actions = el('div', 'result-actions');
    if (outcome.tracked) {
      const copy = el('button', 'button quiet', 'Copy as Text');
      copy.type = 'button';
      copy.addEventListener('click', async () => {
        const done = await copyText(check.text(outcome));
        copy.textContent = done ? 'Copied' : 'Couldn\'t copy';
        setTimeout(() => { copy.textContent = 'Copy as Text'; }, 1800);
      });
      actions.append(copy);
    }
    const again = el('button', 'textlink', 'Check another file');
    again.type = 'button';
    again.addEventListener('click', reset);
    actions.append(again);
    body.append(actions);
    result.append(body);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      // Older browsers, or a page without clipboard permission: select and copy by hand.
      const area = el('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.className = 'offscreen';
      document.body.append(area);
      area.select();
      let done = false;
      try { done = document.execCommand('copy'); } catch (__) { done = false; }
      area.remove();
      return done;
    }
  }

  // MARK: Taking a file

  function show(text, options) {
    error.hidden = true;
    try {
      parsed = check.parse(text);
    } catch (problem) {
      fail(problem.code);
      return;
    }
    isSample = Boolean(options && options.sample);
    if (isSample) {
      // The sample is in kilograms, and reads as if its last workout was two days ago.
      parsed.unit = 'kg';
      const newest = Math.max(...parsed.sets.map((set) => set.date));
      const shift = Math.round((Date.now() - 2 * 86400000 - newest) / 86400000) * 86400000;
      parsed.sets.forEach((set) => { set.date += shift; });
    }
    unit = parsed.unit || 'kg';
    draw();
    start.hidden = true;
    result.hidden = false;
    result.focus({ preventScroll: true });
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('top').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }

  function reset() {
    parsed = null;
    outcome = null;
    input.value = '';
    result.hidden = true;
    result.replaceChildren();
    start.hidden = false;
    error.hidden = true;
    $('choose').focus();
  }

  async function read(file) {
    if (!file) return;
    if (/\.(xlsx?|numbers|pdf|zip|json|png|jpe?g|heic)$/i.test(file.name)) { fail('type'); return; }
    if (file.size > 40 * 1024 * 1024) { fail('size'); return; }
    let text;
    try {
      const bytes = await file.arrayBuffer();
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch (_) {
        text = new TextDecoder('windows-1252').decode(bytes);
      }
    } catch (_) {
      fail('unreadable');
      return;
    }
    show(text);
  }

  $('choose').addEventListener('click', () => input.click());
  input.addEventListener('change', () => read(input.files[0]));
  $('sample').addEventListener('click', () => show(window.PlateauSample, { sample: true }));

  // A file dropped anywhere on the page is taken, so a near miss doesn't open it in the tab.
  let depth = 0;
  const hasFiles = (event) => event.dataTransfer && Array.from(event.dataTransfer.types || []).includes('Files');
  addEventListener('dragenter', (event) => {
    if (!hasFiles(event)) return;
    depth += 1;
    drop.classList.add('over');
  });
  addEventListener('dragleave', (event) => {
    if (!hasFiles(event)) return;
    depth = Math.max(0, depth - 1);
    if (!depth) drop.classList.remove('over');
  });
  addEventListener('dragover', (event) => { if (hasFiles(event)) event.preventDefault(); });
  addEventListener('drop', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    depth = 0;
    drop.classList.remove('over');
    if (start.hidden) reset();
    read(event.dataTransfer.files[0]);
  });
})();
