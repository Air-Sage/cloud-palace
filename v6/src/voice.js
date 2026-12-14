// Spoken lines. Every line a character says has a recorded clip in play/voice/ (即梦 Seed TTS 3.0, one voice per
// character, chosen in voice/cast.json; made by voice/gen.mjs). voice/index.json maps speaker → text → [file, seconds].
// A greeting is a short exchange: you speak first, they answer. Lines without a clip are shown as subtitles only.
// The voices are AI-generated and labelled as such on the start screen; see notice() below.

export const ME = '你';
// what you say (by the other character's kind); the generator reads these too, so a change here needs a new clip
export const PLAYER = {
  greet: { fairy: '仙子有礼。', elder: '老人家安好。', general: '将军辛苦了。', child: '小仙童，你好呀。', scholar: '先生好雅兴。', sword: '道友请了。' },
  again: '又见面了。',
  ask: '可愿与我同行？',
  tour: '带我去看看八景吧。',
  stop: '先停一停吧。',
  bye: '多谢一路相伴。',
};
// what the fairy who holds your hand says on a tour
export const TOUR_LINES = { start: '随我来——从这里走，八景都看得到。', stop: '好，就停在这里。', done: '八景看遍了。还想去哪里，你来引路。' };
export const landmarkLine = L => `${L.name}。${L.line}`;

// Plays one exchange at a time: each line's subtitle appears when its clip starts, the next line follows when it ends.
// A new exchange cuts the one in progress. `where(who)` gives {pan, gain} for a speaker (their place on screen, distance).
export class Voice {
  constructor({ show, where, duck } = {}) {
    this.show = show; this.where = where || (() => null); this.duck = duck || (() => {});
    this.ctx = null; this.out = null; this.index = null; this.bufs = new Map(); this.src = null; this.run = 0; this.busy = false; this.on = true;
    this.base = new URL('../voice/', import.meta.url);
    this.ready = fetch(new URL('index.json', this.base)).then(r => r.ok ? r.json() : {}).catch(() => ({})).then(j => (this.index = j));
  }
  attach(ctx) { if (this.ctx || !ctx) return; this.ctx = ctx; this.out = ctx.createGain(); this.out.gain.value = 1; this.out.connect(ctx.destination); }
  clip(who, txt) { return this.index?.[who]?.[txt] || null; }
  length(who, txt) { const c = this.clip(who, txt); return c ? c[1] : 0; }
  load(file) {
    if (!this.bufs.has(file)) this.bufs.set(file, fetch(new URL(file, this.base)).then(r => r.arrayBuffer()).then(b => this.ctx.decodeAudioData(b)).catch(() => null));
    return this.bufs.get(file);
  }
  // seq: [[who, text, subtitleSeconds?], …]
  async talk(seq) {
    const id = ++this.run; this.stop(); this.busy = true; let heard = false;
    await this.ready;
    for (const [who, txt, dur = 5] of seq) {
      if (id !== this.run) return;
      const c = this.on && this.ctx && this.clip(who, txt), buf = c ? await Promise.race([this.load(c[0]), new Promise(r => setTimeout(r, 2500))]) : null;
      if (id !== this.run) return;
      if (buf) {
        const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null, w = who === ME ? null : this.where(who);
        g.gain.value = w ? w.gain : 1; if (p) { p.pan.value = w ? w.pan : 0; s.connect(p); p.connect(g); } else s.connect(g); g.connect(this.out);
        s.buffer = buf; this.src = s; this.show(who, txt, buf.duration + 1.2); this.duck(true); this.speech = { who, txt, buffer: buf, at: this.ctx.currentTime }; s.start(this.speech.at);
        await new Promise(r => { s.onended = r; });
        if (this.src === s) {this.src = null; this.speech = null;} heard = true;
      } else {
        // no clip (or sound not started): subtitle only, for about the time it takes to read
        this.show(who, txt, dur); await new Promise(r => setTimeout(r, Math.min(dur, 0.6 + txt.length * 0.16) * 1000));
      }
      if (id !== this.run) return;
      await new Promise(r => setTimeout(r, 280));
    }
    if (heard && !this.noticed && id === this.run) await this.notice(id);
    if (id === this.run) { this.busy = false; this.duck(false); }
  }
  // 即梦 ends every clip with the same spoken "AI 生成" notice. It is cut from the lines (voice/gen.mjs) and the voices are
  // labelled on the start screen instead; the notice itself is played once per session, after the first exchange that was heard.
  async notice(id) {
    const buf = await Promise.race([this.load('notice.m4a'), new Promise(r => setTimeout(r, 2500))]);
    if (!buf || id !== this.run) return;
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.connect(this.out); this.src = s; this.show('', '角色配音由 AI 生成', buf.duration + 0.8);
    await new Promise(r => { setTimeout(r, 250); }); if (id !== this.run) return; s.start(); await new Promise(r => { s.onended = r; }); if (this.src === s) this.src = null;
    this.noticed = true;      // only once it was heard to the end; cut short, it plays again after the next exchange
  }
  stop() { this.speech = null; if (this.src) { try { this.src.onended = null; this.src.stop(); } catch {} this.src = null; } }
  toggle() { this.on = !this.on; if (!this.on) { this.run++; this.stop(); this.busy = false; this.duck(false); } return this.on; }
}
