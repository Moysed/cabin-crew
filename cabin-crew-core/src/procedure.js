// Procedure engine.
//
// A procedure is plain data: a list of steps real cabin crew do, the order they must
// come in, who may do them and how fast. This file checks what the crew actually did
// against that data and writes down every slip, so the debrief can explain it.
//
// The engine knows nothing about 3D, controllers or the network. The room simulation
// turns what players do into small "actions" ({ id, actor, target, t }) and feeds them in.
//
// Step fields (all optional except id):
//   id        name of the step
//   action    the action id that completes it (default: same as id)
//   each      name of a list in ctx; the step is copied once per item (one per door, per fault)
//   after     step ids that must be done first. Between two "each" steps it means the same target;
//             write "id*" to mean every copy of that step.
//   early     what happens if done too soon: 'penalty' (default), 'reject', 'critical'
//   within    seconds from the start, or { s, from: stepId } for seconds after another step
//   late      'penalty' (default) or 'critical' (missing the deadline fails the flight)
//   by        who may do it: 'any' (default), a role name, 'owner', 'self', or { notActorOf: stepId }
//   distinct  steps in the same group must be done by different crew members
//   score     'safety' (default), 'teamwork' or 'passengers'
//   weight    how much it counts (default 1)
//   optional  true: no penalty when skipped
//   text, why { en, th }; "{target}" is replaced by the target name
//
// cover: { away, awayRoles, awayIds, present } (sets, shared with the flight and changed by it): the stations nobody
//   plays, and the crew ids that are played.
//   A step that is an away station's ("owner") or an away role's (the Purser's) may be done by anyone; a "self"
//   step of an away crew member is excused: done, by nobody, and it does not count in the score.
//
// never: actions that are wrong during this procedure.
//   { id, action, until: stepId, only: ctxKey, critical, penalty, score, text, why }
//   With "until" the action becomes allowed once that step is done (same target if it has one).
//   With "only" it is wrong only when done to one of the targets in that ctx list.

const list = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

export class ProcedureRun {
  constructor(def, { t0 = 0, ctx = {}, cover = null } = {}) {
    this.def = def;
    this.ctx = ctx;
    this.cover = cover;
    this.t0 = t0;
    this.closed = false;
    this.violations = [];
    this.steps = [];
    this.byDef = new Map();
    for (const step of def.steps) {
      const targets = step.each ? list(ctx[step.each]) : [null];
      const made = targets.map((target) => ({
        key: target == null ? step.id : `${step.id}:${target}`,
        def: step,
        target,
        status: 'pending', // pending | done | missed
        flags: [],
        t: null,
        by: null,
      }));
      this.byDef.set(step.id, made);
      this.steps.push(...made);
    }
  }

  // The step instances another step refers to: the one with the same target if there is one.
  #refs(ids, target) {
    const out = [];
    for (const ref of list(ids)) {
      const every = ref.endsWith('*'); // "pass*": every copy, even when one has my target
      const all = this.byDef.get(every ? ref.slice(0, -1) : ref) || [];
      const same = every || target == null ? [] : all.filter((s) => s.target === target);
      out.push(...(same.length ? same : all));
    }
    return out;
  }

  #ready(step) {
    return this.#refs(step.def.after, step.target).every((s) => s.status === 'done');
  }

  #deadline(step) {
    const w = step.def.within;
    if (w == null) return null;
    if (typeof w === 'number') return this.t0 + w;
    const from = this.#refs(w.from, step.target);
    if (!from.length || from.some((s) => s.status !== 'done')) return null;
    return Math.max(...from.map((s) => s.t)) + w.s;
  }

  #ownerOf(target) {
    return this.ctx.ownerOf?.[target] ?? target;
  }

  #actorFits(step, actor) {
    const by = step.def.by ?? 'any';
    if (by === 'any') return true;
    if (by === 'owner') return actor.station === this.#ownerOf(step.target) || this.#covered(step);
    if (by === 'self') return actor.id === step.target;
    if (typeof by === 'object' && by.notActorOf) {
      return this.#refs(by.notActorOf, step.target).every((s) => s.by !== actor.id);
    }
    return actor.role === by || this.#covered(step);
  }

  /** Is this step's station (owner) or role nobody's in this flight, so that anyone may do it? */
  #covered(step) {
    const c = this.cover, by = step.def.by ?? 'any';
    if (!c) return false;
    if (by === 'owner') return c.away.has(this.#ownerOf(step.target));
    // somebody else's: a cross-check (not whoever armed it), one of the fire jobs (one each). When every player
    // here is ruled out and an empty station is not, a player does it in that station's name
    const onlyAway = (out) => [...c.present].every((id) => out.has(id)) && [...c.awayIds].some((id) => !out.has(id));
    if (typeof by === 'object' && by.notActorOf) return onlyAway(new Set(this.#refs(by.notActorOf, step.target).map((s) => s.by).filter(Boolean)));
    if (step.def.distinct) return onlyAway(new Set(this.steps.filter((x) => x.status === 'done' && x.def.distinct === step.def.distinct).map((x) => x.by)));
    return typeof by === 'string' && by !== 'any' && by !== 'self' && c.awayRoles.has(by);
  }

  /** The "self" steps of crew nobody plays: done by nobody, left out of the score. */
  excuse() {
    for (const s of this.steps) {
      if (s.status !== 'pending' || s.def.by !== 'self' || !this.cover?.awayIds.has(s.target)) continue;
      Object.assign(s, { status: 'done', excused: true, t: this.t0, by: null });
    }
  }

  #violate(v) {
    if (this.violations.some((x) => x.key === v.key)) return null;
    this.violations.push(v);
    return v;
  }

  #words(step, field) {
    const own = this.ctx.labels?.[step.target]?.[field] ?? step.def[field];
    if (!own) return null;
    // a name is either one string or { en, th }
    const name = this.ctx.names?.[step.target] ?? step.target ?? '';
    const out = {};
    for (const lang of Object.keys(own)) {
      out[lang] = own[lang].replaceAll('{target}', typeof name === 'object' ? name[lang] ?? name.en : name);
    }
    return out;
  }

  // The never rule this action breaks right now, if any.
  #broken(a) {
    if (this.closed) return null;
    for (const rule of list(this.def.never)) {
      if (rule.action !== a.id) continue;
      if (rule.only && !list(this.ctx[rule.only]).includes(a.target)) continue; // only wrong when done to these
      const gate = rule.until ? this.#refs(rule.until, a.target ?? null) : [];
      if (rule.until && gate.length > 0 && gate.every((s) => s.status === 'done')) continue;
      return rule;
    }
    return null;
  }

  /** Would this action be a mistake right now? Nothing is recorded. For helper crew and test bots. */
  wouldViolate(a) {
    return !!this.#broken(a);
  }

  /** Feed one thing a crew member did. Returns what the engine made of it. */
  act(a) {
    return this.never(a) ?? this.step(a);
  }

  /**
   * Only the "never" rules: a violation, or null when this procedure has nothing against the action.
   * A flight asks every open procedure this first, so a mistake in one procedure is not hidden by
   * another procedure that happens to have a step with the same action.
   */
  never(a) {
    const rule = this.#broken(a);
    if (!rule) return null;
    const v = this.#violate({
      key: `${rule.id}:${a.target ?? ''}`,
      id: rule.id,
      kind: 'never',
      target: a.target ?? null,
      by: a.actor?.id ?? null,
      t: a.t,
      critical: !!rule.critical,
      penalty: rule.penalty ?? 0.15,
      score: rule.score ?? 'safety',
      text: rule.text,
      why: rule.why,
    });
    return { kind: 'violation', violation: v, critical: !!rule.critical, rule: rule.id };
  }

  /** Only the steps: the action completes a step, or it is not this procedure's business. */
  step(a) {
    if (this.closed) return { kind: 'none' };
    const match = this.steps.filter((s) => (s.def.action ?? s.def.id) === a.id
      && (s.target == null || s.target === a.target));
    if (!match.length) return { kind: 'none' };
    const step = match.find((s) => s.status === 'pending');
    if (!step) return { kind: 'repeat' };

    const flags = [];
    let critical = false;
    if (!this.#ready(step)) {
      const mode = step.def.early ?? 'penalty';
      if (mode === 'reject') {
        this.#violate({
          key: `early:${step.key}`, id: step.def.id, kind: 'early', target: step.target, by: a.actor?.id ?? null,
          t: a.t, critical: false, penalty: 0.1, score: step.def.score ?? 'safety',
          text: this.#words(step, 'text'), why: this.#words(step, 'why'),
        });
        return { kind: 'rejected', step: step.key };
      }
      flags.push('early');
      if (mode === 'critical') {
        critical = true;
        this.#violate({
          key: `early:${step.key}`, id: step.def.id, kind: 'early', target: step.target, by: a.actor?.id ?? null,
          t: a.t, critical: true, penalty: 0, score: step.def.score ?? 'safety',
          text: this.#words(step, 'text'), why: this.#words(step, 'why'),
        });
      }
    }
    if (a.actor && !this.#actorFits(step, a.actor)) flags.push('wrong_crew');
    if (step.def.distinct && a.actor) {
      const clash = this.steps.some((s) => s !== step && s.status === 'done'
        && s.def.distinct === step.def.distinct && s.by === a.actor.id);
      if (clash) flags.push('same_crew');
    }
    const deadline = this.#deadline(step);
    if (deadline != null && a.t > deadline) flags.push('late');

    step.status = 'done';
    step.flags = flags;
    step.t = a.t;
    step.by = a.actor?.id ?? null;
    return { kind: 'step', step: step.key, flags, critical, complete: this.complete };
  }

  /** Move time forward. A critical deadline that passes fails right away. */
  tick(t) {
    const out = [];
    if (this.closed) return out;
    for (const step of this.steps) {
      if (step.status !== 'pending' || step.def.late !== 'critical') continue;
      const deadline = this.#deadline(step);
      if (deadline == null || t <= deadline) continue;
      step.status = 'missed';
      step.t = t;
      const v = this.#violate({
        key: `late:${step.key}`, id: step.def.id, kind: 'late', target: step.target, by: null, t,
        critical: true, penalty: 0, score: step.def.score ?? 'safety',
        text: this.#words(step, 'text'), why: this.#words(step, 'why'),
      });
      if (v) out.push(v);
    }
    return out;
  }

  /** The procedure is over (time ran out or the phase ended). Anything left is missed. */
  close(t) {
    if (this.closed) return [];
    const out = this.tick(t);
    for (const step of this.steps) {
      if (step.status !== 'pending' || step.def.optional) continue;
      step.status = 'missed';
      step.t = t;
      if (step.def.late === 'critical') {
        const v = this.#violate({
          key: `late:${step.key}`, id: step.def.id, kind: 'late', target: step.target, by: null, t,
          critical: true, penalty: 0, score: step.def.score ?? 'safety',
          text: this.#words(step, 'text'), why: this.#words(step, 'why'),
        });
        if (v) out.push(v);
      }
    }
    this.closed = true;
    return out;
  }

  get complete() {
    return this.steps.every((s) => s.status !== 'pending' || s.def.optional);
  }

  get critical() {
    return this.violations.some((v) => v.critical);
  }

  /** Steps that can be done right now. Feeds hints, helper crew and test bots. */
  available() {
    return this.steps.filter((s) => s.status === 'pending' && this.#ready(s)).map((s) => ({
      key: s.key,
      id: s.def.id,
      action: s.def.action ?? s.def.id,
      target: s.target,
      by: s.def.by ?? 'any',
      owner: s.def.by === 'owner' ? this.#ownerOf(s.target) : null,
      cover: this.#covered(s), // (nobody plays the station or role it names: anyone may do it)
      not: typeof s.def.by === 'object' && s.def.by.notActorOf
        ? this.#refs(s.def.by.notActorOf, s.target).map((x) => x.by).filter(Boolean) : [],
      group: s.def.distinct ?? null,
      score: s.def.score ?? 'safety',
      taken: s.def.distinct
        ? this.steps.filter((x) => x.status === 'done' && x.def.distinct === s.def.distinct).map((x) => x.by) : [],
      deadline: this.#deadline(s),
      optional: !!s.def.optional,
      text: this.#words(s, 'text'),
    }));
  }

  /** Full result: every step, every slip, and a score per kind. */
  report() {
    const scores = {};
    const cat = (name) => (scores[name] ??= { got: 0, max: 0, penalty: 0 });
    const steps = this.steps.map((s) => {
      if (s.excused) return { key: s.key, id: s.def.id, target: s.target, status: 'excused', t: s.t, by: null, credit: 0, text: this.#words(s, 'text'), why: this.#words(s, 'why') };
      const skipped = s.status === 'pending';
      const credit = s.status === 'done' ? (s.flags.length ? 0.5 : 1) : 0;
      if (!(skipped && s.def.optional)) {
        const c = cat(s.def.score ?? 'safety');
        const w = s.def.weight ?? 1;
        c.max += w;
        c.got += w * credit;
      }
      return {
        key: s.key,
        id: s.def.id,
        target: s.target,
        status: s.status === 'done' ? (s.flags.length ? s.flags.join('+') : 'ok') : skipped ? 'open' : 'missed',
        t: s.t,
        by: s.by,
        credit,
        text: this.#words(s, 'text'),
        why: this.#words(s, 'why'),
      };
    });
    for (const v of this.violations) cat(v.score).penalty += v.penalty;
    return { id: this.def.id, title: this.def.title, steps, violations: this.violations, critical: this.critical, scores };
  }
}
