/* codeABC ⇄ MusicXML
   Export: written from abcjs's own reading of the tune, so the MusicXML holds exactly what codeABC
   engraves — parts (a braced pair of staves becomes one two-staff part, like a piano), every voice,
   pitches spelled with key and bar accidentals, ties, slurs, tuplets, grace notes, articulations,
   ornaments, dynamics, hairpins, text, tempo, chord symbols, lyrics, repeats and endings, key / time /
   clef changes, line breaks and each part's instrument.
   Import: MusicXML (.musicxml, .xml or compressed .mxl) is converted to ABC with Willem Vree's
   xml2abc (LGPL), loaded only when needed. */
(function () {
"use strict";
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const DIV = 480;                                    // divisions per quarter note
const STEPS = "CDEFGAB";
const ACC = { sharp: 1, flat: -1, natural: 0, dblsharp: 2, dblflat: -2, quarterflat: -0.5, quartersharp: 0.5 };
const ACC_NAME = { sharp: "sharp", flat: "flat", natural: "natural", dblsharp: "double-sharp", dblflat: "flat-flat", quarterflat: "quarter-flat", quartersharp: "quarter-sharp" };
const TYPES = [[2, "breve"], [1, "whole"], [.5, "half"], [.25, "quarter"], [.125, "eighth"], [.0625, "16th"], [.03125, "32nd"], [.015625, "64th"], [.0078125, "128th"]];
function noteType(d) {
  for (const [b, name] of TYPES) {
    const r = d / b;
    if (Math.abs(r - 1) < 1e-6) return [name, 0];
    if (Math.abs(r - 1.5) < 1e-6) return [name, 1];
    if (Math.abs(r - 1.75) < 1e-6) return [name, 2];
  }
  let best = TYPES[TYPES.length - 1];
  for (const t of TYPES) if (d >= t[0] * .99) { best = t; break; }
  return [best[1], 0];
}
const CLEFS = {
  treble: ["G", 2], bass: ["F", 4], alto: ["C", 3], tenor: ["C", 4], "mezzo-soprano": ["C", 2], soprano: ["C", 1], baritone: ["F", 3],
  "treble+8": ["G", 2, 1], "treble-8": ["G", 2, -1], "bass+8": ["F", 4, 1], "bass-8": ["F", 4, -1], "alto+8": ["C", 3, 1], "alto-8": ["C", 3, -1],
  perc: ["percussion"], none: ["none"]
};
function clefXML(c, num) {
  const m = CLEFS[(c && c.type) || "treble"] || CLEFS.treble;
  let x = `<clef${num ? ` number="${num}"` : ""}><sign>${m[0]}</sign>`;
  if (m[1]) x += `<line>${m[1]}</line>`;
  if (m[2]) x += `<clef-octave-change>${m[2]}</clef-octave-change>`;
  return x + "</clef>";
}
function keyAlters(k) {
  const a = {};
  ((k && k.accidentals) || []).forEach(x => { a[String(x.note).toUpperCase()] = ACC[x.acc] || 0; });
  return a;
}
function keyXML(k) {
  let f = 0;
  ((k && k.accidentals) || []).forEach(x => { if (x.acc === "sharp") f++; else if (x.acc === "flat") f--; });
  const mode = /^m(in)?$/i.test((k && k.mode) || "") ? "minor" : "major";
  return `<key><fifths>${f}</fifths><mode>${mode}</mode></key>`;
}
function timeXML(m) {
  if (!m) return "";
  if (m.type === "common_time") return `<time symbol="common"><beats>4</beats><beat-type>4</beat-type></time>`;
  if (m.type === "cut_time") return `<time symbol="cut"><beats>2</beats><beat-type>2</beat-type></time>`;
  const v = (m.value || [])[0];
  if (!v) return `<time print-object="no"><beats>4</beats><beat-type>4</beat-type></time>`;
  return `<time><beats>${esc(v.num)}</beats><beat-type>${esc(v.den || 4)}</beat-type></time>`;
}
function meterLen(m) {               // in whole notes
  if (!m) return 1;
  if (m.type === "common_time") return 1;
  if (m.type === "cut_time") return 1;
  const v = (m.value || [])[0];
  if (!v) return 1;
  const num = String(v.num).split("+").reduce((a, b) => a + (+b || 0), 0);
  return num / (+v.den || 4);
}
/* chord symbols */
const KINDS = [
  [/^(maj7|M7|Δ7?|ma7|j7)$/, "major-seventh"], [/^(m7b5|ø7?|min7b5|-7b5)$/, "half-diminished"], [/^(dim7|o7|°7)$/, "diminished-seventh"],
  [/^(m7|min7|-7|mi7)$/, "minor-seventh"], [/^(mMaj7|m\(maj7\)|mM7|-Δ7?)$/, "major-minor"], [/^(m9|min9|-9)$/, "minor-ninth"], [/^(maj9|M9|Δ9)$/, "major-ninth"],
  [/^(m11|min11|-11)$/, "minor-11th"], [/^(maj13|M13)$/, "major-13th"], [/^(m13|min13)$/, "minor-13th"],
  [/^(m6|min6|-6)$/, "minor-sixth"], [/^(m|min|mi|-)$/, "minor"], [/^(dim|o|°)$/, "diminished"], [/^(aug|\+|\+5)$/, "augmented"], [/^(aug7|\+7|7#5|7\+5)$/, "augmented-seventh"],
  [/^7$/, "dominant"], [/^9$/, "dominant-ninth"], [/^11$/, "dominant-11th"], [/^13$/, "dominant-13th"], [/^(6|M6|maj6)$/, "major-sixth"],
  [/^(sus|sus4)$/, "suspended-fourth"], [/^sus2$/, "suspended-second"], [/^5$/, "power"], [/^$/, "major"], [/^(maj|M)$/, "major"]
];
function harmonyXML(name) {
  const m = String(name).match(/^([A-G])([#b♯♭]?)(.*?)(?:\/([A-G])([#b♯♭]?))?$/);
  if (!m) return "";
  const alt = a => (a === "#" || a === "♯") ? 1 : (a === "b" || a === "♭") ? -1 : 0;
  const suf = m[3] || "";
  let kind = null;
  for (const [rx, k] of KINDS) if (rx.test(suf)) { kind = k; break; }
  let x = `<harmony><root><root-step>${m[1]}</root-step>${alt(m[2]) ? `<root-alter>${alt(m[2])}</root-alter>` : ""}</root>`;
  x += kind ? `<kind${suf ? ` text="${esc(suf)}"` : ""}>${kind}</kind>` : `<kind text="${esc(suf)}">other</kind>`;
  if (m[4]) x += `<bass><bass-step>${m[4]}</bass-step>${alt(m[5]) ? `<bass-alter>${alt(m[5])}</bass-alter>` : ""}</bass>`;
  return x + "</harmony>";
}
const DYN = new Set(["pppp", "ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "ffff", "sfz", "sf", "sffz", "fz", "rfz", "rf", "fp", "sfp"]);
const ARTIC = { staccato: "staccato", tenuto: "tenuto", accent: "accent", emphasis: "accent", marcato: "strong-accent", wedge: "staccatissimo", breath: "breath-mark", staccatissimo: "staccatissimo" };
const ORN = { trill: "trill-mark", mordent: "mordent", lowermordent: "mordent", uppermordent: "inverted-mordent", pralltriller: "inverted-mordent", turn: "turn", invertedturn: "inverted-turn", turnx: "turn", roll: "turn" };
const TECH = { upbow: "up-bow", downbow: "down-bow", open: "open-string", thumb: "thumb-position", snap: "snap-pizzicato", plus: "stopped", "+": "stopped" };

/* ---------------- export ---------------- */
function toMusicXML(tune, opt) {
  opt = opt || {};
  const lines = (tune.lines || []).filter(l => l.staff);
  if (!lines.length) throw new Error("This tune has no music to export");
  const nStaves = Math.max(...lines.map(l => l.staff.length));
  /* staves → parts: a brace joins staves into one part; brackets make part groups */
  const first = lines[0].staff;
  const parts = []; const groups = [];
  for (let s = 0; s < nStaves; s++) {
    const st = first[s] || {};
    const prev = parts[parts.length - 1];
    if (prev && prev.open) { prev.staves.push(s); if (st.brace === "end") prev.open = false; continue; }
    const p = { staves: [s], open: st.brace === "start", title: (st.title && st.title.filter(Boolean)[0]) || "" };
    if (st.bracket === "start") groups.push({ from: parts.length, to: null });
    parts.push(p);
    if (st.bracket === "end" && groups.length && groups[groups.length - 1].to == null) groups[groups.length - 1].to = parts.length - 1;
  }
  /* each staff's voices, joined across the lines, with a marker where a new line (system) starts */
  const staffVoices = [];
  for (let s = 0; s < nStaves; s++) {
    const vs = [];
    lines.forEach((l, li) => {
      const st = l.staff[s]; if (!st) return;
      st.voices.forEach((v, vi) => {
        if (!vs[vi]) vs[vi] = [];
        if (li > 0) vs[vi].push({ el_type: "newline" });
        vs[vi].push(...v);
      });
    });
    staffVoices.push(vs);
  }
  /* split a voice into measures at its bar lines */
  function measuresOf(els) {
    const ms = []; let cur = { els: [], bar: null, startBar: null };
    let pendingStart = null;
    for (const e of els) {
      if (e.el_type === "bar") {
        cur.bar = e;
        const hasMusic = cur.els.some(x => x.el_type === "note");
        if (hasMusic || ms.length === 0 && cur.els.length) { ms.push(cur); cur = { els: [], bar: null, startBar: e }; }
        else { cur.startBar = e; cur.els = cur.els.filter(x => x.el_type !== "newline").concat(cur.els.filter(x => x.el_type === "newline")); }
        continue;
      }
      if (e.el_type === "note" && e.rest && e.rest.type === "multimeasure" && +e.rest.text > 1) {
        const n = +e.rest.text;
        for (let i = 0; i < n; i++) {
          cur.els.push({ el_type: "note", rest: { type: "measure" }, duration: e.duration, decoration: i === 0 ? e.decoration : null });
          if (i < n - 1) { cur.bar = { type: "bar_thin" }; ms.push(cur); cur = { els: [], bar: null, startBar: null }; }
        }
        continue;
      }
      cur.els.push(e);
    }
    if (cur.els.some(x => x.el_type === "note")) ms.push(cur);
    return ms;
  }
  const staffMeasures = staffVoices.map(vs => vs.map(measuresOf));
  const nMeasures = Math.max(...staffMeasures.flat().map(m => m.length), 0);

  /* instruments, from codeABC's reading of each voice's program */
  const progOf = typeof opt.programAt === "function" ? opt.programAt : () => null;

  let xml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="4.0">\n`;
  const mt = tune.metaText || {};
  if (mt.title) xml += `  <work><work-title>${esc(mt.title)}</work-title></work>\n`;
  const sub = (tune.lines || []).find(l => l.subtitle);
  if (sub && sub.subtitle && sub.subtitle.text) xml += `  <movement-title>${esc(sub.subtitle.text)}</movement-title>\n`;
  xml += `  <identification>\n`;
  if (mt.composer) xml += `    <creator type="composer">${esc(mt.composer)}</creator>\n`;
  if (mt.author) xml += `    <creator type="lyricist">${esc(mt.author)}</creator>\n`;
  xml += `    <encoding><software>codeABC</software><encoding-date>${new Date().toISOString().slice(0, 10)}</encoding-date><supports element="print" type="yes" value="yes" attribute="new-system"/></encoding>\n`;
  if (mt.source || mt.origin) xml += `    <source>${esc(mt.source || mt.origin)}</source>\n`;
  xml += `  </identification>\n  <part-list>\n`;
  parts.forEach((p, i) => {
    const id = `P${i + 1}`;
    groups.filter(g => g.from === i).forEach((g, gi) => { xml += `    <part-group type="start" number="${gi + 1}"><group-symbol>bracket</group-symbol><group-barline>yes</group-barline></part-group>\n`; });
    const firstNote = p.staves.map(s => (staffVoices[s][0] || []).find(e => e.el_type === "note" && !e.rest)).find(Boolean);
    const ins = progOf(firstNote ? firstNote.startChar : null) || {};
    const name = p.title || ins.name || (p.staves.length > 1 ? "Piano" : `Part ${i + 1}`);
    xml += `    <score-part id="${id}"><part-name>${esc(name)}</part-name>`;
    xml += `<score-instrument id="${id}-I1"><instrument-name>${esc(ins.name || name)}</instrument-name></score-instrument>`;
    xml += `<midi-instrument id="${id}-I1"><midi-channel>${i % 16 + 1 === 10 ? 11 : i % 16 + 1}</midi-channel><midi-program>${(ins.gm != null ? ins.gm : 0) + 1}</midi-program><volume>80</volume></midi-instrument></score-part>\n`;
    groups.filter(g => g.to === i).forEach((g, gi) => { xml += `    <part-group type="stop" number="${gi + 1}"/>\n`; });
  });
  xml += `  </part-list>\n`;

  const tempo = mt.tempo;
  parts.forEach((p, pi) => {
    xml += `  <part id="P${pi + 1}">\n`;
    const multi = p.staves.length > 1;
    /* running state per staff */
    const keyNow = {}; const meterNow = { m: first[p.staves[0]] && first[p.staves[0]].meter };
    p.staves.forEach(s => { keyNow[s] = keyAlters(first[s] && first[s].key); });
    let openEnding = null;
    const lyricState = {};
    const tiedAlter = {};
    /* how long a measure really is, from its first voice (a pickup is shorter than the meter) */
    const actualOf = mi => {
      const m = staffMeasures[p.staves[0]][0] && staffMeasures[p.staves[0]][0][mi];
      let a = 0, tupMul = 1, tupLeft = 0;
      if (m) m.els.forEach(e => {
        if (e.el_type !== "note") return;
        if (e.startTriplet) { tupMul = e.tripletMultiplier || 1; tupLeft = e.tripletR || e.startTriplet; }
        a += (e.duration || 0) * (tupLeft > 0 ? tupMul : 1);
        if (tupLeft > 0) tupLeft--;
      });
      return a;
    };
    const a0 = actualOf(0), pickup = a0 > 0 && a0 < meterLen(meterNow.m) - 1e-6;
    for (let mi = 0; mi < nMeasures; mi++) {
      const lead = staffMeasures[p.staves[0]][0] && staffMeasures[p.staves[0]][0][mi];
      const mlen = meterLen(meterNow.m);
      const actual = actualOf(mi);
      const implicit = mi === 0 && pickup;
      xml += `    <measure number="${pickup ? mi : mi + 1}"${implicit ? ' implicit="yes"' : ""}>\n`;
      /* new system */
      if (mi > 0 && lead && lead.els.some(e => e.el_type === "newline")) xml += `      <print new-system="yes"/>\n`;
      /* left barline: forward repeat, ending start */
      const prevBar = mi > 0 && staffMeasures[p.staves[0]][0][mi - 1] ? staffMeasures[p.staves[0]][0][mi - 1].bar : (lead && lead.startBar);
      const fwd = prevBar && /left_repeat|dbl_repeat/.test(prevBar.type || "");
      const endStart = prevBar && prevBar.startEnding;
      if (fwd || endStart) {
        xml += `      <barline location="left">`;
        if (fwd) xml += `<bar-style>heavy-light</bar-style>`;
        if (endStart) { openEnding = String(endStart).replace(/[^0-9,]/g, "").replace(/,+/g, ", ") || "1"; xml += `<ending number="${openEnding}" type="start">${esc(endStart)}.</ending>`; }
        if (fwd) xml += `<repeat direction="forward"/>`;
        xml += `</barline>\n`;
      }
      if (mi === 0) {
        xml += `      <attributes><divisions>${DIV}</divisions>${keyXML(first[p.staves[0]] && first[p.staves[0]].key)}${timeXML(meterNow.m)}`;
        if (multi) xml += `<staves>${p.staves.length}</staves>`;
        p.staves.forEach((s, k) => { xml += clefXML(first[s] && first[s].clef, multi ? k + 1 : 0); });
        xml += `</attributes>\n`;
        if (tempo && pi === 0) {
          const unit = noteType((tempo.duration && tempo.duration[0]) || .25);
          xml += `      <direction placement="above"><direction-type>`;
          if (tempo.preString) xml += `<words font-weight="bold">${esc(tempo.preString)}</words></direction-type><direction-type>`;
          if (tempo.bpm) xml += `<metronome><beat-unit>${unit[0]}</beat-unit>${unit[1] ? "<beat-unit-dot/>" : ""}<per-minute>${tempo.bpm}</per-minute></metronome>`;
          else xml += `<words>${esc(tempo.postString || "")}</words>`;
          xml += `</direction-type>${tempo.bpm ? `<sound tempo="${Math.round(tempo.bpm * ((tempo.duration && tempo.duration[0]) || .25) * 4 * 100) / 100}"/>` : ""}</direction>\n`;
        }
      }
      /* each staff, each voice */
      let firstVoice = true;
      const emitted = {};
      p.staves.forEach((s, k) => {
        const vs = staffMeasures[s];
        vs.forEach((vm, vi) => {
          const meas = vm[mi];
          const voiceNo = k * 4 + vi + 1;
          if (!firstVoice) xml += `      <backup><duration>${Math.round((actual || mlen) * 4 * DIV)}</duration></backup>\n`;
          firstVoice = false;
          if (!meas) {
            if (vi === 0) xml += `      <note><rest measure="yes"/><duration>${Math.round((actual || mlen) * 4 * DIV)}</duration><voice>${voiceNo}</voice>${multi ? `<staff>${k + 1}</staff>` : ""}</note>\n`;
            else xml += `      <forward><duration>${Math.round((actual || mlen) * 4 * DIV)}</duration><voice>${voiceNo}</voice>${multi ? `<staff>${k + 1}</staff>` : ""}</forward>\n`;
            return;
          }
          const barAcc = {};
          let tupLeft = 0, tupMul = 1, tupP = 3, tupStart = false;
          let wedgeOpen = null;
          meas.els.forEach(e => {
            /* (a tune that hasn't been drawn calls these "key" and "meter") */
            if (e.el_type === "keySignature" || e.el_type === "key") {
              p.staves.forEach(s2 => { keyNow[s2] = keyAlters(e); });
              if (vi === 0 && !emitted.key) { emitted.key = true; xml += `      <attributes>${keyXML(e)}</attributes>\n`; }
              return;
            }
            if (e.el_type === "timeSignature" || e.el_type === "meter") {
              if (vi === 0 && !emitted.time) { emitted.time = true; meterNow.m = e; xml += `      <attributes>${timeXML(e)}</attributes>\n`; }
              return;
            }
            if (e.el_type === "clef") { if (vi === 0) xml += `      <attributes>${clefXML(e, multi ? k + 1 : 0)}</attributes>\n`; return; }
            if (e.el_type === "tempo" && vi === 0 && k === 0 && e.bpm) {
              xml += `      <direction placement="above"><direction-type><metronome><beat-unit>${noteType((e.duration && e.duration[0]) || .25)[0]}</beat-unit><per-minute>${e.bpm}</per-minute></metronome></direction-type><sound tempo="${Math.round(e.bpm * ((e.duration && e.duration[0]) || .25) * 4)}"/></direction>\n`;
              return;
            }
            if (e.el_type !== "note") return;
            const decos = e.decoration || [];
            const staffTag = multi ? `<staff>${k + 1}</staff>` : "";
            /* directions before the note */
            const dir = (inner, place) => { xml += `      <direction${place ? ` placement="${place}"` : ""}><direction-type>${inner}</direction-type><voice>${voiceNo}</voice>${staffTag}</direction>\n`; };
            decos.forEach(d => {
              if (DYN.has(d)) dir(`<dynamics><${d}/></dynamics>`, "below");
              else if (d === "crescendo(" || d === "diminuendo(") { wedgeOpen = d; dir(`<wedge type="${d === "crescendo(" ? "crescendo" : "diminuendo"}"/>`, "below"); }
              else if (d === "segno") dir(`<segno/>`, "above");
              else if (d === "coda") dir(`<coda/>`, "above");
              else if (d === "D.C." || d === "D.S." || d === "fine" || d === "dacapo" || d === "dacoda") dir(`<words>${esc(d === "fine" ? "Fine" : d)}</words>`, "above");
            });
            (e.chord || []).forEach(c => {
              const pos = c.position || "default";
              if (pos === "default") { const h = harmonyXML(c.name); if (h) xml += `      ${h}\n`; return; }
              const txt = String(c.name || "");
              if (/^Ped\.?$/.test(txt)) { dir(`<pedal type="start" line="no"/>`, "below"); return; }
              if (txt === "*") { dir(`<pedal type="stop" line="no"/>`, "below"); return; }
              dir(`<words>${esc(txt)}</words>`, pos === "below" ? "below" : "above");
            });
            /* tuplets */
            let inTup = false, tupFirst = false, tupLast = false;
            if (e.startTriplet) { tupP = e.startTriplet; tupMul = e.tripletMultiplier || 1; tupLeft = e.tripletR || e.startTriplet; tupFirst = true; }
            if (tupLeft > 0) { inTup = true; tupLeft--; if (tupLeft === 0) tupLast = true; }
            const mul = inTup ? tupMul : 1;
            const dur = Math.max(1, Math.round((e.duration || 0) * 4 * DIV * mul));
            const [type, dots] = noteType(e.duration || .25);
            const tm = inTup ? `<time-modification><actual-notes>${tupP}</actual-notes><normal-notes>${Math.round(tupP * tupMul)}</normal-notes></time-modification>` : "";
            const dotsX = "<dot/>".repeat(dots);
            /* grace notes */
            (e.gracenotes || []).forEach(g => {
              const pc = pitchOf(g, s, barAcc);
              xml += `      <note><grace${g.acciaccatura || (e.gracenotes.length === 1 && e.gracenotes[0].acciaccatura) ? ' slash="yes"' : ""}/>${pc.xml}<voice>${voiceNo}</voice><type>${noteType(g.duration || .125)[0]}</type>${pc.acc}${staffTag}</note>\n`;
            });
            if (e.rest) {
              const hidden = e.rest.type === "invisible" || e.rest.type === "spacer";
              if (hidden) { xml += `      <forward><duration>${dur}</duration><voice>${voiceNo}</voice>${staffTag}</forward>\n`; return; }
              const whole = e.rest.type === "measure" || e.rest.type === "multimeasure" || (e.rest.type === "whole" && Math.abs((e.duration || 0) - meterLen(meterNow.m)) < 1e-6 && meterLen(meterNow.m) !== 1);
              let nt = `<note><rest${whole ? ' measure="yes"' : ""}/><duration>${dur}</duration><voice>${voiceNo}</voice>${whole ? "" : `<type>${type}</type>${dotsX}`}${tm}${staffTag}`;
              const notes = notationsOf(e, decos, inTup, tupFirst, tupLast, tupP, tupMul, null, null);
              nt += notes + "</note>";
              xml += `      ${nt}\n`;
              return;
            }
            (e.pitches || []).forEach((q, qi) => {
              const pc = pitchOf(q, s, barAcc);
              let nt = `<note>${qi > 0 ? "<chord/>" : ""}${pc.xml}<duration>${dur}</duration>`;
              if (q.endTie) nt += `<tie type="stop"/>`;
              if (q.startTie) nt += `<tie type="start"/>`;
              nt += `<voice>${voiceNo}</voice><type>${type}</type>${dotsX}${pc.acc}${tm}${staffTag}`;
              nt += notationsOf(e, qi === 0 ? decos : [], inTup && qi === 0, tupFirst && qi === 0, tupLast && qi === 0, tupP, tupMul, q, qi);
              if (qi === 0) nt += lyricsOf(e, voiceNo);
              xml += `      ${nt}</note>\n`;
            });
            decos.forEach(d => { if ((d === "crescendo)" || d === "diminuendo)")) xml += `      <direction><direction-type><wedge type="stop"/></direction-type><voice>${voiceNo}</voice>${staffTag}</direction>\n`; });
          });
        });
      });
      /* right barline */
      const bar = lead && lead.bar;
      const bt = (bar && bar.type) || "";
      const back = /right_repeat|dbl_repeat/.test(bt);
      const style = /thin_thick/.test(bt) || back ? "light-heavy" : /thick_thin/.test(bt) ? "heavy-light" : /thin_thin/.test(bt) ? "light-light" : /invisible/.test(bt) ? "none" : null;
      const endStop = openEnding && (bar && (bar.endEnding || back || (staffMeasures[p.staves[0]][0][mi + 1] == null)));
      if (style || back || endStop) {
        xml += `      <barline location="right">${style ? `<bar-style>${style}</bar-style>` : ""}`;
        if (endStop) { xml += `<ending number="${openEnding}" type="${back ? "stop" : "discontinue"}"/>`; openEnding = null; }
        if (back) xml += `<repeat direction="backward"/>`;
        xml += `</barline>\n`;
      }
      xml += `    </measure>\n`;
    }
    xml += `  </part>\n`;

    function pitchOf(q, s, barAcc) {
      const pn = q.pitch, step = STEPS[((pn % 7) + 7) % 7], oct = 4 + Math.floor(pn / 7);
      const key = step + oct;
      let alter;
      if (q.accidental && q.accidental in ACC) { alter = ACC[q.accidental]; barAcc[key] = alter; }
      else if (key in barAcc) alter = barAcc[key];
      else if (q.endTie && key in tiedAlter) alter = tiedAlter[key];
      else alter = keyNow[s][step] || 0;
      if (q.startTie) tiedAlter[key] = alter; else delete tiedAlter[key];
      const acc = q.accidental && ACC_NAME[q.accidental] ? `<accidental>${ACC_NAME[q.accidental]}</accidental>` : "";
      return { xml: `<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${oct}</octave></pitch>`, acc };
    }
    function notationsOf(e, decos, inTup, tupFirst, tupLast, tupP, tupMul, q, qi) {
      let n = "";
      if (q && q.endTie) n += `<tied type="stop"/>`;
      if (q && q.startTie) n += `<tied type="start"/>`;
      const slurStops = [].concat(q && q.endSlur || [], qi === 0 ? e.endSlur || [] : []);
      const slurStarts = [].concat(q && q.startSlur || [], qi === 0 ? e.startSlur || [] : []);
      slurStops.forEach(l => { n += `<slur type="stop" number="${(+l || 101) % 100 || 1}"/>`; });
      slurStarts.forEach(l => { n += `<slur type="start" number="${(+(l && l.label) || 101) % 100 || 1}"/>`; });
      if (tupFirst) n += `<tuplet type="start" bracket="${e.duration >= .25 ? "yes" : "no"}"/>`;
      if (tupLast) n += `<tuplet type="stop"/>`;
      const art = decos.map(d => ARTIC[d]).filter(Boolean);
      if (art.length) n += `<articulations>${art.map(a => `<${a}/>`).join("")}</articulations>`;
      const orn = decos.map(d => ORN[d]).filter(Boolean);
      if (orn.length) n += `<ornaments>${orn.map(a => `<${a}/>`).join("")}</ornaments>`;
      const tech = decos.map(d => TECH[d]).filter(Boolean);
      if (tech.length) n += `<technical>${tech.map(a => `<${a}/>`).join("")}</technical>`;
      if (decos.includes("fermata")) n += `<fermata type="upright"/>`;
      if (decos.includes("invertedfermata")) n += `<fermata type="inverted"/>`;
      if (decos.includes("arpeggio")) n += `<arpeggiate/>`;
      return n ? `<notations>${n}</notations>` : "";
    }
    function lyricsOf(e, voiceNo) {
      let out = "";
      (e.lyric || []).forEach((ly, i) => {
        if (!ly || !ly.syllable || ly.syllable === "*") return;
        const k = voiceNo + ":" + i;
        const cont = lyricState[k];
        const hy = ly.divider === "-";
        const syl = cont ? (hy ? "middle" : "end") : (hy ? "begin" : "single");
        lyricState[k] = hy;
        out += `<lyric number="${i + 1}"><syllabic>${syl}</syllabic><text>${esc(ly.syllable.replace(/~/g, " "))}</text>${ly.divider === "_" ? "<extend/>" : ""}</lyric>`;
      });
      return out;
    }
  });
  xml += `</score-partwise>\n`;
  return xml;
}

/* ---------------- import ---------------- */
/* a compressed .mxl is a zip: read its directory, find the score named in META-INF/container.xml */
async function unzipMXL(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("not a zip");
  const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
  const files = {};
  for (let i = 0; i < count; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
    files[name] = { method, csize, off };
    p += 46 + nlen + xlen + clen;
  }
  async function read(name) {
    const f = files[name]; if (!f) return null;
    const lnl = dv.getUint16(f.off + 26, true), lxl = dv.getUint16(f.off + 28, true);
    const data = u8.subarray(f.off + 30 + lnl + lxl, f.off + 30 + lnl + lxl + f.csize);
    if (f.method === 0) return new TextDecoder().decode(data);
    if (typeof DecompressionStream === "undefined") throw new Error("This browser can't open compressed .mxl files — export uncompressed MusicXML instead");
    const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return await new Response(ds).text();
  }
  let root = null;
  const cont = await read("META-INF/container.xml");
  if (cont) { const m = cont.match(/full-path="([^"]+)"/); if (m) root = m[1]; }
  if (!root) root = Object.keys(files).find(n => /\.(xml|musicxml)$/i.test(n) && !/^META-INF/.test(n));
  if (!root) throw new Error("no score inside the .mxl file");
  return await read(root);
}
async function fromMusicXML(input, loadScript) {
  let text;
  if (input instanceof ArrayBuffer) {
    const u8 = new Uint8Array(input);
    text = (u8[0] === 0x50 && u8[1] === 0x4b) ? await unzipMXL(input) : new TextDecoder().decode(u8);
  } else text = String(input);
  if (!window.jQuery) await loadScript("vendor/jquery.min.js");
  if (typeof window.vertaal !== "function") await loadScript("vendor/xml2abc.min.js");
  const doc = window.jQuery.parseXML(text.replace(/^\uFEFF/, "").replace(/<!DOCTYPE[^>]*>/i, ""));
  if (!doc.querySelector("score-partwise, score-timewise")) throw new Error("That file isn't a MusicXML score");
  const [abc, info] = window.vertaal(doc, { u: 0, b: 4, n: 0, c: 0, v: 0, d: 0, m: 1, x: 0, t: 0, p: "" });
  /* b: 4 — every voice breaks after the same bars, so the systems line up (abcjs starts a new system
     at each line of every voice; it doesn't follow xml2abc's own "$" breaks) */
  if (!abc || !/^X:/m.test(abc)) throw new Error(info || "The score couldn't be converted");
  /* tidy: drop page-layout directives and the measure-number comments xml2abc adds */
  const tidy = abc.split("\n").filter(l => !/^%%(scale|pagewidth|pageheight|leftmargin|rightmargin|topmargin|botmargin)\b/.test(l) && !/^I:linebreak\b/.test(l))
    .map(l => l.replace(/\s*%\d+\s*$/, "").replace(/\[I:staff\s*[+-]?\d+\]\s*/g, ""))   /* cross-staff notes: abcjs can't move a note to another staff */
    .join("\n").replace(/\n{3,}/g, "\n\n");
  return { abc: tidy.trim() + "\n", info };
}
window.CodeABCMusicXML = { toMusicXML, fromMusicXML };
})();
