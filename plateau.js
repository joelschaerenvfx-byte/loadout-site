// LoadOut's plateau check for the web Plateau Checker: reads a workout log exported as CSV
// (one row per set) and finds the lifts that are stuck or sliding, with the change that fits.
//
// A port of the app's own rules, so the page finds what the app finds:
//   LoadOut/Workout/Model/Plateau.swift         isStalled, isDeclining, Scheme, adjustments, measure
//   LoadOut/Workout/Model/PlateauOption.swift   how each change reads
//   LoadOut/Workout/Model/ProgressionStep.swift the step up by what it's lifted with
//   Shared/Core/OneRepMax.swift                 the four formulas
//   Tools/PlateauAudit                          the reader, and what counts as a routine
// Change a rule there, change it here: Tools/PlateauChecker/test.sh runs both on the sample
// logs and compares.
//
// Where it differs from the app, on purpose: there is no exercise catalog here, so a lift is
// read from its name and its sets (see `metricOf`, `loadOf`), no accessory is suggested, and
// every weight stays in the file's own unit instead of going through kilograms.
//
// No DOM in this file. `PlateauCheck.parse(text)` reads, `PlateauCheck.check(parsed, unit)`
// judges, `PlateauCheck.text(result)` writes the result out as plain text.
(function (root) {
  'use strict';

  var SESSIONS = 3;       // how many times in a row make a plateau
  var DECLINE_DAYS = 21;  // how far back a decline is looked for
  var NBSP = ' ';

  // MARK: CSV

  // Comma or semicolon, whichever the header row has more of outside quotes.
  function detectDelimiter(text) {
    var commas = 0, semicolons = 0, quoted = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (c === '"') quoted = !quoted;
      if (quoted) continue;
      if (c === '\n' || c === '\r') break;
      if (c === ',') commas++;
      if (c === ';') semicolons++;
    }
    return semicolons > commas ? ';' : ',';
  }

  // Fields per record, with quoted fields that hold delimiters, quotes ("") or newlines.
  function records(text, delimiter) {
    var rows = [], row = [], field = '', quoted = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
        } else field += c;
        continue;
      }
      if (c === '"') quoted = true;
      else if (c === delimiter) { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') { row.push(field); rows.push(row); row = []; field = ''; }
      else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  // MARK: Numbers and dates

  // "72.5", "72,5", "1,250.5", "1,250", "80 kg". Null for anything that isn't a plain number.
  // A comma is a decimal comma unless it groups thousands: with a point as well, or before
  // exactly three digits.
  function number(text) {
    var s = String(text || '').toLowerCase().replace(/kg|lbs|lb/g, '').replace(/\s/g, '');
    if ((s.indexOf(',') >= 0 && s.indexOf('.') >= 0) || /^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
    s = s.replace(',', '.');
    if (s[0] === '.') s = '0' + s;
    if (!/^\d+(\.\d*)?$/.test(s)) return null;
    var value = parseFloat(s);
    return isFinite(value) ? value : null;
  }

  var MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

  function local(y, m, d, h, min, s, meridiem) {
    h = +h || 0;
    if (meridiem) {
      meridiem = meridiem.toLowerCase();
      if (meridiem === 'pm' && h < 12) h += 12;
      if (meridiem === 'am' && h === 12) h = 0;
    }
    if (m < 0 || m > 11 || d < 1 || d > 31 || h > 23) return null;
    var time = new Date(+y, m, +d, h, +min || 0, +s || 0).getTime();
    return isNaN(time) ? null : time;
  }

  // Exports write local wall-clock times; ISO times with a zone keep theirs. The formats are
  // the ones the app's import reads (`Dates` in LoadOut/Import/ImportFormats.swift).
  function date(text) {
    var s = String(text || '').trim(), m;
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(s)) {
      var time = Date.parse(s);
      return isNaN(time) ? null : time;
    }
    if ((m = /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?$/.exec(s))) {
      return local(m[1], m[2] - 1, m[3], m[4], m[5], m[6]);
    }
    if ((m = /^(\d{1,2}) ([A-Za-z]{3})[a-z]*\.?,? (\d{4}),? (\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?$/.exec(s))) {
      return local(m[3], MONTHS[m[2].toLowerCase()], m[1], m[4], m[5], m[6], m[7]);
    }
    if ((m = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4}),? (\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?$/.exec(s))) {
      return local(m[3], MONTHS[m[1].toLowerCase()], m[2], m[4], m[5], m[6], m[7]);
    }
    if ((m = /^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})(?:,? (\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s))) {
      return local(m[3], m[2] - 1, m[1], m[4], m[5], m[6]);
    }
    return null;
  }

  // MARK: Reading the file

  // Columns are found by their heading, not their position, so a reordered or extended export
  // still reads. The headings are the ones workout logs have used for each.
  var COLUMNS = {
    date: ['date', 'start_time', 'start time', 'workout date'],
    workout: ['workout name', 'title', 'workout', 'workout_name', 'routine'],
    exercise: ['exercise name', 'exercise_title', 'exercise', 'exercise_name'],
    setOrder: ['set order', 'set_index', 'set index', 'set'],
    setType: ['set_type', 'set type'],
    weight: ['weight', 'weight (kg)', 'weight_kg', 'weight (lbs)', 'weight (lb)', 'weight_lbs', 'weight_lb'],
    weightUnit: ['weight unit', 'weight_unit'],
    reps: ['reps', 'repetitions'],
    seconds: ['seconds', 'duration_seconds', 'duration (s)', 'time (s)'],
    distance: ['distance', 'distance_km', 'distance (km)', 'distance (m)', 'distance_meters', 'distance_m', 'distance (mi)', 'distance_miles'],
    distanceUnit: ['distance unit', 'distance_unit'],
    part: ['part']
  };

  // LoadOut's own export says where in the workout a row was. A scored WOD, cardio or race
  // part is a score, not a set, and a warm-up or cool-down isn't a lift the plan is for: the
  // app judges neither (`WorkoutCSVExport.Part`, `Plateau.stalls`).
  var UNJUDGED_PARTS = ['wod', 'cardio', 'hybrid race', 'warm-up', 'cool-down'];

  function unitIn(text) {
    var s = String(text || '').toLowerCase();
    return /lb/.test(s) ? 'lb' : /kg/.test(s) ? 'kg' : null;
  }

  function fail(code, columns) {
    var error = new Error(code);
    error.code = code;
    error.columns = columns || [];
    return error;
  }

  // The file as sets, oldest workout first. Weights stay as the file wrote them; `unit` is
  // the file's own when it says so, else null and the lifter picks. Throws an Error whose
  // `code` is "empty", "columns" (with `columns`, the headings it looked for) or "nosets".
  function parse(text) {
    var body = String(text || '');
    if (body.charCodeAt(0) === 0xFEFF) body = body.slice(1);
    var rows = records(body, detectDelimiter(body)).filter(function (row) {
      return row.some(function (field) { return field.trim() !== ''; });
    });
    if (rows.length < 2) throw fail('empty');

    var names = rows[0].map(function (name) { return name.trim().toLowerCase(); });
    var index = {};
    Object.keys(COLUMNS).forEach(function (column) {
      for (var i = 0; i < names.length; i++) {
        if (COLUMNS[column].indexOf(names[i]) >= 0) { index[column] = i; break; }
      }
    });
    var missing = ['date', 'exercise'].filter(function (column) { return index[column] === undefined; });
    if (missing.length) throw fail('columns', missing.map(function (column) { return COLUMNS[column][0]; }));

    var unit = index.weight === undefined ? null : unitIn(names[index.weight]);
    var distanceHeading = index.distance === undefined ? '' : names[index.distance];
    var headingScale = /km/.test(distanceHeading) ? 1000 : /mi/.test(distanceHeading) ? 1609.344
      : /\(m\)|_m$|meters/.test(distanceHeading) ? 1 : null;

    var sets = [], skipped = 0;
    rows.slice(1).forEach(function (row) {
      function field(column) {
        var position = index[column];
        return position === undefined || position >= row.length ? '' : row[position].trim();
      }
      var dateText = field('date'), exercise = field('exercise'), when = date(dateText);
      var order = field('setOrder'), type = field('setType').toLowerCase().replace(/[^a-z]/g, '');
      // Some exports list each rest timer as a row of its own.
      if (!exercise || when === null || /rest/i.test(order)
        || UNJUDGED_PARTS.indexOf(field('part').toLowerCase()) >= 0) { skipped++; return; }
      if (unit === null) unit = unitIn(field('weightUnit'));

      var positive = function (value) { return value !== null && value > 0 ? value : null; };
      var reps = positive(number(field('reps')));
      var seconds = positive(number(field('seconds')));
      var distance = positive(number(field('distance')));
      if (distance !== null) {
        var rowUnit = field('distanceUnit').toLowerCase();
        var scale = /km/.test(rowUnit) ? 1000 : /mi/.test(rowUnit) ? 1609.344 : /^m/.test(rowUnit) ? 1
          : headingScale !== null ? headingScale : unit === 'lb' ? 1609.344 : 1000;
        distance *= scale;
      }
      if (reps === null && seconds === null && distance === null) { skipped++; return; }

      var workout = field('workout');
      sets.push({
        sessionKey: dateText + '|' + workout,
        date: when,
        workout: workout || 'Workout',
        exercise: exercise,
        kind: type.indexOf('warm') === 0 || order.toUpperCase() === 'W' ? 'warmup'
          : type.indexOf('drop') === 0 || order.toUpperCase() === 'D' ? 'drop' : 'normal',
        weight: positive(number(field('weight'))),
        reps: reps === null ? null : Math.round(reps),
        duration: seconds === null ? null : Math.round(seconds),
        distance: distance
      });
    });
    if (!sets.length) throw fail('nosets');
    return { unit: unit, sets: sets, skipped: skipped };
  }

  // MARK: The one-rep max

  // The mean of Epley, Brzycki, Lander and Lombardi. Reps are clamped to 1–12, and a single
  // is the max itself.
  function estimatedMax(weight, reps) {
    if (!(weight > 0)) return null;
    var r = Math.min(Math.max(reps, 1), 12);
    if (r === 1) return weight;
    return (weight * (1 + r / 30) + weight / (1.0278 - 0.0278 * r)
      + (100 * weight) / (101.3 - 2.67123 * r) + weight * Math.pow(r, 0.10)) / 4;
  }

  // MARK: What a lift is, read from its name and sets

  // Moves done with the body's own weight, where added weight is extra, not the load.
  var BODYWEIGHT = /\b(pull[- ]?ups?|chin[- ]?ups?|dips?|push[- ]?ups?|muscle[- ]?ups?)\b/i;

  function metricOf(name, sets) {
    var has = function (test) { return sets.some(test); };
    if (has(function (s) { return s.weight !== null && s.reps !== null; })) {
      return BODYWEIGHT.test(name) && !/machine|assisted/i.test(name) ? 'bodyweightReps' : 'weightReps';
    }
    if (has(function (s) { return s.reps !== null; })) return 'bodyweightReps';
    if (has(function (s) { return s.distance !== null; })) return 'cardio';
    return 'duration';
  }

  // What it's lifted with. A barbell and a machine both move by one even step (2.5 kg, 5 lb)
  // on a standard set of plates, so they share "grid"; dumbbells and kettlebells go by the rack.
  function loadOf(name, metric) {
    if (metric !== 'weightReps') return 'none';
    if (/dumbbell|\bdb\b/i.test(name)) return 'dumbbell';
    if (/kettlebell|\bkb\b/i.test(name)) return 'kettlebell';
    return 'grid';
  }

  // MARK: The step up (ProgressionStep)

  function grid(unit) { return unit === 'lb' ? 5 : 2.5; }

  function ladder(load, unit) {
    var rungs = [], v;
    if (load === 'dumbbell' && unit === 'kg') {
      for (v = 1; v <= 10; v++) rungs.push(v);
      for (v = 12.5; v <= 50; v += 2.5) rungs.push(v);
    } else if (load === 'dumbbell') {
      for (v = 5; v <= 120; v += 5) rungs.push(v);
    } else if (load === 'kettlebell') {
      rungs = unit === 'kg' ? [4, 6, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48]
        : [10, 15, 20, 25, 30, 35, 45, 53, 62, 70, 80, 88, 106];
    }
    return rungs;
  }

  function roundTo(value, unit) { return Math.round(value / grid(unit)) * grid(unit); }

  function stepFor(load, weight, unit) {
    if (load === 'none') return 0;
    if (load === 'grid') return grid(unit);
    var current = weight || 0;
    var next = ladder(load, unit).filter(function (rung) { return rung > current + 0.001; })[0];
    return next === undefined ? grid(unit) : Math.min(next - current, 2 * grid(unit));
  }

  // On the nearest weight the load can be: the plate grid, or a size on the rack.
  function snapped(value, load, unit) {
    if (load === 'none') return value;
    if (load === 'grid') return Math.max(0, roundTo(value, unit));
    var rungs = ladder(load, unit);
    if (value < rungs[0] - 0.001 || value > rungs[rungs.length - 1] + 0.001) return roundTo(value, unit);
    return rungs.reduce(function (best, rung) { return Math.abs(rung - value) < Math.abs(best - value) ? rung : best; });
  }

  function raised(weight, load, unit) {
    var step = stepFor(load, weight, unit);
    if (step <= 0) return weight;
    var to = snapped(weight + step, load, unit);
    return to > weight + 0.001 ? to : weight + step;
  }

  function lowered(weight, by, load, unit) {
    if (by <= 0) return weight;
    var to = snapped(weight - by, load, unit);
    if (to < weight - 0.001) return to;
    var further = snapped(weight - by - stepFor(load, weight - by, unit), load, unit);
    return further < weight - 0.001 && further >= 0 ? further : Math.max(0, weight - by);
  }

  // MARK: Stalled, declining, measured (Plateau)

  function isWorking(line) { return line.kind !== 'warmup'; }
  function round2(value) { return value === null ? '' : Math.round(value * 100) / 100; }

  // A session's working sets as one comparable value: weights to the hundredth.
  function workKey(lines) {
    return lines.filter(isWorking).map(function (line) {
      return [line.kind, round2(line.weight), line.reps === null ? '' : line.reps,
        line.duration === null ? '' : line.duration, round2(line.distance)].join('/');
    }).join(' ');
  }

  // The newest three sessions are the same, working set for working set.
  function isStalled(history) {
    if (history.length < SESSIONS) return false;
    var keys = history.slice(-SESSIONS).map(function (session) { return workKey(session.lines); });
    return keys[0] !== '' && keys.every(function (key) { return key === keys[0]; });
  }

  // Never up from one session to the next, and at least 2 % lower at the end.
  function isDeclining(values) {
    if (values.length < SESSIONS || !(values[0] > 0)) return false;
    for (var i = 1; i < values.length; i++) if (values[i] > values[i - 1]) return false;
    return (values[0] - values[values.length - 1]) / values[0] >= 0.02;
  }

  // The best of a session: the best set, never a sum, so more sets alone never read as better.
  function measure(lines, metric) {
    var working = lines.filter(isWorking);
    var best = function (kind, values) {
      values = values.filter(function (value) { return value !== null && value > 0; });
      return values.length ? { kind: kind, value: Math.max.apply(null, values) } : null;
    };
    var pick = function (key) { return working.map(function (line) { return line[key]; }); };
    var maxes = working.map(function (line) {
      return line.weight !== null && line.reps !== null ? estimatedMax(line.weight, line.reps) : null;
    });
    if (metric === 'weightReps') return best('estimatedMax', maxes);
    if (metric === 'bodyweightReps') {
      return working.some(function (line) { return line.weight > 0; }) ? best('estimatedMax', maxes) : best('reps', pick('reps'));
    }
    if (metric === 'duration') return best('seconds', pick('duration'));
    var speeds = working.map(function (line) {
      return line.distance !== null && line.duration > 0 ? line.distance / line.duration : null;
    });
    return best('speed', speeds) || best('distance', pick('distance')) || best('seconds', pick('duration'));
  }

  // What a stalled lift keeps doing: its working sets, the fewest reps, the heaviest weight.
  function schemeOf(lines, metric) {
    var target = lines.filter(function (line) { return line.kind === 'normal'; });
    var reps = target.map(function (line) { return line.reps; }).filter(function (v) { return v !== null; });
    var weights = target.map(function (line) { return line.weight; }).filter(function (v) { return v > 0; });
    var scheme = {
      sets: target.length, metric: metric,
      reps: reps.length ? Math.min.apply(null, reps) : null,
      weight: weights.length ? Math.max.apply(null, weights) : null
    };
    scheme.max = metric === 'weightReps' && scheme.weight !== null && scheme.reps !== null
      ? estimatedMax(scheme.weight, scheme.reps) : null;
    return scheme;
  }

  // The weight that's about `reps` reps hard for someone with this estimated max.
  function weightFor(reps, max) { return max / (1 + reps / 30); }

  // The changes that fit a stalled lift, most fitting first.
  function adjustments(scheme, unit, step, isFirst) {
    var options = [], weight = scheme.weight, reps = scheme.reps, max = scheme.max;
    if (scheme.metric === 'weightReps') {
      if (weight !== null && reps !== null && max !== null) {
        options.push({ kind: 'addWeight', by: step });
        if (reps <= 6) {
          if (scheme.sets < 5) options.push({ kind: 'moreSets', count: 5 });
          var lighter = roundTo(weightFor(10, max), unit);
          if (lighter < weight) options.push({ kind: 'range', sets: 3, low: 8, high: 12, weight: lighter });
        } else if (reps <= 15) {
          options.push({ kind: 'range', sets: scheme.sets, low: reps, high: reps + 4, weight: null });
          // Fives at about 90 % of what five reps take, and never lighter than now.
          options.push({ kind: 'block', sets: 5, reps: 5, weight: Math.max(roundTo(0.9 * weightFor(5, max), unit), weight + step) });
          options.push({ kind: 'dropSet', weight: roundTo(weight * 0.8, unit) });
        } else {
          options.push({
            kind: 'range', sets: Math.max(scheme.sets, 3), low: 8, high: 12,
            weight: Math.max(roundTo(weightFor(12, max), unit), weight + step)
          });
        }
      }
    } else if (scheme.metric === 'bodyweightReps') {
      if (scheme.sets < 5) options.push({ kind: 'moreSets', count: scheme.sets + 1 });
      if (reps !== null) options.push({ kind: 'range', sets: scheme.sets, low: reps, high: reps + 4, weight: null });
      if (reps !== null && reps >= 6) options.push({ kind: 'dropSet', weight: null });
    } else if (scheme.sets < 5) {
      options.push({ kind: 'moreSets', count: scheme.sets + 1 });
    }
    if (!isFirst) options.push({ kind: 'first' });
    return options;
  }

  // The changes for a lift going down: lighter for a while, fewer sets, first. Not more work.
  function declineAdjustments(scheme, unit, isFirst) {
    var options = [];
    if (scheme.metric === 'weightReps' && scheme.weight !== null) {
      var lighter = roundTo(scheme.weight * 0.9, unit);
      if (lighter < scheme.weight) options.push({ kind: 'deload', by: scheme.weight - lighter });
    }
    if (scheme.sets > 2) options.push({ kind: 'fewerSets', count: scheme.sets - 1 });
    if (!isFirst) options.push({ kind: 'first' });
    return options;
  }

  // The change on weights that can be loaded or picked up. Each still points the way it did:
  // a heavier block stays heavier than now, a lighter one lighter.
  function fitted(option, weight, load, unit) {
    if (load === 'none' || !(weight > 0)) return option;
    var up = function () { return raised(weight, load, unit); };
    var down = function (by) { return lowered(weight, by, load, unit); };
    var snap = function (value) {
      if (value === null || value === undefined) return value;
      var to = snapped(value, load, unit);
      if (value > weight + 0.001) return to > weight + 0.001 ? to : up();
      if (value < weight - 0.001) return to < weight - 0.001 ? to : down(weight - value);
      return value;
    };
    var result = {}, step;
    Object.keys(option).forEach(function (key) { result[key] = option[key]; });
    if (option.kind === 'addWeight') {
      step = up() - weight;
      if (step > 0.001) result.by = step;
    } else if (option.kind === 'deload') {
      step = weight - down(option.by);
      if (step > 0.001) result.by = step;
    } else if (option.kind === 'block' || option.kind === 'range' || option.kind === 'dropSet') {
      result.weight = snap(option.weight);
    }
    return result;
  }

  // MARK: How it reads (PlateauOption, SetValues.summary)

  function plain(value) {
    return String(Math.round(value * 100) / 100);
  }

  function withUnit(value, unit, digits) {
    var factor = Math.pow(10, digits === undefined ? 2 : digits);
    return String(Math.round(value * factor) / factor) + NBSP + unit;
  }

  function clock(seconds) {
    var total = Math.max(0, Math.round(seconds));
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    if (total >= 3600) return Math.floor(total / 3600) + ':' + two(Math.floor(total / 60) % 60) + ':' + two(total % 60);
    return Math.floor(total / 60) + ':' + two(total % 60);
  }

  function worded(option, scheme, unit) {
    var w = function (value) { return withUnit(value, unit); };
    var reps = scheme.reps === null ? '' : String(scheme.reps);
    var current = scheme.weight === null ? null : w(scheme.weight);
    var range = option.low + '–' + option.high;
    switch (option.kind) {
      case 'addWeight': return {
        title: 'Go up to ' + w((scheme.weight || 0) + option.by),
        detail: 'Same ' + scheme.sets + ' × ' + reps + '. You did every rep three times: you\'re ready for the next step.'
      };
      case 'moreSets': return {
        title: current ? option.count + ' × ' + reps + ' at ' + current
          : option.count - scheme.sets === 1 ? 'One more set' : option.count + ' sets',
        detail: 'Same weight and reps, more sets: more work to adapt to.'
      };
      case 'block': return {
        title: option.sets + ' × ' + option.reps + ' at ' + w(option.weight),
        detail: 'Heavier with fewer reps: a strength block.'
      };
      case 'range':
        if (option.weight !== null) return {
          title: option.sets + ' × ' + range + ' at ' + w(option.weight),
          detail: option.weight < (scheme.weight || 0)
            ? 'Lighter with more reps, to build a base. The weight goes up once every set reaches ' + option.high + '.'
            : 'Heavier for fewer reps. The weight goes up once every set reaches ' + option.high + '.'
        };
        return {
          title: option.sets + ' × ' + range + (current ? ' at ' + current : ''),
          detail: current ? 'Same weight; it goes up once every set reaches ' + option.high + '.'
            : 'Work up to ' + option.high + ' reps on every set before anything else changes.'
        };
      case 'dropSet': return {
        title: option.weight !== null ? 'Add a drop set at ' + w(option.weight) : 'Add a drop set',
        detail: 'One more set straight after the last, lighter, to the end.'
      };
      case 'deload': return {
        title: 'Lighter: ' + scheme.sets + ' × ' + reps + ' at ' + w((scheme.weight || 0) - option.by),
        detail: 'About 10 % off to recover, then build back up from there.'
      };
      case 'fewerSets': return {
        title: option.count === 1 ? 'One set' : option.count + ' sets instead of ' + scheme.sets,
        detail: 'Less work for a while, so you come back fresher.'
      };
      default: return {
        title: 'Do it first',
        detail: 'Fresh, before the rest of the plan, when progress here matters most.'
      };
    }
  }

  // One set as it reads: "80 × 5", "8 reps", "+10 × 8", "1:00".
  function setText(line, metric) {
    var drop = line.kind === 'drop' ? '↓' : '';
    if (metric === 'weightReps') {
      if (line.weight !== null && line.reps !== null) return plain(line.weight) + ' × ' + line.reps + drop;
      return (line.reps !== null ? line.reps + ' reps' : '—') + drop;
    }
    if (metric === 'bodyweightReps') {
      if (line.reps === null) return '—' + drop;
      return (line.weight > 0 ? '+' + plain(line.weight) + ' × ' + line.reps : line.reps + ' reps') + drop;
    }
    if (metric === 'duration') {
      if (line.duration === null) return '—' + drop;
      return (line.weight > 0 ? '+' + plain(line.weight) + ' · ' : '') + clock(line.duration) + drop;
    }
    var parts = [];
    if (line.distance !== null) parts.push(Math.round(line.distance) + ' m');
    if (line.duration !== null) parts.push(clock(line.duration));
    return (parts.length ? parts.join(' · ') : '—') + drop;
  }

  // MARK: The check

  function daysBetween(from, to) { return Math.round((to - from) / 86400000); }

  // Judges a parsed file. `unit` ("kg" or "lb") is used when the file doesn't name its own.
  function check(parsed, unit) {
    unit = parsed.unit || unit || 'kg';

    // Each lift, read once from all its sets.
    var byName = {};
    parsed.sets.forEach(function (set) { (byName[set.exercise] = byName[set.exercise] || []).push(set); });
    var lifts = {};
    Object.keys(byName).forEach(function (name) {
      var metric = metricOf(name, byName[name]);
      lifts[name] = { metric: metric, load: loadOf(name, metric) };
    });

    // Workouts, oldest first; every workout name is a routine, and only sessions of the same
    // routine are compared, like with like.
    var sessions = [], bySession = {};
    parsed.sets.forEach(function (set) {
      var session = bySession[set.sessionKey];
      if (!session) {
        session = bySession[set.sessionKey] = { date: set.date, workout: set.workout, names: [], lines: {} };
        sessions.push(session);
      }
      if (!session.lines[set.exercise]) { session.lines[set.exercise] = []; session.names.push(set.exercise); }
      session.lines[set.exercise].push(set);
    });
    sessions = sessions.map(function (session, i) { return { session: session, i: i }; })
      .sort(function (a, b) { return a.session.date - b.session.date || a.i - b.i; })
      .map(function (entry) { return entry.session; });

    var plans = {}, planNames = [];
    sessions.forEach(function (session) {
      var plan = plans[session.workout];
      if (!plan) { plan = plans[session.workout] = { name: session.workout, entries: [], sessions: [] }; planNames.push(session.workout); }
      plan.sessions.push(session);
      session.names.forEach(function (name) { if (plan.entries.indexOf(name) < 0) plan.entries.push(name); });
    });
    planNames.sort();

    var findings = [], moving = [], tracked = 0;
    var past = { count: 0, name: null, sessions: 0, days: 0 };

    planNames.forEach(function (planName) {
      var plan = plans[planName];
      plan.entries.forEach(function (name, position) {
        var lift = lifts[name];
        var history = plan.sessions.filter(function (session) { return session.lines[name]; })
          .map(function (session) { return { date: session.date, lines: session.lines[name] }; });
        if (history.length < SESSIONS) return;
        tracked++;

        // Past stretches of the same working sets three times or more.
        var keys = history.map(function (session) { return workKey(session.lines); });
        for (var start = 0; start < keys.length;) {
          var end = start;
          while (end + 1 < keys.length && keys[end + 1] === keys[start]) end++;
          var length = end - start + 1;
          if (length >= SESSIONS && keys[start] !== '') {
            past.count++;
            if (length > past.sessions) {
              past.name = name; past.sessions = length; past.days = daysBetween(history[start].date, history[end].date);
            }
          }
          start = end + 1;
        }

        var last = history[history.length - 1];
        var series = history.map(function (session) {
          var m = measure(session.lines, lift.metric);
          return m ? { date: session.date, kind: m.kind, value: m.value } : null;
        });
        var kind = null, trail = null;
        if (isStalled(history)) {
          kind = 'same';
        } else {
          // The sessions of the last three weeks, measured like with like.
          var from = new Date(last.date);
          from.setDate(from.getDate() - DECLINE_DAYS);
          var recent = series.filter(function (point) { return point && point.date >= from.getTime(); });
          if (recent.length) {
            var lastKind = recent[recent.length - 1].kind;
            var same = recent.filter(function (point) { return point.kind === lastKind; });
            if (isDeclining(same.map(function (point) { return point.value; }))) { kind = 'declining'; trail = same; }
          }
        }
        if (!kind) {
          if (moving.indexOf(name) < 0) moving.push(name);
          return;
        }

        var scheme = schemeOf(last.lines, lift.metric);
        var isFirst = position === 0;
        var options = (kind === 'same'
          ? adjustments(scheme, unit, stepFor(lift.load, scheme.weight, unit), isFirst)
          : declineAdjustments(scheme, unit, isFirst))
          .map(function (option) { return fitted(option, scheme.weight, lift.load, unit); })
          .map(function (option) {
            var words = worded(option, scheme, unit);
            return { kind: option.kind, title: words.title, detail: words.detail };
          });

        var run = 1;
        while (run < keys.length && keys[keys.length - 1 - run] === keys[keys.length - 1]) run++;
        var shown = series.filter(function (point) { return point && point.kind === (series[series.length - 1] || {}).kind; });

        findings.push({
          name: name, plan: planName, kind: kind, metric: lift.metric,
          sameCount: run, since: history[history.length - run].date, date: last.date,
          sets: last.lines.filter(isWorking).map(function (line) { return setText(line, lift.metric); }),
          trail: trail ? trail.map(function (point) { return point.value; }) : null,
          trailKind: trail ? trail[0].kind : null,
          series: shown.slice(-12).map(function (point) { return point.value; }),
          options: options
        });
      });
    });

    moving = moving.filter(function (name) { return !findings.some(function (finding) { return finding.name === name; }); });
    var dates = sessions.map(function (session) { return session.date; });
    return {
      unit: unit, unitKnown: parsed.unit !== null,
      setCount: parsed.sets.length, skipped: parsed.skipped,
      workouts: sessions.length, first: Math.min.apply(null, dates), last: Math.max.apply(null, dates),
      routines: planNames.length, tracked: tracked,
      stalled: findings.filter(function (finding) { return finding.kind === 'same'; }),
      declining: findings.filter(function (finding) { return finding.kind === 'declining'; }),
      moving: moving, past: past
    };
  }

  // MARK: The result as text

  var MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function day(time) { var d = new Date(time); return MONTH_NAMES[d.getMonth()] + ' ' + d.getDate(); }
  function dayYear(time) { return day(time) + ', ' + new Date(time).getFullYear(); }
  function plural(count, one, many) { return count + ' ' + (count === 1 ? one : many); }

  // "estimated max 59 kg → 58 kg → 56 kg", or what went down for a lift without a weight.
  function trailText(finding, unit) {
    if (finding.trailKind === 'estimatedMax') {
      return 'estimated max ' + finding.trail.map(function (value) { return withUnit(value, unit, 0); }).join(' → ');
    }
    if (finding.trailKind === 'reps') return 'best set ' + finding.trail.map(plain).join(' → ') + ' reps';
    if (finding.trailKind === 'seconds') return 'longest ' + finding.trail.map(clock).join(' → ');
    return 'slower or shorter each time';
  }

  // The whole result as plain text, to paste somewhere: the lifts, what to try, where it's from.
  function text(result) {
    var out = [];
    out.push(plural(result.workouts, 'workout', 'workouts') + ' (' + dayYear(result.first) + ' – ' + dayYear(result.last) + '), '
      + plural(result.tracked, 'lift', 'lifts') + ' with enough history to judge, across '
      + plural(result.routines, 'routine', 'routines') + '.', '');
    if (!result.stalled.length && !result.declining.length) {
      out.push(result.tracked ? 'Nothing is stuck right now. Every lift has moved in its last three sessions.'
        : 'Not enough history yet: a lift needs three sessions of the same workout.', '');
    }
    if (result.stalled.length) {
      out.push('STUCK RIGHT NOW', '');
      result.stalled.forEach(function (finding) {
        out.push(finding.name + ' (' + finding.plan + '): the same ' + finding.sameCount + ' sessions in a row since '
          + day(finding.since) + ': ' + finding.sets.join(' · '));
        if (finding.options.length) {
          out.push('→ Try: ' + finding.options[0].title + '. ' + finding.options[0].detail);
          var others = finding.options.slice(1, 3).map(function (option) { return option.title; });
          if (others.length) out.push('   Or: ' + others.join(' · '));
        }
        out.push('');
      });
    }
    if (result.declining.length) {
      out.push('GOING DOWN OVER THE LAST THREE WEEKS', '');
      result.declining.forEach(function (finding) {
        out.push(finding.name + ' (' + finding.plan + '): ' + trailText(finding, result.unit) + ', last ' + finding.sets.join(' · '));
        if (finding.options.length) out.push('→ Try: ' + finding.options[0].title + '. ' + finding.options[0].detail);
        out.push('');
      });
    }
    if (result.moving.length) {
      out.push('Moving fine: ' + result.moving.slice(0, 6).join(', ')
        + (result.moving.length > 6 ? ' and ' + (result.moving.length - 6) + ' more' : '') + '.', '');
    }
    if (result.past.count > 0) {
      var weeks = Math.max(1, Math.round(result.past.days / 7));
      out.push('Over the whole log: ' + plural(result.past.count, 'stretch', 'stretches') + ' of three or more identical sessions. The longest was '
        + result.past.name + ', ' + result.past.sessions + ' sessions (about ' + plural(weeks, 'week', 'weeks') + ').', '');
    }
    out.push('Checked with the LoadOut Lifting Plateau Checker: https://loadoutlifting.ch/plateau-checker.html');
    return out.join('\n');
  }

  var api = {
    parse: parse, check: check, text: text,
    // For the page and the tests.
    day: day, dayYear: dayYear, trailText: trailText, estimatedMax: estimatedMax
  };
  root.PlateauCheck = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
