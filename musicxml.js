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
    /* an octave clef (treble-8 …): abcjs's pitch is where the note is drawn; MusicXML's is read through the clef */
    const clefOct = {}; const octOfClef = c => ((CLEFS[(c && c.type) || "treble"] || [])[2]) || 0;
    p.staves.forEach(s => { clefOct[s] = octOfClef(first[s] && first[s].clef); });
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
            if (e.el_type === "clef") { clefOct[s] = octOfClef(e); if (vi === 0) xml += `      <attributes>${clefXML(e, multi ? k + 1 : 0)}</attributes>\n`; return; }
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
      const pn = q.pitch, step = STEPS[((pn % 7) + 7) % 7], oct = 4 + Math.floor(pn / 7) + (clefOct[s] || 0);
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
/* MusicXML → ABC. codeABC's own converter, written for what abcjs engraves and plays:
     · every part, staff and voice is kept — also staves that only rest (a tacet instrument), and
       voices that come and go (they are filled with invisible rests, so the systems stay aligned)
     · a note that moves to the other staff of a piano part is written on that staff
     · note lengths, tuplets (nested ones flattened), grace notes, ties, slurs, chords and rests are
       measured exactly, so every voice keeps its place in every bar
     · pitches are spelled with the key and the bar's accidentals as abcjs reads them; transposing
       instruments are written at concert pitch (octave instruments keep their written notes and
       get an octave clef, so guitar and double bass look as they did)
     · key, meter, clef and tempo changes; dynamics, hairpins, text, rehearsal marks, pedal, pizz. /
       arco; articulations, ornaments, fermatas, fingering, bowing, tremolo, glissando, noteheads;
       chord symbols; lyrics (every verse, hyphens, melismas, elisions); repeats, endings and bar
       lines; part names, brackets and braces, instruments; the source's system breaks
     · UTF-8, UTF-16 and other encodings, .mxl archives and score-timewise files
   xml2abc stays as a fallback for anything this converter can't read. */
const IMP = (() => {
  /* ---- exact fractions of a whole note ---- */
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a || 1; };
  const F = (n, d = 1) => { if (!d || !Number.isFinite(n) || !Number.isFinite(d)) return { n: 0, d: 1 }; if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); return { n: n / g, d: d / g }; };
  const Z0 = F(0);
  const add = (a, b) => F(a.n * b.d + b.n * a.d, a.d * b.d);
  const sub = (a, b) => F(a.n * b.d - b.n * a.d, a.d * b.d);
  const mul = (a, b) => F(a.n * b.n, a.d * b.d);
  const dv = (a, b) => F(a.n * b.d, a.d * b.n);
  const cmp = (a, b) => a.n * b.d - b.n * a.d;
  const val = a => a.n / a.d;
  /* a decimal (MusicXML durations may have decimals) as a fraction */
  const toF = x => {
    x = +x; if (!Number.isFinite(x)) return Z0;
    if (Number.isInteger(x)) return F(x);
    let h1 = 1, h0 = 0, k1 = 0, k0 = 1, y = x;
    for (let i = 0; i < 20; i++) { const a = Math.floor(y); [h1, h0] = [a * h1 + h0, h1]; [k1, k0] = [a * k1 + k0, k1]; if (Math.abs(x - h1 / k1) < 1e-9 || k1 > 100000) break; y = 1 / (y - a); }
    return F(h1, k1);
  };

  /* ---- DOM helpers ---- */
  const kids = (el, name) => { const r = []; if (el) for (const c of el.children) if (c.tagName === name) r.push(c); return r; };
  const kid = (el, name) => { if (el) for (const c of el.children) if (c.tagName === name) return c; return null; };
  const txt = (el, name) => { const k = name ? kid(el, name) : el; return k ? k.textContent.trim() : ""; };
  const num = (el, name, def) => { const v = parseFloat(txt(el, name)); return Number.isFinite(v) ? v : def; };
  const clean = s => String(s || "").replace(/\s+/g, " ").trim();

  const TYPE = { maxima: F(8), long: F(4), breve: F(2), whole: F(1), half: F(1, 2), quarter: F(1, 4), eighth: F(1, 8), "16th": F(1, 16), "32nd": F(1, 32), "64th": F(1, 64), "128th": F(1, 128), "256th": F(1, 256), "512th": F(1, 512), "1024th": F(1, 1024) };
  const dotted = (v, dots) => { let r = v, h = v; for (let i = 0; i < dots; i++) { h = mul(h, F(1, 2)); r = add(r, h); } return r; };
  const STEP_SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midiOf = p => (p.octave + 1) * 12 + STEP_SEMI[p.step] + Math.round(p.alter);

  /* ---- transposition ---- */
  function transposePitch(p, tr) {
    if (!tr) return p;
    const D = tr.dia + 7 * tr.oct, C = tr.chrom + 12 * tr.oct;
    const i0 = STEPS.indexOf(p.step), i1 = i0 + D;
    const octave = p.octave + Math.floor(i1 / 7), step = STEPS[((i1 % 7) + 7) % 7];
    const diff = ((octave + 1) * 12 + STEP_SEMI[step]) - ((p.octave + 1) * 12 + STEP_SEMI[p.step]);
    let alter = p.alter + C - diff;
    let q = { step, alter, octave };
    /* respell anything beyond a double accidental */
    while (Math.abs(q.alter) > 2) {
      const m = midiOf(q), up = q.alter > 0, j = STEPS.indexOf(q.step) + (up ? 1 : -1);
      const o2 = q.octave + Math.floor(j / 7), s2 = STEPS[((j % 7) + 7) % 7];
      q = { step: s2, octave: o2, alter: m - ((o2 + 1) * 12 + STEP_SEMI[s2]) };
    }
    return q;
  }
  /* keys: a position on the line of fifths (C = 0) */
  const posName = pos => { const i = pos + 1, L = "FCGDAEB"[((i % 7) + 7) % 7], a = Math.floor(i / 7); return L + (a > 0 ? "#".repeat(a) : "b".repeat(-a)); };
  const posStep = pos => { const i = pos + 1; return { step: "FCGDAEB"[((i % 7) + 7) % 7], alter: Math.floor(i / 7) }; };
  const stepPos = (step, alter) => "FCGDAEB".indexOf(step) - 1 + 7 * Math.round(alter);
  const MODE = { major: [0, ""], ionian: [0, ""], minor: [3, "m"], aeolian: [3, "m"], dorian: [2, "dor"], phrygian: [4, "phr"], lydian: [-1, "lyd"], mixolydian: [1, "mix"], locrian: [5, "loc"] };
  function keyInfo(k, tr) {
    /* k: {fifths, mode, alters} → {name for K:, alters: {step: alter} as abcjs will apply} */
    if (k.alters) return { name: "C", alters: {} };      /* a non-traditional key: accidentals are written on the notes */
    let fifths = k.fifths;
    if (tr && (tr.chrom % 12 || tr.dia % 7)) {
      const t = posStep(fifths), q = transposePitch({ step: t.step, alter: t.alter, octave: 4 }, { dia: tr.dia, chrom: tr.chrom, oct: 0 });
      fifths = stepPos(q.step, q.alter);
      while (fifths > 7) fifths -= 12; while (fifths < -7) fifths += 12;
    }
    /* more than seven sharps or flats (double flats in the key) has no ABC key name: write accidentals */
    if (Math.abs(fifths) > 7) return { name: "C", alters: {} };
    const md = MODE[k.mode] || MODE.major;
    const alters = {};
    const order = "FCGDAEB";
    for (let i = 0; i < Math.min(7, Math.abs(fifths)); i++) alters[fifths > 0 ? order[i] : order[6 - i]] = fifths > 0 ? 1 : -1;
    return { name: posName(fifths + md[0]) + md[1], alters };
  }

  /* ---- clefs: what abcjs can draw, and the octave it plays ---- */
  function clefOf(c, trOct, plain) {
    let name = "treble", oct = c ? c.oct || 0 : 0;
    if (c) {
      const l = c.line;
      if (c.sign === "F") name = "bass";
      else if (c.sign === "C") name = l >= 4 ? "tenor" : "alto";
      else if (c.sign === "percussion") name = "perc";
    }
    if (name === "perc") return { name, oct: 0 };
    /* an octave-transposing instrument (guitar, double bass, piccolo) with a plain clef: show its
       written notes under an octave clef, which abcjs plays at the sounding pitch */
    if (!oct && trOct && name !== "tenor") oct = trOct;
    if (name === "tenor") oct = 0;
    oct = Math.max(-1, Math.min(1, oct));
    if (plain) oct = 0;
    return { name: name + (oct < 0 ? "-8" : oct > 0 ? "+8" : ""), oct };
  }

  /* ---- reading the file ---- */
  function decode(u8) {
    if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder("utf-16le").decode(u8.subarray(2));
    if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder("utf-16be").decode(u8.subarray(2));
    if (u8[0] === 0x3C && u8[1] === 0x00) return new TextDecoder("utf-16le").decode(u8);
    if (u8[0] === 0x00 && u8[1] === 0x3C) return new TextDecoder("utf-16be").decode(u8);
    let start = 0; if (u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) start = 3;
    const head = new TextDecoder("latin1").decode(u8.subarray(start, start + 300));
    const m = head.match(/^<\?xml[^>]*encoding\s*=\s*["']([\w.:-]+)["']/i);
    let enc = m ? m[1].toLowerCase() : "utf-8";
    if (/utf-?16/.test(enc)) enc = "utf-8";
    try { return new TextDecoder(enc).decode(u8.subarray(start)); } catch (_) { return new TextDecoder().decode(u8.subarray(start)); }
  }
  function parseXML(text) {
    text = text.replace(/^\uFEFF/, "").replace(/^\s*<\?xml[^>]*\?>/, "").replace(/<!DOCTYPE[^>[]*(\[[^\]]*\])?\s*>/i, "");
    const doc = new DOMParser().parseFromString(text, "application/xml");
    const err = doc.getElementsByTagName("parsererror")[0];
    if (err) throw new Error("That file isn't valid XML: " + clean(err.textContent).slice(0, 160));
    let root = doc.documentElement;
    if (root.tagName === "score-timewise") root = timewiseToPartwise(doc, root);
    if (root.tagName !== "score-partwise") throw new Error("That file isn't a MusicXML score");
    return root;
  }
  function timewiseToPartwise(doc, root) {
    const pw = doc.createElement("score-partwise"), parts = new Map();
    for (const c of [...root.children]) {
      if (c.tagName !== "measure") { pw.appendChild(c.cloneNode(true)); continue; }
      for (const p of kids(c, "part")) {
        const id = p.getAttribute("id");
        if (!parts.has(id)) { const e = doc.createElement("part"); e.setAttribute("id", id); parts.set(id, e); }
        const m = doc.createElement("measure");
        for (const a of c.attributes) m.setAttribute(a.name, a.value);
        for (const x of [...p.children]) m.appendChild(x.cloneNode(true));
        parts.get(id).appendChild(m);
      }
    }
    parts.forEach(p => pw.appendChild(p));
    return pw;
  }

  /* ---- the score's header and part list ---- */
  function readHeader(root) {
    const meta = { titles: [], composer: [], lyricist: [], arranger: [] };
    const wt = clean(txt(kid(root, "work"), "work-title")), mt = clean(txt(root, "movement-title"));
    const fileLike = t => /\.(mxl|xml|musicxml|mscz|mus|sib)$/i.test(t);
    [wt, mt].forEach(t => { if (t && !fileLike(t) && !meta.titles.includes(t)) meta.titles.push(t); });
    for (const c of kids(kid(root, "identification"), "creator")) {
      const t = clean(c.textContent), ty = (c.getAttribute("type") || "composer").toLowerCase();
      if (!t) continue;
      if (ty === "composer") meta.composer.push(t);
      else if (ty === "lyricist" || ty === "poet" || ty === "words") meta.lyricist.push(t);
      else if (ty === "arranger") meta.arranger.push(t);
    }
    /* credits: the title page, when the identification is empty */
    const credits = kids(root, "credit").map(c => ({ type: (txt(c, "credit-type") || "").toLowerCase(), words: kids(c, "credit-words").map(w => ({ t: clean(w.textContent), size: parseFloat(w.getAttribute("font-size")) || 0, j: w.getAttribute("justify") || w.getAttribute("halign") || "" })) })).filter(c => c.words.some(w => w.t));
    const byType = ty => credits.filter(c => c.type === ty).map(c => c.words.map(w => w.t).join(" "));
    if (!meta.titles.length) {
      byType("title").concat(byType("subtitle")).forEach(t => { if (!meta.titles.includes(t)) meta.titles.push(t); });
      if (!meta.titles.length) {
        const untyped = credits.filter(c => !c.type).flatMap(c => c.words);
        const big = untyped.reduce((b, w) => w.size > (b ? b.size : 0) ? w : b, null);
        if (big && big.t.length < 120) meta.titles.push(big.t);
      }
    }
    if (!meta.composer.length) meta.composer.push(...byType("composer"));
    if (!meta.lyricist.length) meta.lyricist.push(...byType("lyricist"));
    if (!meta.arranger.length) meta.arranger.push(...byType("arranger"));
    meta.titles = meta.titles.filter(t => !fileLike(t));
    return meta;
  }
  function readPartList(root) {
    const list = kid(root, "part-list"), parts = [], groups = [], open = {};
    if (list) for (const c of list.children) {
      if (c.tagName === "part-group") {
        const n = c.getAttribute("number") || "1";
        if (c.getAttribute("type") === "start") open[n] = { symbol: txt(c, "group-symbol") || "none", barline: txt(c, "group-barline") !== "no", name: clean(txt(c, "group-name")), parts: [] };
        else if (open[n]) { groups.push(open[n]); delete open[n]; }
      } else if (c.tagName === "score-part") {
        const pn = kid(c, "part-name"), pa = kid(c, "part-abbreviation");
        const hide = el => el && el.getAttribute("print-object") === "no";
        const disp = el => { const d = el && el.parentNode && kid(el.parentNode, el.tagName + "-display"); return d ? clean(kids(d, "display-text").map(x => x.textContent).join("")) : ""; };
        const mi = kid(c, "midi-instrument"), si = kid(c, "score-instrument");
        const prog = mi ? parseInt(txt(mi, "midi-program")) : NaN;
        const info = {
          id: c.getAttribute("id"),
          name: hide(pn) ? "" : (disp(pn) || clean(pn && pn.textContent)),
          abbr: hide(pa) ? "" : (disp(pa) || clean(pa && pa.textContent)),
          inst: clean(txt(si, "instrument-name")), sound: txt(si, "instrument-sound"),
          program: Number.isFinite(prog) ? prog - 1 : null,
          drums: !!(mi && (kid(mi, "midi-unpitched") || txt(mi, "midi-channel") === "10")),
        };
        parts.push(info);
        Object.values(open).forEach(g => g.parts.push(info.id));
      }
    }
    Object.values(open).forEach(g => groups.push(g));
    return { parts, groups };
  }

  const durOf0 = el => toF(num(el, "duration", 0));
  /* ---- one part ---- */
  function readPart(partEl, warn) {
    const P = { measures: [], events: [], dirs: [], harm: [], changes: [], staves: 1, verses: [], hasBeams: false, tempo: [] };
    let div = 1, tr = null, last = null;
    const verseSeen = new Set();
    const measEls = kids(partEl, "measure");
    /* some files carry durations that don't add up (a quarter of 17 where an eighth is 8): when the
       written note values fill the bars and the durations don't, far more often than the reverse,
       the part is read from its note values and <backup>/<forward> are mapped onto them */
    let typed = false;
    {
      let d0 = 1, bl = null, bad = 0, good = 0, worse = 0;
      for (const mEl of measEls) {
        const raw = {}, tv = {};
        let ok = true;
        for (const el of mEl.children) {
          if (el.tagName === "attributes") {
            const d = num(el, "divisions", 0); if (d > 0) d0 = d;
            const ti = kid(el, "time"); if (ti && kid(ti, "beats")) bl = F(kids(ti, "beats")[0].textContent.split("+").reduce((x, y) => x + (parseInt(y) || 0), 0), parseInt(txt(ti, "beat-type")) || 4);
            continue;
          }
          if (el.tagName !== "note" || kid(el, "grace") || kid(el, "chord") || kid(el, "cue")) continue;
          const t = TYPE[txt(el, "type")]; if (!t || !kid(el, "duration")) { ok = false; break; }
          const tmEl = kid(el, "time-modification"); let x = dotted(t, kids(el, "dot").length);
          if (tmEl) x = mul(x, F(num(tmEl, "normal-notes", 1), num(tmEl, "actual-notes", 1)));
          const k = (txt(el, "staff") || "1") + "/" + (txt(el, "voice") || "1");
          raw[k] = add(raw[k] || Z0, dv(durOf0(el), F(d0 * 4))); tv[k] = add(tv[k] || Z0, x);
        }
        if (!ok || !bl) continue;
        for (const k in raw) {
          const r = !cmp(raw[k], bl), t = !cmp(tv[k], bl);
          if (t && !r) bad++; else if (r && !t) worse++; else if (r) good++;
        }
      }
      typed = bad >= 4 && bad >= (bad + good) * 0.1 && worse * 4 < bad;
    }
    measEls.forEach((mEl, mi) => {
      const M = { len: Z0, restLen: Z0, hidLen: Z0, newSystem: false, leftRepeat: false, rightRepeat: false, rightStyle: "", endingStart: null, endingStop: false, times: 2 };
      let cur = Z0, max = Z0;
      const atNow = () => cur;
      /* a position a rounding error away from a musical one (1/384 of a whole note) is that position */
      const snap = x => { const g = F(Math.round(val(x) * 384), 384); return Math.abs(val(sub(x, g))) < 1 / 600 ? g : x; };
      const durOf = el => toF(num(el, "duration", 0));
      /* typed parts: raw positions reached so far, and where they fell in note values */
      let rawCur = Z0; const pts = [[Z0, Z0]];
      const rawTo = r => { let best = pts[0]; for (const p of pts) if (Math.abs(val(sub(p[0], r))) < Math.abs(val(sub(best[0], r)))) best = p; return !cmp(best[0], r) ? best[1] : add(best[1], sub(r, best[0])); };
      for (const el of mEl.children) {
        switch (el.tagName) {
          case "attributes": {
            const d = num(el, "divisions", 0); if (d > 0) div = d;
            const st = parseInt(txt(el, "staves")); if (st > P.staves) P.staves = st;
            const t = kid(el, "transpose");
            if (t) { const o = parseInt(txt(t, "octave-change")) || 0, ch = num(t, "chromatic", 0), di = parseInt(txt(t, "diatonic")); tr = { chrom: Math.round(ch), dia: Number.isFinite(di) ? di : Math.round(ch * 7 / 12), oct: o }; if (!tr.chrom && !tr.dia && !tr.oct) tr = null; }
            for (const k of kids(el, "key")) {
              const ch = { mi, rel: atNow(), kind: "key", staff: parseInt(k.getAttribute("number")) || null, tr };
              if (kid(k, "fifths")) { ch.fifths = parseInt(txt(k, "fifths")) || 0; ch.mode = (txt(k, "mode") || "major").toLowerCase(); }
              else { ch.alters = {}; let s = null; for (const x of k.children) { if (x.tagName === "key-step") s = x.textContent.trim(); else if (x.tagName === "key-alter" && s) ch.alters[s] = parseFloat(x.textContent) || 0; } }
              P.changes.push(ch);
            }
            const ti = kid(el, "time");
            if (ti) {
              const sym = ti.getAttribute("symbol"), beats = kids(ti, "beats").map(b => b.textContent.trim()), bt = kids(ti, "beat-type").map(b => b.textContent.trim());
              const ch = { mi, rel: atNow(), kind: "meter" };
              if (kid(ti, "senza-misura") || !beats.length) ch.text = "none";
              else {
                const b0 = beats[0], t0 = bt[0] || "4";
                ch.beats = b0.split("+").reduce((a, x) => a + (parseInt(x) || 0), 0); ch.beatType = parseInt(t0) || 4;
                ch.text = sym === "common" && b0 === "4" && t0 === "4" ? "C" : sym === "cut" && b0 === "2" && t0 === "2" ? "C|" : b0 + "/" + t0;
              }
              P.changes.push(ch);
            }
            for (const c of kids(el, "clef")) {
              if (c.getAttribute("print-object") === "no" && P.changes.some(x => x.kind === "clef")) continue;
              const sign = txt(c, "sign") || "G";
              P.changes.push({ mi, rel: atNow(), kind: "clef", staff: parseInt(c.getAttribute("number")) || 1, sign: sign === "TAB" ? "TAB" : sign, line: parseInt(txt(c, "line")) || (sign === "F" ? 4 : sign === "C" ? 3 : 2), oct: parseInt(txt(c, "clef-octave-change")) || 0, tr });
            }
            break;
          }
          case "backup":
            if (typed) { rawCur = sub(rawCur, dv(durOf(el), F(div * 4))); cur = rawTo(rawCur); }
            else cur = snap(sub(cur, dv(durOf(el), F(div * 4))));
            if (cmp(cur, Z0) < 0) cur = Z0; break;
          case "forward":
            if (typed) { rawCur = add(rawCur, dv(durOf(el), F(div * 4))); cur = rawTo(rawCur); pts.push([rawCur, cur]); }
            else cur = snap(add(cur, dv(durOf(el), F(div * 4))));
            if (cmp(cur, M.hidLen) > 0) M.hidLen = cur; break;
          case "note": {
            const isGrace = !!kid(el, "grace"), isChord = !!kid(el, "chord"), isCue = !!kid(el, "cue");
            const restEl = kid(el, "rest"), pitchEl = kid(el, "pitch"), unp = kid(el, "unpitched");
            const type = txt(el, "type"), dots = kids(el, "dot").length;
            const tmEl = kid(el, "time-modification");
            const tm = tmEl ? { a: num(tmEl, "actual-notes", 1), n: num(tmEl, "normal-notes", 1) } : null;
            const typeVal = TYPE[type] ? dotted(TYPE[type], dots) : null;
            let dur;
            if (isGrace) dur = Z0;
            else if (kid(el, "duration")) dur = dv(durOf(el), F(div * 4));
            else if (typeVal) dur = tm ? mul(typeVal, F(tm.n, tm.a)) : typeVal;
            else dur = F(1, 4);
            /* files with too few divisions round tuplets (a triplet eighth as 85/256 …): use the exact value */
            const rawDur = dur;
            if (typed && typeVal && !isGrace) dur = tm ? mul(typeVal, F(tm.n, tm.a)) : typeVal;
            if (typeVal && !isGrace) { const ex = tm ? mul(typeVal, F(tm.n, tm.a)) : typeVal; const d0 = Math.abs(val(sub(dur, ex))); if (d0 > 0 && d0 <= Math.max(1 / 256, val(ex) * 0.04)) dur = ex; }
            const staff = parseInt(txt(el, "staff")) || 1, voice = txt(el, "voice") || "1";
            let pitch = null;
            if (pitchEl) pitch = transposePitch({ step: txt(pitchEl, "step").toUpperCase() || "C", alter: num(pitchEl, "alter", 0), octave: parseInt(txt(pitchEl, "octave")) || 4 }, tr);
            else if (unp) pitch = { step: (txt(unp, "display-step") || "C").toUpperCase(), alter: 0, octave: parseInt(txt(unp, "display-octave")) || 5, unpitched: true };
            const accEl = kid(el, "accidental");
            const hidden = el.getAttribute("print-object") === "no";
            const pObj = pitch && !isCue && !hidden ? Object.assign(pitch, { shown: !!accEl && accEl.getAttribute("print-object") !== "no", tieStart: false, tieStop: false }) : null;
            for (const t of kids(el, "tie")) { if (!pObj) break; if (t.getAttribute("type") === "start") pObj.tieStart = true; else if (t.getAttribute("type") === "stop") pObj.tieStop = true; }
            if (isChord && last && last.grace === isGrace && (last.cue || last.hidden)) break;
            if (isChord && last && last.grace === isGrace && !last.cue) {
              if (pObj) last.pitches.push(pObj);
              readNotations(el, last, pObj);
              readLyrics(el, last, verseSeen, P);
              const nh = txt(el, "notehead"); if (nh && !last.notehead) last.notehead = nh;
              break;
            }
            const ev = {
              mi, rel: cur, dur, staff, voice, grace: isGrace, slash: isGrace && kid(el, "grace").getAttribute("slash") === "yes",
              cue: isCue, hidden, rest: !!restEl || isCue || hidden || (!pitchEl && !unp), mrest: !!restEl && restEl.getAttribute("measure") === "yes",
              invisible: isCue || el.getAttribute("print-object") === "no", typeVal, tm: tm && tm.a !== tm.n ? tm : null,
              pitches: pObj ? [pObj] : [], decos: [], slurOpen: 0, slurClose: 0, tupStart: false, tupStop: false,
              beam: "", lyrics: {}, notehead: txt(el, "notehead"), graces: [], pre: [], marks: [],
            };
            const b = kids(el, "beam").find(x => (x.getAttribute("number") || "1") === "1");
            if (b) { ev.beam = b.textContent.trim(); P.hasBeams = true; }
            if (!isCue && !hidden) { readNotations(el, ev, pObj); readLyrics(el, ev, verseSeen, P); }
            P.events.push(ev); last = ev;
            if (!isGrace) {
              cur = add(cur, dur);
              if (typed) { rawCur = add(rawCur, rawDur); pts.push([rawCur, cur]); }
              /* a whole-bar rest doesn't say how long the bar is (in a pickup bar it is often a full bar) */
              if (ev.mrest) { if (cmp(cur, M.restLen) > 0) M.restLen = cur; }
              else if (ev.invisible) { if (cmp(cur, M.hidLen) > 0) M.hidLen = cur; }
              else if (cmp(cur, max) > 0) max = cur;
            }
            break;
          }
          case "direction": readDirection(el, P, mi, cur, div); break;
          case "sound": { const t = parseFloat(el.getAttribute("tempo")); if (t > 0) P.dirs.push({ mi, rel: cur, staff: 1, voice: null, items: [{ k: "tempo", bpm: t }] }); break; }
          case "harmony": readHarmony(el, P, mi, cur, div); break;
          case "barline": {
            const loc = el.getAttribute("location") || "right", rep = kid(el, "repeat"), end = kid(el, "ending");
            const style = txt(el, "bar-style");
            if (loc === "left") {
              if (rep && rep.getAttribute("direction") === "forward") M.leftRepeat = true;
              if (end && end.getAttribute("type") === "start") M.endingStart = (end.getAttribute("number") || "1").replace(/\s+/g, "");
            } else if (loc === "right") {
              if (rep && rep.getAttribute("direction") === "backward") { M.rightRepeat = true; M.times = parseInt(rep.getAttribute("times")) || 2; }
              if (style) M.rightStyle = style;
              if (end && /stop|discontinue/.test(end.getAttribute("type") || "")) M.endingStop = true;
              if (end && end.getAttribute("type") === "start" && !M.endingStart) M.endingStart = (end.getAttribute("number") || "1").replace(/\s+/g, "");
            }
            break;
          }
          case "print": if (mi > 0 && (el.getAttribute("new-system") === "yes" || el.getAttribute("new-page") === "yes")) M.newSystem = true; break;
        }
      }
      M.len = max;
      P.measures.push(M);
    });
    return P;
  }

  const ARTIC = { accent: ">", "strong-accent": "marcato", staccato: ".", tenuto: "tenuto", staccatissimo: "wedge", spiccato: "wedge", "breath-mark": "breath", caesura: "caesura", "soft-accent": ">" };
  const TECHN = { "up-bow": "upbow", "down-bow": "downbow", harmonic: "open", "open-string": "open", stopped: "+", "snap-pizzicato": "snap", "thumb-position": "thumb" };
  function readNotations(el, ev, pObj) {
    const addD = d => { if (!ev.decos.includes(d)) ev.decos.push(d); };
    for (const n of kids(el, "notations")) for (const c of n.children) {
      switch (c.tagName) {
        case "tied": if (pObj) { const t = c.getAttribute("type"); if (t === "start" || t === "continue") pObj.tieStart = true; if (t === "stop" || t === "continue") pObj.tieStop = true; } break;
        case "slur": { const t = c.getAttribute("type"); if (t === "start") ev.slurOpen++; else if (t === "stop") ev.slurClose++; break; }
        case "tuplet": { const t = c.getAttribute("type"); if (t === "start") ev.tupStart = true; else if (t === "stop") ev.tupStop = true; break; }
        case "glissando": case "slide": { const t = c.getAttribute("type"); if (t === "start") addD("glissando("); else if (t === "stop") addD("glissando)"); break; }
        case "fermata": addD(c.getAttribute("type") === "inverted" ? "invertedfermata" : "fermata"); break;
        case "arpeggiate": addD("arpeggio"); break;
        case "articulations": for (const a of c.children) { if (a.tagName === "detached-legato") { addD("tenuto"); addD("."); } else if (ARTIC[a.tagName]) addD(ARTIC[a.tagName]); } break;
        case "ornaments": for (const o of c.children) {
          const t = o.tagName;
          if (t === "trill-mark" || t === "shake") addD("trill");
          else if (t === "wavy-line") { const ty = o.getAttribute("type"); if (ty === "start") addD("trill("); else if (ty === "stop") addD("trill)"); }
          else if (t === "turn" || t === "delayed-turn") addD("turn");
          else if (t === "inverted-turn" || t === "delayed-inverted-turn") addD("invertedturn");
          else if (t === "mordent") addD("lowermordent");
          else if (t === "inverted-mordent") addD("uppermordent");
          else if (t === "tremolo" && (o.getAttribute("type") || "single") === "single") { const v = Math.max(1, Math.min(4, parseInt(o.textContent) || 3)); addD("/".repeat(v)); }
        } break;
        case "technical": for (const t of c.children) {
          if (TECHN[t.tagName]) addD(TECHN[t.tagName]);
          else if (t.tagName === "fingering" && /^[0-5]$/.test(t.textContent.trim())) addD(t.textContent.trim());
        } break;
        case "dynamics": for (const d of c.children) ev.marks.push({ dyn: d.tagName === "other-dynamics" ? d.textContent.trim() : d.tagName }); break;
      }
    }
    if (ev.decos.includes("trill(")) ev.decos = ev.decos.filter(d => d !== "trill");
  }
  function readLyrics(el, ev, seen, P) {
    for (const ly of kids(el, "lyric")) {
      if (ly.getAttribute("print-object") === "no") continue;
      const n = ly.getAttribute("number") || ly.getAttribute("name") || "1";
      if (ev.lyrics[n]) continue;
      const texts = []; let syl = "";
      for (const c of ly.children) {
        if (c.tagName === "text") texts.push(c.textContent);
        else if (c.tagName === "syllabic") syl = c.textContent.trim();
      }
      const ext = kid(ly, "extend"), extType = ext ? (ext.getAttribute("type") || "start") : "";
      if (!texts.length && !ext) continue;
      ev.lyrics[n] = { text: texts.join("\u0001"), syl, extend: !!ext && extType !== "stop", only: !texts.length };
      if (!seen.has(n)) { seen.add(n); P.verses.push(n); }
    }
  }
  function readDirection(el, P, mi, cur, div) {
    const off = kid(el, "offset") ? dv(toF(num(el, "offset", 0)), F(div * 4)) : Z0;
    let rel = add(cur, off); if (cmp(rel, Z0) < 0) rel = Z0;
    const d = { mi, rel, staff: parseInt(txt(el, "staff")) || 1, voice: txt(el, "voice") || null, placement: el.getAttribute("placement") || "", items: [] };
    for (const dt of kids(el, "direction-type")) {
      const words = [];
      for (const c of dt.children) {
        switch (c.tagName) {
          case "dynamics": for (const x of c.children) d.items.push({ k: "dyn", v: x.tagName === "other-dynamics" ? x.textContent.trim() : x.tagName }); break;
          case "wedge": { const t = c.getAttribute("type"); d.items.push({ k: "wedge", type: t, num: c.getAttribute("number") || "1" }); break; }
          case "words": { const t = c.textContent.replace(/\s+/g, " ").trim(); if (t) words.push(t); break; }
          case "metronome": {
            const units = kids(c, "beat-unit");
            if (units.length === 1 && kid(c, "per-minute")) {
              const bpm = parseFloat(txt(c, "per-minute").replace(/[^\d.]/g, ""));
              const u = TYPE[units[0].textContent.trim()]; const dts = kids(c, "beat-unit-dot").length;
              if (u && bpm > 0) d.items.push({ k: "metro", unit: dotted(u, dts), bpm, shown: c.getAttribute("print-object") !== "no" });
            }
            break;
          }
          case "rehearsal": { const t = clean(c.textContent); if (t) d.items.push({ k: "reh", text: t }); break; }
          case "segno": d.items.push({ k: "deco", v: "segno" }); break;
          case "coda": d.items.push({ k: "deco", v: "coda" }); break;
          case "pedal": { const t = c.getAttribute("type"); if (/^(start|stop|change|resume)$/.test(t)) d.items.push({ k: "ped", type: t }); break; }
          case "string-mute": d.items.push({ k: "words", text: c.getAttribute("type") === "off" ? "senza sord." : "con sord." }); break;
        }
      }
      if (words.length) d.items.push({ k: "words", text: words.join(" ") });
    }
    const snd = kid(el, "sound");
    if (snd) {
      const t = parseFloat(snd.getAttribute("tempo")); if (t > 0) d.items.push({ k: "tempo", bpm: t });
      const pz = snd.getAttribute("pizzicato");
      if (pz && !d.items.some(x => x.k === "words" && /pizz|arco/i.test(x.text))) d.items.push({ k: pz === "yes" ? "pizz" : "arco" });
    }
    if (d.items.length) P.dirs.push(d);
  }
  const KIND = { major: "", minor: "m", augmented: "aug", diminished: "dim", dominant: "7", "major-seventh": "maj7", "minor-seventh": "m7", "diminished-seventh": "dim7", "augmented-seventh": "7#5", "half-diminished": "m7b5", "major-minor": "m(maj7)", "major-sixth": "6", "minor-sixth": "m6", "dominant-ninth": "9", "major-ninth": "maj9", "minor-ninth": "m9", "dominant-11th": "11", "major-11th": "maj11", "minor-11th": "m11", "dominant-13th": "13", "major-13th": "maj13", "minor-13th": "m13", "suspended-second": "sus2", "suspended-fourth": "sus4", power: "5", Neapolitan: "", Italian: "", French: "", German: "", pedal: "", Tristan: "" };
  function readHarmony(el, P, mi, cur, div) {
    if (el.getAttribute("print-object") === "no") return;
    const root = kid(el, "root"), kind = kid(el, "kind");
    if (!root || !kind) return;
    const acc = a => a > 0 ? "#".repeat(Math.round(a)) : a < 0 ? "b".repeat(-Math.round(a)) : "";
    const k = kind.textContent.trim();
    let t;
    if (k === "none") t = "N.C.";
    else {
      t = txt(root, "root-step").toUpperCase() + acc(num(root, "root-alter", 0));
      t += kind.hasAttribute("text") ? kind.getAttribute("text") : (KIND[k] != null ? KIND[k] : "");
      for (const dg of kids(el, "degree")) {
        if (dg.getAttribute("print-object") === "no") continue;
        const v = txt(dg, "degree-value"), a = num(dg, "degree-alter", 0), ty = txt(dg, "degree-type");
        if (ty === "add") t += "add" + acc(a) + v; else if (ty === "subtract") t += "no" + v; else t += acc(a) + v;
      }
      const bass = kid(el, "bass");
      if (bass) t += "/" + txt(bass, "bass-step").toUpperCase() + acc(num(bass, "bass-alter", 0));
    }
    const off = kid(el, "offset") ? dv(toF(num(el, "offset", 0)), F(div * 4)) : Z0;
    let rel = add(cur, off); if (cmp(rel, Z0) < 0) rel = Z0;
    P.harm.push({ mi, rel, staff: parseInt(txt(el, "staff")) || 1, text: t.replace(/"/g, "") });
  }

  /* ---- instruments by name, for parts that don't say ---- */
  const NAME_PROG = [[/piccolo/, 72], [/flute|flauto|flöte/, 73], [/recorder/, 74], [/english horn|cor anglais/, 69], [/oboe/, 68], [/bass clarinet|clarinet|klarinette|clarinetto/, 71], [/contrabassoon|bassoon|fagott/, 70], [/soprano sax/, 64], [/alto sax/, 65], [/tenor sax/, 66], [/baritone sax/, 67], [/horn|corno/, 60], [/trumpet|tromba|trompete|cornet/, 56], [/trombone|posaune/, 57], [/tuba/, 58], [/timpani|pauken/, 47], [/harp|arpa|harfe/, 46], [/harpsichord|cembalo/, 6], [/organ|orgel/, 19], [/celesta/, 8], [/glockenspiel/, 9], [/vibraphone/, 11], [/marimba/, 12], [/xylophone/, 13], [/bass guitar|electric bass/, 33], [/electric guitar/, 27], [/guitar|gitarre|chitarra/, 24], [/violoncello|cello/, 42], [/contrabass|double bass|kontrabass|contrabbasso/, 43], [/viola|bratsche/, 41], [/violin|violino|violine|geige/, 40], [/strings/, 48], [/piano|klavier|pianoforte/, 0]];
  const VOCAL = /^(soprano|alto|tenor|bass|baritone|mezzo|voice|choir|chorus|cantus|altus|bassus|s\.?|a\.?|t\.?|b\.?)\b/;

  /* ---- writing ABC ---- */
  const pitchStr = p => { const o = p.octave; return o >= 5 ? p.step.toLowerCase() + "'".repeat(o - 5) : p.step + ",".repeat(Math.max(0, 4 - o)); };
  const ACCSTR = a => a >= 2 ? "^^" : a >= 1.25 ? "^" : a >= 0.75 ? "^" : a >= 0.25 ? "^/" : a <= -2 ? "__" : a <= -0.75 ? "_" : a <= -0.25 ? "_/" : "=";
  const ACCSTATE = a => a >= 2 ? 2 : a >= 0.75 ? 1 : a >= 0.25 ? 0.5 : a <= -2 ? -2 : a <= -0.75 ? -1 : a <= -0.25 ? -0.5 : 0;
  function lenStr(len, L) {
    const q = dv(len, L);
    if (q.n === q.d) return "";
    if (q.d === 1) return String(q.n);
    if (q.n === 1) return q.d === 2 ? "/" : "/" + q.d;
    return q.n + "/" + q.d;
  }
  const quoteText = t => t.replace(/"/g, "\u201D").replace(/[\r\n]+/g, " ");
  const lyricEsc = t => t.replace(/\\/g, "").replace(/%/g, "\\%").replace(/[*_|]/g, "").replace(/-/g, "\\-").replace(/\s+/g, "~").replace(/\u0001/g, "~");

  function convert(root, opt) {
    const warn = new Set();
    const meta = readHeader(root);
    const { parts: plist, groups } = readPartList(root);
    const partEls = kids(root, "part");
    const parts = [];
    partEls.forEach(pe => {
      const id = pe.getAttribute("id");
      const info = plist.find(p => p.id === id) || { id, name: "", abbr: "", program: null };
      const P = readPart(pe, warn); P.info = info; parts.push(P);
    });
    if (!parts.length || !parts.some(p => p.measures.length)) throw new Error("This score has no music in it");
    const NM = Math.max(...parts.map(p => p.measures.length));

    /* meters, in the first part that has them */
    const meterChanges = (parts.find(p => p.changes.some(c => c.kind === "meter")) || parts[0]).changes.filter(c => c.kind === "meter");
    const meterAt = mi => { let m = null; for (const c of meterChanges) { if (c.mi <= mi) m = c; else break; } return m; };
    const meterLen = m => m && m.beats ? F(m.beats, m.beatType) : F(1);
    const mlen = [];
    for (let mi = 0; mi < NM; mi++) {
      let l = Z0; parts.forEach(p => { const m = p.measures[mi]; if (m && cmp(m.len, l) > 0) l = m.len; });
      if (!l.n) parts.forEach(p => { const m = p.measures[mi]; if (m && cmp(m.restLen, l) > 0) l = m.restLen; if (m && cmp(m.hidLen, l) > 0) l = m.hidLen; });
      if (!l.n) l = meterLen(meterAt(mi));
      mlen.push(l);
    }
    const M0 = parts.find(p => p.measures.length === NM) || parts[0];

    /* ---- voices: one per (part, staff, voice), more if a voice overlaps itself ---- */
    const voices = [];
    const staffLanes = new Map();   /* "pi:staff" → [voices] */
    parts.forEach((P, pi) => {
      const clefCh = P.changes.filter(c => c.kind === "clef");
      const tabOnly = s => clefCh.some(c => c.staff === s && c.sign === "TAB" && c.mi === 0);
      const staves = [];
      for (let s = 1; s <= P.staves; s++) if (!(tabOnly(s) && P.staves > 1 && [...Array(P.staves)].some((_, j) => j + 1 !== s && !tabOnly(j + 1)))) staves.push(s);
      const staffMap = s => staves.includes(s) ? s : staves[0];
      /* chords written as separate notes in one voice become chords */
      const groupsBy = new Map();
      P.events.filter(e => !e.grace).forEach(e => {
        e.staff = staffMap(e.staff);
        const k = e.staff + "|" + e.voice; if (!groupsBy.has(k)) groupsBy.set(k, []); groupsBy.get(k).push(e);
      });
      const order = (a, b) => a.mi - b.mi || cmp(a.rel, b.rel);
      staves.forEach(s => {
        const keys = [...groupsBy.keys()].filter(k => +k.split("|")[0] === s).sort((a, b) => { const va = a.split("|")[1], vb = b.split("|")[1]; return (parseInt(va) || 0) - (parseInt(vb) || 0) || va.localeCompare(vb); });
        const lanes = [];
        keys.forEach(k => {
          const evs = groupsBy.get(k).sort(order);
          const mine = [];
          for (const e of evs) {
            let placed = false;
            for (const lane of mine) {
              const lastE = lane.evs[lane.evs.length - 1];
              if (lastE.mi === e.mi && !cmp(lastE.rel, e.rel) && !cmp(lastE.dur, e.dur) && !lastE.rest && !e.rest) { lastE.pitches.push(...e.pitches); lastE.decos.push(...e.decos.filter(d => !lastE.decos.includes(d))); placed = true; break; }
              if (lastE.mi < e.mi || (lastE.mi === e.mi && cmp(add(lastE.rel, lastE.dur), e.rel) <= 0)) { lane.evs.push(e); placed = true; break; }
            }
            if (!placed) mine.push({ evs: [e], voice: k.split("|")[1] });
          }
          lanes.push(...mine);
        });
        if (!lanes.length) lanes.push({ evs: [], voice: "1" });
        const vs = lanes.map((ln, li) => ({ part: pi, staff: s, lane: li, xmlVoice: ln.voice, evs: ln.evs, primary: li === 0, firstOfPart: s === staves[0] && li === 0 }));
        staffLanes.set(pi + ":" + s, vs);
        voices.push(...vs);
      });
      /* grace notes go before the next note of their voice */
      P.events.filter(e => e.grace).forEach(g => {
        const s = staffMap(g.staff), vs = staffLanes.get(pi + ":" + s) || [];
        let best = null;
        for (const v of vs) {
          if (v.xmlVoice !== g.voice && vs.some(x => x.xmlVoice === g.voice)) continue;
          for (const e of v.evs) { if (e.mi > g.mi || (e.mi === g.mi && cmp(e.rel, g.rel) >= 0)) { if (!best || order(e, best) < 0) best = e; break; } }
        }
        if (best && !best.rest) best.graces.push(g);
      });
      P.staffList = staves;
    });
    voices.forEach((v, i) => { v.id = i + 1; });

    /* ---- each voice, bar by bar: its notes, and rests where it is silent ---- */
    voices.forEach(v => {
      v.meas = [];
      let k = 0;
      for (let mi = 0; mi < NM; mi++) {
        const items = [], L = mlen[mi];
        let c = Z0;
        const real = [];
        while (k < v.evs.length && v.evs[k].mi === mi) {
          const e = v.evs[k++];
          if (e.mrest && !e.rel.n) e.dur = L;
          /* hidden material past the end of the bar is dropped */
          if (e.invisible) { if (cmp(e.rel, L) >= 0) continue; if (cmp(add(e.rel, e.dur), L) > 0) e.dur = sub(L, e.rel); if (!e.dur.n) continue; }
          real.push(e);
        }
        const gap = (rel, dur) => { if (dur.n > 0) items.push({ mi, rel, dur, rest: true, invisible: true, synth: true, pitches: [], decos: [], graces: [], pre: [], marks: [], lyrics: {} }); };
        if (!real.length) {
          items.push({ mi, rel: Z0, dur: L, rest: true, invisible: !v.primary, full: true, synth: true, pitches: [], decos: [], graces: [], pre: [], marks: [], lyrics: {} });
        } else {
          for (const e of real) {
            if (cmp(e.rel, c) > 0) gap(c, sub(e.rel, c));
            items.push(e); c = add(e.rel, e.dur);
          }
          if (cmp(c, L) < 0) gap(c, sub(L, c));
          if (real.length === 1 && real[0].rest && !real[0].invisible && (real[0].mrest || (!real[0].rel.n && !cmp(real[0].dur, L)))) real[0].full = true;
        }
        /* neighbouring invisible rests become one */
        const merged = [];
        const plain = it => it.rest && it.invisible && !it.full && !it.marks.length && !it.pre.length && !it.decos.length && !it.slurOpen && !it.slurClose;
        for (const it of items) {
          const pv = merged[merged.length - 1];
          if (pv && plain(pv) && plain(it)) { pv.dur = add(pv.dur, it.dur); pv.tm = null; pv.synth = true; continue; }
          merged.push(it.rest && it.invisible && !it.full ? Object.assign(it, { tm: null }) : it);
        }
        if (merged.length === 1 && merged[0].rest && merged[0].invisible && merged[0].synth && !cmp(merged[0].dur, L)) merged[0].full = true;
        v.meas.push(merged);
      }
    });

    /* ---- placing directions, chord symbols and changes on a voice's notes ---- */
    const lanesFor = (pi, staff) => staffLanes.get(pi + ":" + staff) || staffLanes.get(pi + ":" + parts[pi].staffList[0]) || [];
    function splitAt(v, mi, rel) {
      const items = v.meas[mi]; if (!items) return null;
      if ((rel.n * 128) % rel.d) return null;      /* only where the rest halves stay note values */
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.synth && it.invisible && !it.full && cmp(it.rel, rel) < 0 && cmp(add(it.rel, it.dur), rel) > 0) {
          const b = Object.assign({}, it, { rel, dur: sub(add(it.rel, it.dur), rel), pre: [], marks: [], decos: [], graces: [], lyrics: {} });
          it.dur = sub(rel, it.rel); items.splice(i + 1, 0, b); return b;
        }
        if (it.synth && it.invisible && it.full && cmp(rel, Z0) > 0 && cmp(rel, mlen[mi]) < 0) {
          const b = Object.assign({}, it, { rel, dur: sub(mlen[mi], rel), full: false, pre: [], marks: [], decos: [], graces: [], lyrics: {} });
          it.dur = rel; it.full = false; items.splice(i + 1, 0, b); return b;
        }
      }
      return null;
    }
    /* mode "start": the note at that moment, or the next one; "stop": the note sounding at that moment */
    function locate(lanes, mi, rel, mode, prefVoice) {
      if (!lanes.length) return null;
      const pref = lanes.slice().sort((a, b) => (b.xmlVoice === prefVoice) - (a.xmlVoice === prefVoice));
      if (mode === "start" && cmp(rel, mlen[mi]) >= 0 && mi + 1 < NM) { mi++; rel = Z0; }
      const at = v => (v.meas[mi] || []).find(it => !cmp(it.rel, rel));
      for (const v of pref) { const it = at(v); if (it && !it.synth) return { v, it }; }
      for (const v of pref) { const it = at(v); if (it && !(it.synth && it.invisible)) return { v, it }; }
      if (mode === "start") {
        for (const v of pref) { const it = splitAt(v, mi, rel); if (it) return { v, it }; }
        for (const v of pref) { const it = at(v); if (it) return { v, it }; }
        const v = pref[0], items = v.meas[mi] || [];
        const next = items.find(it => cmp(it.rel, rel) > 0 && !it.synth) || items.find(it => cmp(it.rel, rel) > 0);
        if (next) return { v, it: next };
        const prev = items.filter(it => cmp(it.rel, rel) < 0).pop();
        return prev ? { v, it: prev } : null;
      }
      const v = pref[0], items = v.meas[mi] || [];
      const prev = items.filter(it => cmp(it.rel, rel) <= 0 && !it.synth).pop() || items.filter(it => cmp(it.rel, rel) <= 0).pop();
      return prev ? { v, it: prev } : null;
    }
    function locateIn(v, mi, rel, mode) { return locate([v], mi, rel, mode, null); }

    /* key, meter and clef changes */
    parts.forEach((P, pi) => {
      const pv = voices.filter(v => v.part === pi);
      P.changes.forEach(ch => {
        if (ch.mi === 0 && !ch.rel.n) return;    /* the opening ones go in the voice headers */
        const targets = ch.kind === "clef" ? lanesFor(pi, ch.staff).filter(v => v.staff === ch.staff) : ch.kind === "key" && ch.staff ? pv.filter(v => v.staff === ch.staff) : pv;
        targets.forEach(v => {
          let mi = ch.mi, rel = ch.rel;
          if (cmp(rel, mlen[mi] || Z0) >= 0 && mi + 1 < NM) { mi++; rel = Z0; }
          const hit = !rel.n ? { it: v.meas[mi] && v.meas[mi][0] } : locateIn(v, mi, rel, "start");
          if (hit && hit.it) hit.it.pre.push(ch);
        });
      });
    });

    /* directions */
    const tempos = [];
    let wedgeOpen = {};
    parts.forEach((P, pi) => {
      P.dirs.sort((a, b) => a.mi - b.mi || cmp(a.rel, b.rel));
      P.dirs.forEach(d => {
        const lanes = lanesFor(pi, d.staff);
        const metro = d.items.find(x => x.k === "metro"), tempo = d.items.find(x => x.k === "tempo");
        const words = d.items.filter(x => x.k === "words");
        if (metro || tempo) {
          const t = { mi: d.mi, rel: d.rel, unit: metro ? metro.unit : F(1, 4), bpm: metro ? metro.bpm : tempo.bpm, text: "" };
          if (metro && tempo && Math.abs(tempo.bpm - metro.bpm * val(metro.unit) * 4) > 0.5) { t.unit = F(1, 4); t.bpm = tempo.bpm; }
          const tw = words.find(w => !/^(rit|rall|accel|cresc|dim|a tempo\b)/i.test(w.text) || words.length === 1);
          if (tw && d.placement !== "below") { t.text = tw.text; words.splice(words.indexOf(tw), 1); }
          if (pi === 0 || !tempos.some(x => x.mi === t.mi && !cmp(x.rel, t.rel))) tempos.push(t);
        }
        for (const x of d.items) {
          if (x.k === "metro" || x.k === "tempo") continue;
          if (x.k === "words" && !words.includes(x)) continue;
          if (x.k === "wedge") {
            const key = pi + ":" + d.staff + ":" + x.num;
            if (x.type === "crescendo" || x.type === "diminuendo") {
              const hit = locate(lanes, d.mi, d.rel, "start", d.voice);
              if (hit) { const m = { deco: x.type === "crescendo" ? "<(" : ">(", pair: null }; hit.it.marks.push(m); wedgeOpen[key] = { m, v: hit.v, it: hit.it }; }
            } else if (x.type === "stop" && wedgeOpen[key]) {
              const o = wedgeOpen[key]; delete wedgeOpen[key];
              const hit = locateIn(o.v, d.mi, d.rel, "stop");
              if (hit && hit.it !== o.it) { const m = { deco: o.m.deco === "<(" ? "<)" : ">)" }; hit.it.marks.push(m); o.m.pair = m; }
            }
            continue;
          }
          const hit = locate(lanes, d.mi, d.rel, "start", d.voice);
          if (!hit) continue;
          if (x.k === "dyn") hit.it.marks.push({ dyn: x.v });
          else if (x.k === "words") {
            const t = x.text;
            if (/^pizz\.?$/i.test(t)) hit.it.marks.push({ deco: "pizz" });
            else if (/^arco\.?$/i.test(t)) hit.it.marks.push({ deco: "arco" });
            else hit.it.marks.push({ text: (d.placement === "below" ? "_" : "^") + t });
          }
          else if (x.k === "reh") { const v0 = voices[0], h = locateIn(v0, d.mi, d.rel, "start"); if (h) h.it.pre.push({ kind: "part", text: x.text }); }
          else if (x.k === "deco") hit.it.marks.push({ deco: x.v });
          else if (x.k === "ped") { if (x.type === "stop" || x.type === "change") hit.it.marks.push({ deco: "ped-up" }); if (x.type !== "stop") hit.it.marks.push({ deco: "ped" }); }
          else if (x.k === "pizz" || x.k === "arco") hit.it.marks.push({ deco: x.k });
        }
      });
      /* dynamics written inside the notes' notations */
    });
    Object.values(wedgeOpen).forEach(o => { o.m.dead = true; });
    voices.forEach(v => v.meas.forEach(items => items.forEach(it => it.marks.forEach(m => { if ((m.deco === "<(" || m.deco === ">(") && !m.pair) m.dead = true; }))));

    /* chord symbols */
    parts.forEach((P, pi) => P.harm.forEach(h => {
      const hit = locate(lanesFor(pi, h.staff), h.mi, h.rel, "start", null);
      if (hit) hit.it.marks.unshift({ chord: h.text });
    }));

    /* tempo: the opening one in the header, the rest in the top voice */
    tempos.sort((a, b) => a.mi - b.mi || cmp(a.rel, b.rel));
    let headTempo = null;
    tempos.forEach(t => {
      if (!t.mi && !t.rel.n && !headTempo) { headTempo = t; return; }
      const h = locateIn(voices[0], t.mi, t.rel, "start"); if (h) h.it.pre.push({ kind: "tempo", t });
    });
    const qStr = t => (t.text ? `"${quoteText(t.text)}" ` : "") + (t.bpm ? t.unit.n + "/" + t.unit.d + "=" + Math.round(t.bpm * 100) / 100 : "");

    /* ---- the unit note length: the commonest note value ---- */
    const hist = new Map();
    voices.forEach(v => v.evs.forEach(e => { if (!e.rest && e.typeVal && !e.tm) { const k = e.typeVal.n + "/" + e.typeVal.d; hist.set(k, (hist.get(k) || 0) + 1); } }));
    const cnt = k => hist.get(k) || 0;
    const UL = cnt("1/16") > cnt("1/8") && cnt("1/16") > cnt("1/4") ? F(1, 16) : cnt("1/4") + cnt("1/2") + cnt("1/1") > 2 * (cnt("1/8") + cnt("1/16")) ? F(1, 4) : F(1, 8);

    /* ---- line breaks: the source's systems, or a few bars a line ---- */
    let starts = [];
    const sys = []; for (let mi = 1; mi < NM; mi++) if (parts.some(p => p.measures[mi] && p.measures[mi].newSystem)) sys.push(mi);
    if (sys.length) starts = [0, ...sys];
    else {
      let busiest = 0;
      for (let mi = 0; mi < NM; mi++) { let m = 0; voices.forEach(v => { m = Math.max(m, v.meas[mi].filter(it => !it.synth).length); }); busiest += m; }
      const avg = busiest / Math.max(1, NM);
      const per = avg > 14 ? 2 : avg > 8 ? 3 : avg <= 2 ? 6 : 4;
      for (let mi = 0; mi < NM; mi += per) starts.push(mi);
    }
    const lineOf = []; { let l = -1; for (let mi = 0; mi < NM; mi++) { if (starts.includes(mi)) l++; lineOf.push(l); } }
    const nLines = lineOf[NM - 1] + 1;

    /* ---- bar lines (from the part with the most bars) ---- */
    const closing = mi => {
      const m = M0.measures[mi] || {};
      if (m.rightRepeat) return ":|";
      switch (m.rightStyle) { case "light-light": return "||"; case "light-heavy": return "|]"; case "heavy-light": return "[|"; case "heavy-heavy": return "||"; default: return "|"; }
    };
    const opening = mi => { const m = M0.measures[mi] || {}; return { rep: !!m.leftRepeat, end: m.endingStart }; };
    function barBetween(mi) {
      /* the bar after measure mi, and the start of measure mi+1 */
      const c = closing(mi), o = mi + 1 < NM ? opening(mi + 1) : { rep: false, end: null };
      const brk = mi + 1 < NM && lineOf[mi + 1] !== lineOf[mi];
      const end = o.end ? "[" + o.end : "";
      if (brk) return { tail: c, head: (o.rep ? "|:" : "") + end };
      let b = c;
      if (o.rep) b = c === ":|" ? "::" : "|:";
      return { tail: b + end, head: "" };
    }

    /* ---- the opening key, meter, clef of each voice ---- */
    const firstOf = (P, kind, staff) => P.changes.find(c => c.kind === kind && c.mi === 0 && !c.rel.n && (kind !== "clef" || c.staff === staff) && (kind !== "key" || !c.staff || c.staff === staff));
    voices.forEach(v => {
      const P = parts[v.part];
      const k = firstOf(P, "key", v.staff) || P.changes.find(c => c.kind === "key" && (!c.staff || c.staff === v.staff));
      v.key = keyInfo(k || { fifths: 0, mode: "major" }, k ? k.tr : null);
      const c = firstOf(P, "clef", v.staff) || P.changes.find(c => c.kind === "clef" && c.staff === v.staff);
      const tr = (c && c.tr) || (k && k.tr);
      const trOct = tr && !(tr.chrom % 12) && !(tr.dia % 7) ? tr.oct : tr && tr.oct ? tr.oct : 0;
      /* abcjs keeps an octave clef's shift after the clef changes back, so a staff whose clef changes
         gets plain clefs and its notes at sounding pitch */
      v.plainClefs = P.changes.some(x => x.kind === "clef" && x.staff === v.staff && (x.mi || x.rel.n));
      v.clef = clefOf(c || (v.staff === 2 && P.staves === 2 ? { sign: "F", line: 4, oct: 0 } : null), trOct, v.plainClefs);
      v.trOct = trOct;
      if (P.info.drums || (c && c.sign === "percussion")) v.perc = true;
    });
    const headKey = voices[0].key.name;
    const m0 = meterAt(0);
    /* abcjs reads the header meter as num/den of its first term ("C" and "C|" count as 1) */
    const shortHead = (() => { const m = m0 && /^\s*(\d+)[\d+]*\/(\d+)/.exec(m0.text); return !!m && +m[1] / +m[2] < 1; })();

    /* ---- each voice's text ---- */
    function voiceText(v) {
      const lines = []; for (let i = 0; i < nLines; i++) lines.push({ toks: [], notes: [] });
      let keyAlters = v.key.alters, clefOct = v.clef.oct, prevNote = null;
      const P = parts[v.part];
      /* every real note of the voice, in order, to check ties */
      const allNotes = [];
      v.meas.forEach(items => items.forEach(it => { if (!it.rest) allNotes.push(it); }));
      const nextNote = new Map(); for (let i = 0; i < allNotes.length; i++) nextNote.set(allNotes[i], allNotes[i + 1] || null);
      /* slurs, glissandi and trill lines that close in this voice */
      const balance = (openKey, closeKey) => {
        const st = [];
        allNotes.forEach(it => {
          if (closeKey(it) > 0) { let c = closeKey(it); while (c > 0 && st.length) { st.pop(); c--; it._close = (it._close || 0) + 1; } }
          for (let i = 0; i < openKey(it); i++) st.push(it);
        });
        return st;
      };
      allNotes.forEach(it => { it._close = 0; it._open = 0; });
      {
        const st = [];
        allNotes.forEach(it => {
          let c = it.slurClose || 0; while (c > 0 && st.length) { const o = st.pop(); if (o === it) { it._open--; } else it._close++; c--; }
          for (let i = 0; i < (it.slurOpen || 0); i++) { st.push(it); it._open++; }
        });
        st.forEach(o => { o._open--; });
      }
      for (const [o, c] of [["glissando(", "glissando)"], ["trill(", "trill)"]]) {
        let open = null;
        allNotes.forEach(it => {
          if (it.decos.includes(c)) { if (open && open !== it) open = null; else it.decos = it.decos.filter(d => d !== c); }
          if (it.decos.includes(o)) { if (open) open.decos = open.decos.filter(d => d !== o); open = it; }
        });
        if (open) open.decos = open.decos.filter(d => d !== o);
      }
      const beatLen = m => { if (!m || !m.beats) return F(1, 4); if (m.beatType === 8 && m.beats % 3 === 0 && m.beats > 3) return F(3, 8); if (m.beatType === 16 && m.beats % 3 === 0 && m.beats > 3) return F(3, 16); if (m.beatType === 8) return F(1, 4); return F(1, m.beatType >= 4 ? m.beatType : 4); };
      for (let mi = 0; mi < NM; mi++) {
        const ln = lines[lineOf[mi]], items = v.meas[mi], L = mlen[mi];
        const state = {};
        const beat = beatLen(meterAt(mi));
        /* tuplets */
        let tup = null;
        items.forEach(it => {
          if (it.synth || !it.tm) { tup = null; return; }
          /* abcjs writes tuplets of up to 9: a 12:8 is written 3:2 over 12 notes */
          let pa = it.tm.a, pn = it.tm.n;
          if (pa > 9 || pn > 9) { const g = gcd(pa, pn); pa /= g; pn /= g; }
          const r = pa + ":" + pn;
          if (!tup || tup.r !== r || it.tupStart && tup.items.length) {
            const ok = pa >= 2 && pa <= 9 && pn >= 1 && pn <= 9 && Number.isInteger(pa) && Number.isInteger(pn);
            tup = { r, pa, pn, items: [], acc: Z0, span: null, ok, first: it };
            const base = it.typeVal || mul(it.dur, F(it.tm.a, it.tm.n));
            tup.span = mul(F(it.tm.a), base);
            it.tupHead = tup;
          }
          tup.items.push(it);
          it.tupIn = tup;
          tup.acc = add(tup.acc, mul(it.dur, F(it.tm.a, it.tm.n)));
          if (it.tupStop || cmp(tup.acc, tup.span) >= 0) tup = null;
        });
        /* every bar must add up exactly, or abcjs drifts: a stretch it can't write as note values
           (a 17:16 group, a hand-typed odd length) is rounded to 1/256 of a whole note and tied */
        /* abcjs reads at most 9 notes after "(p:q:": a longer group is written as several, p notes each */
        const chunkTuplets = () => items.forEach(it => {
          const t = it.tupHead; if (!t || !t.ok || t.items.length <= 9) return;
          const all = t.items, n = t.pa <= 9 ? t.pa : 9;
          for (let k = 0; k < all.length; k += n) {
            const c = { ...t, items: all.slice(k, k + n) };
            c.items.forEach(x => { x.tupIn = c; x.tupHead = null; });
            c.items[0].tupHead = c;
          }
        });
        chunkTuplets();
        const uneven = t => t.items.length === t.pa && t.items.some(x => cmp(x.dur, t.items[0].dur));
        items.forEach(it => { const t = it.tupHead; if (t && t.ok && (t.items.some(x => !repLen(mul(x.dur, F(t.pa, t.pn)), x.rest)) || uneven(t) && t.pa * 2 > 9)) t.ok = false; });
        {
          const G = 64, onGrid = x => (x.n * G) % x.d === 0, rnd = x => F(Math.round(val(x) * G), G);
          const bad = it => !it.full && !(it.tupIn && it.tupIn.ok) && !repLen(it.dur, it.rest);
          let i = 0;
          /* first, irregular groups written without tuplet marks (9 notes in the time of 8 …):
             when each note's written value over its length is the same small ratio, it is a tuplet */
          for (let k = 0; k < items.length;) {
            const it = items[k];
            const ratio = x => (x.typeVal && x.dur.n && !x.synth) ? dv(x.typeVal, x.dur) : null;
            const r0 = bad(it) ? ratio(it) : null;
            if (!r0 || r0.n > 9 || r0.d > 9 || r0.n < 2 || !repLen(it.typeVal, it.rest)) { k++; continue; }
            let e = k; while (e + 1 < items.length && bad(items[e + 1]) && ratio(items[e + 1]) && !cmp(ratio(items[e + 1]), r0) && repLen(items[e + 1].typeVal, items[e + 1].rest)) e++;
            const t = { r: r0.n + ":" + r0.d, pa: r0.n, pn: r0.d, items: items.slice(k, e + 1), ok: true };
            t.items.forEach(x => { x.tupIn = t; x.tm = { a: r0.n, n: r0.d }; x.tupHead = null; });
            items[k].tupHead = t;
            k = e + 1;
          }
          chunkTuplets();
          while (i < items.length) {
            if (!bad(items[i])) { i++; continue; }
            let a = i, b = i, changed = true;
            while (changed) {
              changed = false;
              while (a > 0 && !onGrid(items[a].rel)) { a--; changed = true; }
              while (b < items.length - 1 && !onGrid(add(items[b].rel, items[b].dur))) { b++; changed = true; }
              for (let k = a; k <= b; k++) {
                const t = items[k].tupIn;
                if (t && t.ok) { t.ok = false; const ia = items.indexOf(t.items[0]), ib = items.indexOf(t.items[t.items.length - 1]); if (ia >= 0 && ia < a) { a = ia; changed = true; } if (ib > b) { b = ib; changed = true; } }
              }
            }
            let pos = rnd(items[a].rel);
            for (let k = a; k <= b; k++) {
              const it = items[k];
              let end = rnd(add(it.rel, it.dur));
              if (cmp(end, pos) <= 0) { if (it.synth) { it._drop = true; continue; } end = add(pos, F(1, G)); }
              it._wl = sub(end, pos); it._run = true; pos = end;
            }
            i = b + 1;
          }
        }
        let prevBeamable = null;
        items.forEach((it, idx) => {
          /* inline fields before this item */
          for (const ch of it.pre) {
            if (ch.kind === "key") { const ki = keyInfo(ch, ch.tr); keyAlters = ki.alters; ln.toks.push(" [K:" + ki.name + "]"); prevBeamable = null; }
            else if (ch.kind === "meter") { ln.toks.push(" [M:" + ch.text + "]"); prevBeamable = null; }
            else if (ch.kind === "clef") { const c = clefOf(ch, v.trOct, true); clefOct = c.oct; ln.toks.push(" [K:clef=" + c.name + "]"); prevBeamable = null; }
            else if (ch.kind === "tempo") { ln.toks.push(" [Q:" + qStr(ch.t) + "]"); prevBeamable = null; }
            else if (ch.kind === "part") { ln.toks.push(" [P:" + ch.text.replace(/[\]\n]/g, "") + "]"); prevBeamable = null; }
          }
          if (it._drop) return;
          let len = it.full ? L : it.dur;
          let s = "";
          const th = it.tupHead;
          if (th && th.ok) {
            /* abcjs plays a tuplet of p notes as p times its first note: when the notes differ in
               length it must be written with another p (6:4 for 3:2), which abcjs then adds up */
            let pa = th.pa, pn = th.pn;
            const wl = th.items.map(x => mul(x.dur, F(th.pa, th.pn)));
            if (th.items.length === pa && wl.some(w => cmp(w, wl[0]))) { pa *= 2; pn *= 2; }
            s += "(" + pa + ":" + pn + ":" + th.items.length;
          }
          if (it.tupIn && it.tupIn.ok) len = mul(it.dur, F(it.tm.a, it.tm.n));
          if (it._run) len = it._wl;
          s += "(".repeat(Math.max(0, it._open || 0));
          /* grace notes */
          if (it.graces && it.graces.length) {
            s += "{" + (it.graces[0].slash ? "/" : "");
            it.graces.forEach(g => {
              const p = g.pitches.slice().sort((a, b) => midiOf(b) - midiOf(a))[0]; if (!p) return;
              const q = { ...p, octave: p.octave - clefOct };
              s += accFor(q, state, keyAlters, false, v.perc) + pitchStr(q) + lenStr(g.typeVal || F(1, 8), UL);
            });
            s += "}";
          }
          /* chord symbols, text, dynamics, decorations */
          for (const m of it.marks) {
            if (m.chord) s += `"${quoteText(m.chord)}"`;
            else if (m.text) s += `"${quoteText(m.text)}"`;
          }
          const decos = [];
          for (const m of it.marks) {
            if (m.dyn) decos.push(dynDeco(m.dyn));
            else if (m.deco && !m.dead) decos.push("!" + m.deco + "!");
          }
          for (const d of it.decos || []) decos.push(d === "." ? "." : "!" + d + "!");
          if (it.notehead && !it.rest) { const nh = { x: "style=x", cross: "style=x", diamond: "style=harmonic", triangle: "style=triangle", slash: "style=rhythm" }[it.notehead]; if (nh) decos.push("!" + nh + "!"); }
          s += [...new Set(decos)].filter(Boolean).join("");
          /* the note, chord or rest */
          let tieOut = false;
          if (it.rest) s += restStr(it.invisible ? "x" : "z", len, it.full);
          else {
            const nx = nextNote.get(it);
            const ps = it.pitches.slice().sort((a, b) => midiOf(a) - midiOf(b));
            const tiedIn = prevNote && prevNote._tieOut ? new Set(prevNote._tieMidis) : new Set();
            const outs = [];
            const bare = [];
            const body = ps.map(p => {
              const q = { ...p, octave: p.octave - clefOct };
              const contin = tiedIn.has(spell(p));
              let a = accFor(q, state, keyAlters, contin && !p.shown, v.perc, p.shown);
              let t = "";
              /* a tie joins the same written note; an enharmonic tie (A♯ to B♭) is written as two notes */
              if (p.tieStart && nx && nx.pitches.some(x => spell(x) === spell(p) && x.tieStop)) { t = "-"; outs.push(spell(p)); }
              bare.push(pitchStr(q));
              return a + pitchStr(q) + t;
            });
            /* a length that isn't one note value is written as tied notes */
            const pieces = repLen(len, false) ? [len] : splitLen(len);
            const tail = pieces.slice(1).map(pl => (bare.length === 1 ? bare[0] : "[" + bare.join("") + "]") + lenStr(pl, UL));
            if (body.length === 1) {
              s += body[0].replace(/-$/, "") + lenStr(pieces[0], UL);
              if (tail.length) s += "-" + tail.join("-");
              if (outs.length) s += "-";
            } else {
              if (!tail.length) s += "[" + body.join("") + "]" + lenStr(len, UL);
              else s += "[" + body.map(b => b.replace(/-$/, "")).join("") + "]" + lenStr(pieces[0], UL) + "-" + tail.slice(0, -1).map(t => t + "-").join("") + "[" + bare.map((b, i) => b + (body[i].endsWith("-") ? "-" : "")).join("") + "]" + lenStr(pieces[pieces.length - 1], UL);
            }
            it._tieOut = outs.length > 0; it._tieMidis = outs; tieOut = it._tieOut;
            it._tiedIn = !!(prevNote && prevNote._tieOut);
            prevNote = it;
            ln.notes.push(it);
          }
          s += ")".repeat(Math.max(0, it._close || 0));
          /* beams: by the source's beams, or by the beat */
          const beamable = !it.rest && cmp(it.typeVal || len, F(1, 4)) < 0;
          let joined = false;
          if (beamable && prevBeamable && !(it.graces && it.graces.length && false)) {
            if (P.hasBeams) joined = (it.beam === "continue" || it.beam === "end") && (prevBeamable.beam === "begin" || prevBeamable.beam === "continue");
            else joined = Math.floor(val(dv(it.rel, beat)) + 1e-9) === Math.floor(val(dv(prevBeamable.rel, beat)) + 1e-9) && (!it.tupIn || it.tupIn === prevBeamable.tupIn || !it.tupHead);
            if (it.tupHead && th && th.ok && !joined) joined = false;
          }
          ln.toks.push((joined ? "" : " ") + s);
          prevBeamable = beamable ? it : null;
        });
        const b = barBetween(mi);
        if (mi === starts[lineOf[mi]] || mi === 0) {
          const o = opening(mi);
          if (mi === 0 && (o.rep || o.end)) ln.toks.unshift((o.rep ? "|:" : "") + (o.end ? "[" + o.end : ""));
        }
        if (b.tail) ln.toks.push(" " + b.tail);
        if (b.head) lines[lineOf[mi + 1]].toks.push(b.head);
        if (mi === NM - 1 && closing(mi) === "|" && !b.tail) ln.toks.push(" |");
      }
      return lines;
    }
    /* a rest abcjs can draw: one note value (dotted or not), or several */
    function restStr(ch, len, full) {
      /* a whole-bar rest is one rest when abcjs can draw it (it draws a full bar as a whole rest) */
      /* abcjs turns a rest of exactly one whole note into a rest as long as the header's bar (when that
         bar is shorter), even after a later time signature: write such a rest as two half rests */
      const whole = x => ch === "z" && shortHead && !cmp(x, F(1));
      if (whole(len)) return ch + lenStr(F(1, 2), UL) + " " + ch + lenStr(F(1, 2), UL);
      if (dyadic(len) && len.d <= 64 && (full || true)) return ch + lenStr(len, UL);
      const out = []; let rem = len;
      for (let i = 0; i < 12 && rem.n > 0; i++) {
        let p = F(4); while (cmp(p, rem) > 0 && p.d < 64) p = mul(p, F(1, 2));
        if (cmp(p, rem) > 0) break;
        let piece = p; const d1 = mul(p, F(3, 2)), d2 = mul(p, F(7, 4));
        if (cmp(d2, rem) <= 0) piece = d2; else if (cmp(d1, rem) <= 0) piece = d1;
        if (whole(piece)) piece = F(1, 2);
        out.push(ch + lenStr(piece, UL)); rem = sub(rem, piece);
      }
      if (rem.n > 0) out.push(ch + lenStr(rem, UL));
      return out.join(" ");
    }
    function dyadic(len) { if (len.d & (len.d - 1)) return false; return [1, 3, 7, 15].includes(len.n) || (len.n & (len.n - 1)) === 0 && len.n <= 4 * len.d; }
    /* one note value (dotted up to three times) — or, for a rest, anything that splits into note values */
    function repLen(len, isRest) { if (!len.n || (len.d & (len.d - 1)) || len.d > 64) return false; if (isRest) return true; return dyadic(len) && cmp(len, F(4)) <= 0; }
    function splitLen(len) {
      const out = []; let rem = len;
      for (let i = 0; i < 16 && rem.n > 0; i++) {
        let p = F(2); while (cmp(p, rem) > 0 && p.d < 64) p = mul(p, F(1, 2));
        if (cmp(p, rem) > 0) break;
        let piece = p; const d1 = mul(p, F(3, 2)), d2 = mul(p, F(7, 4));
        if (cmp(d2, rem) <= 0) piece = d2; else if (cmp(d1, rem) <= 0) piece = d1;
        out.push(piece); rem = sub(rem, piece);
      }
      if (rem.n > 0) out.push(rem);
      return out;
    }
    function spell(p) { return p.step + p.octave + "/" + (p.alter || 0); }
    function accFor(q, state, keyAlters, continuation, perc, shown) {
      if (perc) return "";
      const k = q.step + q.octave;
      const curA = k in state ? state[k] : (keyAlters[q.step] || 0);
      const want = ACCSTATE(q.alter);
      if (continuation) return "";
      if (want !== curA || shown) { state[k] = want; return ACCSTR(q.alter); }
      return "";
    }
    function dynDeco(d) {
      const ok = ["p", "pp", "ppp", "pppp", "f", "ff", "fff", "ffff", "mf", "mp", "sfz"];
      if (ok.includes(d)) return "!" + d + "!";
      if (/^p{5,}$/.test(d)) return "!pppp!";
      if (/^f{5,}$/.test(d)) return "!ffff!";
      if (/^(sf|sffz|fz|rfz|rf|sfzp|sfffz|sfz)$/.test(d)) return "!sfz!";
      return d ? `"_${quoteText(d)}"` : "";
    }

    /* ---- lyrics of a line ---- */
    function lyricLines(v, line) {
      const verses = parts[v.part].verses.filter(n => v.evs.some(e => e.lyrics[n]));
      if (!verses.length) return [];
      const out = [];
      const melisma = {};
      verses.forEach(n => {
        const toks = [];
        let any = false;
        line.notes.forEach(it => {
          if (it._tiedIn) return;
          const l = it.lyrics && it.lyrics[n];
          if (l && !l.only) {
            any = true;
            let t = lyricEsc(l.text) || "*";
            if (l.syl === "begin" || l.syl === "middle") t += "-";
            toks.push(t);
            melisma[n] = l.extend;
          } else if (l && l.only) { toks.push("_"); melisma[n] = l.extend; any = true; }
          else if (melisma[n]) toks.push("_");
          else toks.push("*");
        });
        while (toks.length && toks[toks.length - 1] === "*") toks.pop();
        out.push(any ? toks.join(" ").replace(/- /g, "- ") : "*");
      });
      while (out.length && out[out.length - 1] === "*") out.pop();
      return out;
    }

    /* ---- the header ---- */
    let abc = "X:1\n";
    const titles = meta.titles.length ? meta.titles : [opt.fileName || "Imported score"];
    titles.slice(0, 2).forEach(t => { abc += "T:" + t + "\n"; });
    meta.composer.forEach(c => { abc += "C:" + c + "\n"; });
    meta.lyricist.forEach(c => { abc += "C:Words: " + c + "\n"; });
    meta.arranger.forEach(c => { abc += "C:arr. " + c + "\n"; });
    abc += "M:" + (m0 ? m0.text : "4/4") + "\n";
    abc += "L:" + UL.n + "/" + UL.d + "\n";
    if (headTempo) abc += "Q:" + qStr(headTempo) + "\n";
    /* %%score: brackets and braces around parts, a brace around each part's staves */
    if (voices.length > 1) {
      const partStr = pi => {
        const P = parts[pi];
        const st = P.staffList.map(s => { const vs = staffLanes.get(pi + ":" + s); return vs.length > 1 ? "(" + vs.map(x => x.id).join(" ") + ")" : String(vs[0].id); });
        return st.length > 1 ? "{" + st.join(" | ") + "}" : st[0];
      };
      const ids = parts.map(P => P.info.id);
      const used = new Set();
      const gs = groups.filter(g => (g.symbol === "bracket" || g.symbol === "square" || g.symbol === "brace") && g.parts.length)
        .map(g => ({ g, from: ids.indexOf(g.parts[0]), to: ids.indexOf(g.parts[g.parts.length - 1]) }))
        .filter(x => x.from >= 0 && x.to >= x.from).sort((a, b) => a.from - b.from || b.to - a.to);
      const outer = []; gs.forEach(x => { if (!outer.some(o => x.from <= o.to && x.to >= o.from)) outer.push(x); });
      const segs = []; let pi = 0;
      while (pi < parts.length) {
        const g = outer.find(x => x.from === pi);
        if (g) {
          const inner = []; for (let j = g.from; j <= g.to; j++) inner.push(partStr(j));
          const multi = inner.some(x => x.startsWith("{"));
          const [o, c] = g.g.symbol === "brace" && !multi ? ["{", "}"] : ["[", "]"];
          segs.push(o + " " + inner.join(g.g.barline ? " | " : " ") + " " + c);
          pi = g.to + 1;
        } else { segs.push(partStr(pi)); pi++; }
      }
      abc += "%%score " + segs.join(" ") + "\n";
    }
    abc += "K:" + headKey + "\n";
    const progFor = P => {
      if (P.info.program != null && !P.info.drums) return P.info.program;
      if (P.info.drums) return null;
      const nm = (P.info.inst + " " + P.info.name).toLowerCase();
      if (VOCAL.test(P.info.name.toLowerCase()) && P.verses.length) return 52;
      const hit = NAME_PROG.find(([rx]) => rx.test(nm));
      return hit ? hit[1] : null;
    };
    const esc2 = t => t.replace(/"/g, "'");
    voices.forEach(v => {
      const P = parts[v.part];
      let line = "V:" + v.id + " clef=" + (v.perc ? "perc" : v.clef.name);
      if (v.firstOfPart && P.info.name) line += ` nm="${esc2(P.info.name)}"`;
      if (v.firstOfPart && P.info.abbr) line += ` snm="${esc2(P.info.abbr)}"`;
      abc += line + "\n";
      if (v.firstOfPart) { const pr = progFor(P); if (pr != null) abc += "%%MIDI program " + pr + "\n"; }
    });
    /* ---- the voices ---- */
    voices.forEach(v => {
      const lines = voiceText(v);
      abc += "V:" + v.id + "\n";
      const sameSig = JSON.stringify(v.key.alters) === JSON.stringify(voices[0].key.alters);
      const lead = v.key.name !== headKey && !sameSig ? "[K:" + v.key.name + "] " : "";
      lines.forEach((ln, i) => {
        let t = ln.toks.join("").replace(/\s+/g, " ").trim();
        if (i === 0 && lead) t = lead + t;
        abc += t + "\n";
        lyricLines(v, ln).forEach(w => { abc += "w: " + w + "\n"; });
      });
    });
    if (parts.some(P => P.info.drums)) warn.add("Percussion parts are shown on a percussion staff; codeABC plays them on the part's instrument.");
    if (parts.some(P => P.changes.some(c => c.tr && (c.tr.chrom % 12 || c.tr.dia % 7)))) warn.add("Transposing instruments are written at concert pitch.");
    return { abc, info: [...warn].join("\n") };
  }
  return { convert, decode, parseXML };
})();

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
    if (f.method === 0) return data.slice();
    if (typeof DecompressionStream === "undefined") throw new Error("This browser can't open compressed .mxl files — export uncompressed MusicXML instead");
    const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(ds).arrayBuffer());
  }
  let root = null;
  const cont = await read("META-INF/container.xml");
  if (cont) { const m = new TextDecoder().decode(cont).match(/full-path="([^"]+)"/); if (m) root = m[1]; }
  if (!root || !files[root]) root = Object.keys(files).find(n => /\.(xml|musicxml)$/i.test(n) && !/^META-INF/.test(n));
  if (!root) throw new Error("no score inside the .mxl file");
  return await read(root);
}
/* the text of a MusicXML file, from an .mxl archive or a plain file in any encoding */
async function musicXMLText(input) {
  if (typeof input === "string") return input;
  const u8 = new Uint8Array(input);
  const bytes = (u8[0] === 0x50 && u8[1] === 0x4b) ? await unzipMXL(input) : u8;
  return IMP.decode(bytes);
}
async function fromMusicXML(input, loadScript, opt) {
  opt = opt || {};
  const text = await musicXMLText(input);
  let root;
  try { root = IMP.parseXML(text); }
  catch (e) { throw e; }
  try {
    const r = IMP.convert(root, opt);
    return { abc: r.abc, info: r.info };
  } catch (e) {
    /* the older converter, as a fallback */
    console.warn("codeABC MusicXML import:", e);
    if (!loadScript) throw e;
    if (!window.jQuery) await loadScript("vendor/jquery.min.js");
    if (typeof window.vertaal !== "function") await loadScript("vendor/xml2abc.min.js");
    const doc = window.jQuery.parseXML(text.replace(/^\uFEFF/, "").replace(/^\s*<\?xml[^>]*\?>/, "").replace(/<!DOCTYPE[^>]*>/i, ""));
    const [abc, info] = window.vertaal(doc, { u: 0, b: 4, n: 0, c: 0, v: 0, d: 8, m: 1, x: 1, t: 0, p: "" });
    if (!abc || !/^X:/m.test(abc)) throw new Error(info || "The score couldn't be converted");
    const tidy = abc.split("\n").filter(l => !/^%%(scale|pagewidth|pageheight|leftmargin|rightmargin|topmargin|botmargin)\b/.test(l) && !/^I:linebreak\b/.test(l))
      .map(l => l.replace(/\s*%\d+\s*$/, "").replace(/\[I:staff\s*[+-]?\d+\]\s*/g, "").replace(/\$/g, ""))
      .join("\n").replace(/\n{3,}/g, "\n\n");
    return { abc: tidy.trim() + "\n", info };
  }
}
window.CodeABCMusicXML = { toMusicXML, fromMusicXML, musicXMLText };
})();
