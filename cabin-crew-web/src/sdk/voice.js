// Fortal Game SDK · client/voice.js
// Options (new Voice(game, opts)): range 'falloff' (default: full volume to refDistance, then fading, heard to
// hearRange) or 'radius' (a firm talkRange m, shoutRange m while game.remotes' r.shout is set: a cupped hand).
// Admin voice (game.adminMode / game.adminTalk / players' admin flag) plays flat, to whom the admin picked.
// Proximity voice chat: an open mic (M / the menus mute it), heard from where each player stands.
//
// - Audio goes browser to browser (WebRTC, one connection per other player); the room server only passes the
//   connection offers along ('rtc' messages). Fine for playtest-sized rooms; a relay (SFU) would be the next step.
// - Who calls whom: whoever joins calls everyone already in the room; the others wait for the call.
// - Each voice plays from its avatar (three.js PositionalAudio at head height): louder close up, panned left / right,
//   silent past opts.hearRange or when they're in another linked scene (realm). The camera man talks and listens too.
// - The name tag turns green while someone talks.
// - MR is push-to-talk: hold the left trigger (hands: pinch with the left hand); see setTalk. The camera man only
//   listens (asking for the mic as the AR session starts crashed Variant's iOS viewer).
import * as THREE from 'three';

const ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }];
const SPEAKING = 0.02; // RMS level that counts as talking (name tag goes green)

export class Voice {
  constructor(game, opts = {}) {
    this.game = game;
    this.opts = { range: 'falloff', refDistance: 2, hearRange: 30, talkRange: 2, shoutRange: 6, pttLabel: 'hold L trigger', ...opts };
    this.peers = new Map(); // player id -> { pc, sender, initiator, audio, el, analyser, pending, speaking }
    this.muted = false;
    this.ptt = false; // push-to-talk (MR): the mic is live only while talking
    this.talking = false;
    this.noMic = false; // listen only (the camera man)
    this.mic = null; // the microphone track (null until allowed, or if denied / missing)
    this.listener = null;
    this.state = 'off'; // off | asking | on | denied | none
    this.selfTalking = false; // our own voice is going out right now (the HUD's talking indicator)
    this.deviceId = ''; // the chosen microphone ('' = the system default; the lobby's Microphone list)
  }

  /** The microphone itself (the chosen one, else the default if that one's gone). */
  async micStream() {
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    if (this.deviceId) {
      try { return await navigator.mediaDevices.getUserMedia({ audio: { ...audio, deviceId: { exact: this.deviceId } } }); } catch (e) { console.warn('voice: that microphone is gone, using the default', e); }
    }
    return navigator.mediaDevices.getUserMedia({ audio });
  }

  /** The microphones there are ([{ id, name }]; names only once the mic has been allowed). */
  async devices() {
    const all = await navigator.mediaDevices?.enumerateDevices?.().catch(() => []) ?? [];
    return all.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications').map((d, i) => ({ id: d.deviceId === 'default' ? '' : d.deviceId, name: d.label || `Microphone ${i + 1}` }));
  }

  /** Switch to another microphone (now if we're live: everyone we talk to gets the new one). */
  async setDevice(id) {
    this.deviceId = id ?? '';
    if (!this.mic) return;
    const stream = await this.micStream().catch(() => null);
    const track = stream?.getAudioTracks()[0];
    if (!track) return;
    this.mic.stop();
    this.mic = track;
    this.meter = null; // (re-made on the new track)
    this.apply();
    for (const p of this.peers.values()) p.sender?.replaceTrack(this.mic).catch(() => {});
    this.onChange?.();
  }


  /** Ask for the microphone (from a click, before MR / AR starts). Doesn't wait: playing goes on meanwhile. */
  prepare() {
    if (this.micAsk) return this.micAsk;
    if (this.noMic) { this.state = 'listen'; this.onChange?.(); return Promise.resolve(null); }
    if (!navigator.mediaDevices?.getUserMedia) { this.state = 'none'; this.onChange?.(); return Promise.resolve(null); }
    this.state = 'asking';
    this.onChange?.();
    this.micAsk = this.micStream()
      .then((stream) => {
        this.mic = stream.getAudioTracks()[0] ?? null;
        this.state = this.mic ? 'on' : 'none';
        this.apply();
        for (const p of this.peers.values()) p.sender?.replaceTrack(this.mic).catch(() => {});
        return this.mic;
      })
      .catch((e) => { console.warn('voice: no microphone', e); this.state = 'denied'; return null; })
      .finally(() => this.onChange?.());
    return this.micAsk;
  }

  /** The ears: on the camera (MR / AR move it with your head). */
  ensureListener() {
    if (this.listener) return;
    this.listener = new THREE.AudioListener();
    this.game.camera.add(this.listener);
    const resume = () => this.listener.context.state !== 'running' && this.listener.context.resume().catch(() => {});
    resume();
    for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, resume, { passive: true });
    this.game.renderer.xr.addEventListener('sessionstart', resume);
  }

  setMuted(on) {
    this.muted = on;
    this.apply();
    this.onChange?.();
  }

  /** Push-to-talk (MR): `held` = the talk button this frame; turns push-to-talk on. */
  setTalk(held) {
    if (!this.ptt) { this.ptt = true; this.apply(); this.onChange?.(); }
    if (held === this.talking) return;
    this.talking = held;
    this.apply();
    this.onChange?.();
  }

  /** Back to an open mic (left MR). */
  openMic() {
    this.ptt = false;
    this.talking = false;
    this.apply();
    this.onChange?.();
  }

  apply() {
    if (this.mic) this.mic.enabled = !this.muted && (!this.ptt || this.talking);
  }

  toggleMute() { this.setMuted(!this.muted); }

  /** Our welcome: call everyone already here (after a reconnect too: the old calls are gone). */
  onWelcome(players) {
    this.ensureListener();
    this.prepare();
    for (const id of [...this.peers.keys()]) this.close(id);
    for (const p of players) this.open(p.id, true);
  }

  /** Someone joined (or came back): they call us. */
  onJoin(id) {
    this.close(id);
  }

  onLeave(id) {
    this.close(id);
  }

  /** A connection offer / answer / network candidate from another player, passed along by the server. */
  async onSignal(from, d) {
    if (!d) return;
    let p = this.peers.get(from);
    if (d.sdp?.type === 'offer') {
      if (p) this.close(from); // a fresh call replaces the old one
      p = this.open(from, false);
    }
    if (!p) return;
    try {
      if (d.sdp) {
        await p.pc.setRemoteDescription(d.sdp);
        for (const c of p.pending.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
        if (d.sdp.type === 'offer') {
          const tr = p.pc.getTransceivers().find((t) => t.receiver.track?.kind === 'audio');
          if (tr) {
            tr.direction = 'sendrecv';
            p.sender = tr.sender;
            if (this.mic) await tr.sender.replaceTrack(this.mic).catch(() => {});
          }
          await p.pc.setLocalDescription(await p.pc.createAnswer());
          this.send(from, { sdp: p.pc.localDescription });
        }
      } else if (d.ice) {
        if (p.pc.remoteDescription) await p.pc.addIceCandidate(d.ice).catch(() => {});
        else p.pending.push(d.ice);
      }
    } catch (e) {
      console.warn('voice: signalling failed', from, e);
    }
  }

  send(to, d) {
    this.game.send({ t: 'rtc', to, d });
  }

  open(id, initiator) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    // the caller makes the audio channel; the one called uses the caller's (onSignal), so both talk on the same one
    const sender = initiator ? pc.addTransceiver('audio', { direction: 'sendrecv' }).sender : null;
    if (sender && this.mic) sender.replaceTrack(this.mic).catch(() => {});
    const p = { pc, sender, initiator, pending: [], speaking: false };
    this.peers.set(id, p);
    pc.onicecandidate = (e) => { if (e.candidate) this.send(id, { ice: e.candidate.toJSON() }); };
    pc.ontrack = (e) => this.play(id, p, e.streams[0] ?? new MediaStream([e.track]));
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' && p.initiator && this.peers.get(id) === p) { // try again, a little later
        setTimeout(() => { if (this.peers.get(id) === p) { this.close(id); this.open(id, true); } }, 3000);
      }
    };
    if (initiator) {
      pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => this.send(id, { sdp: pc.localDescription }))
        .catch((e) => console.warn('voice: offer failed', e));
    }
    return p;
  }

  /** Their voice, from their avatar's head. */
  play(id, p, stream) {
    this.ensureListener();
    const r = this.game.remotes.get(id);
    if (!r || p.audio) return;
    // Chrome only feeds a remote WebRTC stream into Web Audio while a media element plays it (muted: the sound
    // itself comes through the positional audio)
    p.el = Object.assign(document.createElement('audio'), { muted: true, autoplay: true });
    p.el.srcObject = stream;
    p.el.play?.().catch(() => {});
    // admin mode (src/admin.js): the admin's voice, and every voice the admin hears, is plain (not from a place)
    if (this.game.adminMode || this.game.players.get(id)?.admin) {
      const audio = new THREE.Audio(this.listener);
      audio.setMediaStreamSource(stream);
      audio.setVolume(0);
      p.audio = audio;
      p.flat = true;
      p.analyser = this.listener.context.createAnalyser();
      p.analyser.fftSize = 512;
      audio.source.connect(p.analyser);
      p.levels = new Float32Array(p.analyser.fftSize);
      return;
    }
    const audio = new THREE.PositionalAudio(this.listener);
    audio.setMediaStreamSource(stream);
    if (this.opts.range === 'radius') { // (a firm radius: full volume close up, silent at its edge)
      audio.setDistanceModel('linear');
      audio.setRefDistance(this.opts.talkRange * 0.5);
      audio.setMaxDistance(this.opts.talkRange);
    } else {
      audio.setDistanceModel('inverse');
      audio.setRefDistance(this.opts.refDistance);
    }
    audio.setRolloffFactor(1);
    audio.position.y = r.avatar.spectator ? 1.5 : 1.6;
    r.avatar.root.add(audio);
    p.audio = audio;
    p.analyser = this.listener.context.createAnalyser();
    p.analyser.fftSize = 512;
    audio.source.connect(p.analyser);
    p.levels = new Float32Array(p.analyser.fftSize);
  }

  close(id) {
    const p = this.peers.get(id);
    if (!p) return;
    this.peers.delete(id);
    try { p.pc.close(); } catch {}
    try { p.audio?.disconnect?.(); } catch {}
    p.audio?.removeFromParent();
    if (p.el) p.el.srcObject = null;
    this.tint(id, false);
  }

  /** Our own mic's level (0 while it's off / muted / not pressed): a meter on the track, made once the ears exist. */
  selfLevel() {
    if (!this.mic || !this.mic.enabled || this.mic.readyState !== 'live') return 0;
    if (!this.meter && this.listener) {
      const ctx = this.listener.context, analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(new MediaStream([this.mic])).connect(analyser); // (not to the speakers)
      this.meter = { analyser, levels: new Float32Array(analyser.fftSize) };
    }
    if (!this.meter) return 0;
    this.meter.analyser.getFloatTimeDomainData(this.meter.levels);
    let sum = 0;
    for (const v of this.meter.levels) sum += v * v;
    return Math.sqrt(sum / this.meter.levels.length);
  }

  /** Every frame: who's heard (same realm, in range) and who's talking (us too: selfTalking, held 0.3 s past a pause). */
  update() {
    const g = this.game;
    const now = performance.now();
    if (this.selfLevel() > SPEAKING) this.selfAt = now;
    const self = now - (this.selfAt ?? -1e9) < 300;
    if (self !== this.selfTalking) { this.selfTalking = self; this.onChange?.(); }
    for (const [id, p] of this.peers) {
      if (!p.audio) continue;
      const r = g.remotes.get(id);
      if (!r) continue;
      let here = (r.realm ?? 0) === (g.world.realm ?? 0);
      if (p.flat) { // admin mode: the admin hears whom they picked; a player hears an admin who picked them
        here = g.adminMode ? g.adminMode.hears(id) : !!g.adminTalk?.[id]?.includes(g.myId);
        p.audio.setVolume(here ? (g.adminMode ? g.adminMode.hearVol : g.adminVol?.[id] ?? 1) : 0); // (the admin's volume sliders)
      } else {
        if (this.opts.range === 'radius') { // (their hand cupped to their mouth: heard further)
          const range = r.shout ? this.opts.shoutRange : this.opts.talkRange;
          if (p.range !== range) { p.range = range; p.audio.setRefDistance(range * 0.5); p.audio.setMaxDistance(range); }
        }
        const far = here && r.avatar.root.position.distanceTo(g.camera.getWorldPosition(_eye)) > this.opts.hearRange;
        p.audio.setVolume(here && !far ? 1 : 0);
      }
      p.analyser.getFloatTimeDomainData(p.levels);
      let sum = 0;
      for (const v of p.levels) sum += v * v;
      const talking = here && Math.sqrt(sum / p.levels.length) > SPEAKING;
      if (talking !== p.speaking) { p.speaking = talking; this.tint(id, talking); }
    }
  }

  tint(id, on) {
    const tag = this.game.remotes.get(id)?.avatar.tag;
    tag?.material.color.set(on ? '#7dff9a' : '#ffffff');
  }

  /** Short label for the HUD / menus. */
  label() {
    if (this.state === 'asking') return 'Mic: allow?';
    if (this.state === 'denied') return 'Mic: blocked';
    if (this.state === 'listen') return 'Mic: off (listening)';
    if (this.state === 'none' || this.state === 'off') return 'Mic: none';
    if (this.muted) return 'Mic: muted';
    if (this.ptt) return this.talking ? 'Mic: talking' : this.game.adminMode ? 'Mic: hold Space' : `Mic: ${this.opts.pttLabel}`;
    return 'Mic: on';
  }
}

const _eye = new THREE.Vector3();
