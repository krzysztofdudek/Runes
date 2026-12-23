/**
 * The types of all records put together: every declaration under the type it belongs to, extensions bound to their types, supertypes and aliases followed, access asked (docs/languages/swift.md). It does not know the order in which a written name is looked up: that is `bind`, which the caller gives.
 */
import { swiftExtensionSegment, swiftKey, swiftKeySegments, swiftWritten, swiftWrittenParts } from './swift-facts.mjs';
/** How many rounds of binding one set of extensions may take, each waiting for the one before. Projects people write need five or fewer. */
const MOST_ROUNDS = 64;
const SEP = '\u0001';
const topId = (module) => `top${SEP}${module ?? ''}`;
const libraryId = (name) => `library${SEP}${name}`;
const sorted = (files) => [...new Set(files)].sort();
const isAlias = (type) => type.declared.some((d) => d.declaration.kind === 'typealias');
/**
 * An extension is bound as soon as its name leads to a type, and one bound later may bring a nearer type of that name. Such an extension moved: the types are put together again with it bound last, and if it moves again it cannot be told.
 */
export function makeSwiftTypes(records, world) {
    const passes = { late: new Set(), untold: new Set(), steps: 0 };
    for (;;) {
        const { types, moved } = putTogether(records, world, passes);
        if (moved.length === 0)
            return types;
        passes.steps = types.steps;
        for (const unit of moved)
            (passes.late.has(unit) ? passes.untold : passes.late).add(unit);
    }
}
function putTogether(records, world, passes) {
    let { steps } = passes;
    const unknown = new Set();
    /** `module\0name` → the damaged files that may declare the name at their top. */
    const unseenAtTop = new Map();
    const holders = new Map();
    const byId = new Map();
    /** `file\0key` → the types a key of that file declares into. */
    const atKey = new Map();
    /** `file\0extension <name>` → the unit. */
    const units = new Map();
    /** `file\0name` → the types of that name declared in functions of the file. */
    const locals = new Map();
    /** The alias whose target is being looked up: that lookup does not find it. What the lookup needs to know on its way, a supertype or another alias, is looked up without this. */
    let hidden;
    const beyond = new Set();
    const derefs = new Map();
    const answers = new Map();
    const superRefs = new Map();
    const askingSupers = new Set();
    const askingDeref = new Set();
    const selfRefs = new Map();
    const askingSelf = new Set();
    /** How often a circle cut an answer short. Such an answer holds only for the question it was part of, so it is not kept: a kept one would make the next answer depend on what was asked before. */
    let cuts = 0;
    const holder = (id) => {
        let h = holders.get(id);
        if (h === undefined)
            holders.set(id, (h = { nested: new Map(), values: new Map(), supers: [], unseen: new Set() }));
        return h;
    };
    const addMembers = (to, file, members, unseen) => {
        for (const member of members) {
            steps++;
            let list = to.values.get(member.name);
            if (list === undefined)
                to.values.set(member.name, (list = []));
            list.push({ file, member });
        }
        for (const name of unseen)
            to.unseen.add(name);
    };
    /** Puts `declaration` under `parent`, and returns the type it is part of. */
    const addDeclaration = (parent, file, declaration, name, within) => {
        steps++;
        const module = world.moduleOf(file);
        const id = `${parent}${SEP}${module ?? ''}${SEP}${name}${SEP}${declaration.kind === 'func' || declaration.kind === 'value' || declaration.kind === 'macro' ? declaration.kind : ''}${declaration.access === 'private' ? `${SEP}${file}` : ''}`;
        let type = byId.get(id);
        if (type === undefined) {
            byId.set(id, (type = { id, name, module, kind: declaration.kind, declared: [], files: [], outer: byId.get(parent) }));
            const into = holder(parent);
            let list = into.nested.get(name);
            if (list === undefined)
                into.nested.set(name, (list = []));
            list.push(type);
        }
        type.declared.push({ file, declaration, within });
        if (type.files[type.files.length - 1] !== file)
            type.files.push(file);
        const own = holder(id);
        for (const written of declaration.supers)
            own.supers.push({ written, file, within });
        addMembers(own, file, declaration.members, declaration.unseen);
        return type;
    };
    /** Indexes declarations whose parents are indexed before them. `root` gives the parents of a first segment that is no type's name. */
    const addAll = (file, declarations, root) => {
        for (const { declaration, segments } of [...declarations].sort((x, y) => x.segments.length - y.segments.length)) {
            const name = segments[segments.length - 1];
            const prefix = segments.slice(0, -1);
            const within = swiftKey(prefix);
            const before = prefix[prefix.length - 1];
            let parents;
            if (before === undefined)
                parents = [topId(world.moduleOf(file))];
            else if (typeof before === 'string')
                parents = (atKey.get(`${file}\0${within}`) ?? []).map((t) => t.id);
            else if ('local' in before)
                parents = [`local${SEP}${file}${SEP}${within}`];
            else
                parents = root ?? [];
            const key = `${file}\0${declaration.key}`;
            for (const parent of parents) {
                const type = addDeclaration(parent, file, declaration, name, within);
                const at = atKey.get(key);
                if (at === undefined)
                    atKey.set(key, [type]);
                else if (!at.includes(type))
                    at.push(type);
                if (typeof before === 'object' && 'local' in before) {
                    const same = locals.get(`${file}\0${name}`);
                    if (same === undefined)
                        locals.set(`${file}\0${name}`, [type]);
                    else if (!same.includes(type))
                        same.push(type);
                }
            }
        }
    };
    const unitOf = (file, written, selfTypes = []) => {
        const key = swiftKey([swiftExtensionSegment({ name: written, selfTypes: [...selfTypes] })]);
        let unit = units.get(`${file}\0${key}`);
        if (unit === undefined)
            units.set(`${file}\0${key}`, (unit = { file, written, selfTypes, key, supers: [], members: [], unseen: [], declarations: [], listed: new Set() }));
        return unit;
    };
    for (const file of [...records.keys()].sort()) {
        const facts = records.get(file);
        if (facts === undefined) {
            unknown.add(file);
            continue;
        }
        const module = world.moduleOf(file);
        for (const name of facts.unseen) {
            const key = `${module ?? ''}\0${name}`;
            let files = unseenAtTop.get(key);
            if (files === undefined)
                unseenAtTop.set(key, (files = []));
            files.push(file);
        }
        for (const extension of facts.extensions) {
            const unit = unitOf(file, extension.name, extension.selfTypes);
            for (const s of extension.supers)
                unit.supers.push(s);
            for (const m of extension.members)
                unit.members.push(m);
            for (const n of extension.unseen)
                unit.unseen.push(n);
        }
        const plain = [];
        for (const declaration of facts.declarations) {
            const segments = swiftKeySegments(declaration.key);
            const first = segments[0];
            if (typeof first !== 'string' && 'extension' in first)
                unitOf(file, first.extension, first.selfTypes).declarations.push({ declaration, segments });
            else
                plain.push({ declaration, segments });
        }
        addAll(file, plain, undefined);
    }
    const attach = (unit, ids) => {
        for (const id of ids) {
            const into = holder(id);
            addMembers(into, unit.file, unit.members, unit.unseen);
            for (const written of unit.supers)
                into.supers.push({ written, file: unit.file, within: '' });
        }
        if (unit.library !== undefined)
            for (const { declaration } of unit.declarations)
                atKey.delete(`${unit.file}\0${declaration.key}`);
        addAll(unit.file, unit.declarations, ids);
    };
    /** `member`: of a type, which another file of the module may bring into sight. */
    const visible = (file, declaredIn, access, member = false) => {
        if (declaredIn === file)
            return true;
        if (access === 'private')
            return false;
        const module = world.moduleOf(declaredIn);
        if (module === world.moduleOf(file))
            return true;
        if (module === undefined)
            return false;
        const sight = world.sight(file, module);
        if (sight === 'testable')
            return true;
        if (access === 'internal')
            return false;
        if (sight === undefined && !(member && world.loads(file, module)))
            return false;
        return access === 'public' || world.packageOf(declaredIn) === world.packageOf(file);
    };
    /** Of types of one name in one place, those `file` may see, its own module's before the others. */
    const seen = (types, file, member = false) => {
        if (types === undefined)
            return [];
        const module = world.moduleOf(file);
        const out = types.filter((type) => (type === hidden ? (cuts++, false) : type.declared.some((d) => (steps++, visible(file, d.file, d.declaration.access, member)))));
        const own = out.filter((type) => type.module === module);
        return own.length > 0 ? own : out;
    };
    /** The name of a type from outside, as one key whichever way a file writes it. */
    const libraryName = (written, file) => {
        const { names } = swiftWrittenParts(written);
        const module = names.length > 1 && (names[0] === 'Swift' || records.get(file)?.imports.some((i) => swiftWrittenParts(i.path).names[0] === names[0]));
        return swiftWritten(module ? names.slice(1) : names);
    };
    const isValue = (type) => type.kind === 'func' || type.kind === 'value' || type.kind === 'macro';
    const topOf = (module, name, file, accept) => seen(holders.get(topId(module))?.nested.get(name)?.filter(accept), file);
    /** `bind`, and the types of the same function: a record does not say which of them stand in one function, so a name that may also be another type is not told. */
    const bindIn = (written, file, within) => {
        const bound = world.bind(written, file, within, api);
        const { module, names } = swiftWrittenParts(written);
        const local = module === undefined && within.includes('local ') ? locals.get(`${file}\0${names[0]}`) : undefined;
        if (local === undefined)
            return bound;
        return local.length === 1 && names.length === 1 && 'why' in bound && bound.why === 'outside' ? { type: local[0] } : { why: 'unfollowed' };
    };
    const supersOf = (id) => {
        const kept = superRefs.get(id);
        if (kept !== undefined)
            return kept;
        const out = { classes: [], protocols: [], library: [], strangers: [], outside: false, unfollowed: false };
        if (askingSupers.has(id)) {
            cuts++;
            return { ...out, unfollowed: true };
        }
        const before = cuts;
        askingSupers.add(id);
        const was = hidden;
        hidden = undefined;
        for (const { written, file, within } of holders.get(id)?.supers ?? []) {
            steps++;
            const bound = bindIn(written, file, within);
            if ('why' in bound) {
                if (bound.why !== 'outside')
                    out.unfollowed = true;
                else {
                    out.outside = true;
                    out.strangers.push({ written, file });
                    out.library.push(libraryName(written, file));
                }
                continue;
            }
            const refs = deref(bound.type);
            out.library.push(...refs.library);
            if (refs.strangers !== undefined)
                (out.strangers ??= []).push(...refs.strangers);
            if (refs.outside)
                out.outside = true;
            if (refs.unfollowed || refs.ambiguous !== undefined)
                out.unfollowed = true;
            for (const type of refs.types) {
                const into = type.kind === 'protocol' ? out.protocols : out.classes;
                if (!into.includes(type))
                    into.push(type);
            }
        }
        out.library = [...new Set(out.library)].filter((name) => holders.has(libraryId(name)));
        askingSupers.delete(id);
        hidden = was;
        if (cuts === before)
            superRefs.set(id, out);
        return out;
    };
    const deref = (type) => {
        const start = type;
        if (!isAlias(start))
            return { types: [start], library: [] };
        const kept = derefs.get(start.id);
        if (kept !== undefined)
            return kept;
        if (askingDeref.has(start.id)) {
            cuts++;
            return { types: [], library: [], unfollowed: true };
        }
        const before = cuts;
        askingDeref.add(start.id);
        const was = hidden;
        const types = [];
        const library = [];
        const strangers = [];
        let unfollowed = false;
        const ambiguous = [];
        const aliases = [start];
        const met = new Set([start.id]);
        // Whether every alias before the one read now only named the next: then each of them stands for what the last one does.
        let chain = true;
        let kin;
        for (let i = 0; i < aliases.length && kin === undefined; i++) {
            const alias = aliases[i];
            hidden = alias;
            if (i > 0) {
                const before = aliases[i - 1].declared;
                chain &&= before.length === 1 && before[0].declaration.kind === 'typealias' && before[0].declaration.alias.length === 1;
            }
            const only = alias.declared.length === 1 && alias.declared[0].declaration.alias.length === 1;
            for (const { file, declaration, within } of alias.declared) {
                if (declaration.kind !== 'typealias') {
                    if (!types.includes(alias))
                        types.push(alias);
                    continue;
                }
                if (declaration.alias.length === 0)
                    strangers.push({ written: '', file });
                for (const written of declaration.alias) {
                    steps++;
                    const { module, names } = swiftWrittenParts(written);
                    if (module === undefined && declaration.params.includes(names[0])) {
                        strangers.push({ written: '', file });
                        continue;
                    }
                    const bound = bindIn(written, file, within);
                    if ('why' in bound) {
                        if (bound.why === 'outside') {
                            strangers.push({ written, file });
                            library.push(libraryName(written, file));
                        }
                        else if (bound.why === 'unfollowed')
                            unfollowed = true;
                        else if ('files' in bound)
                            ambiguous.push(...bound.files);
                    }
                    else if (!met.has(bound.type.id)) {
                        met.add(bound.type.id);
                        if (!isAlias(bound.type))
                            types.push(bound.type);
                        else if (only && types.length + library.length + strangers.length + ambiguous.length === 0 && !unfollowed && (kin = derefs.get(bound.type.id)) !== undefined)
                            continue;
                        else
                            aliases.push(bound.type);
                    }
                }
            }
        }
        askingDeref.delete(start.id);
        hidden = was;
        let out = kin;
        if (out === undefined) {
            out = { types, library };
            if (ambiguous.length > 0)
                out.ambiguous = sorted(ambiguous);
            const outside = strangers.length > 0;
            if (outside)
                Object.assign(out, { outside: true, strangers });
            if (unfollowed || (types.length === 0 && !outside && ambiguous.length === 0))
                out.unfollowed = true;
        }
        if (cuts === before)
            for (const alias of chain ? aliases : [start])
                derefs.set(alias.id, out);
        return out;
    };
    /** What `Self` must be in the extensions of `unit`, looked up from inside them, where the extended type is seen and this is not. */
    const selfOf = (unit) => {
        if (unit.selfTypes.length === 0)
            return undefined;
        const kept = selfRefs.get(unit);
        if (kept !== undefined)
            return kept;
        if (askingSelf.has(unit)) {
            cuts++;
            return undefined;
        }
        const before = cuts;
        askingSelf.add(unit);
        const was = hidden;
        hidden = undefined;
        const out = { types: [], library: [] };
        for (const written of unit.selfTypes) {
            steps++;
            const bound = world.bind(written, unit.file, unit.key, api);
            const refs = 'type' in bound ? deref(bound.type) : bound.why === 'outside' ? { types: [], library: [libraryName(written, unit.file)], outside: true, strangers: [{ written, file: unit.file }] } : { types: [], library: [], unfollowed: true };
            out.types.push(...refs.types);
            out.library.push(...refs.library);
            if (refs.strangers !== undefined)
                (out.strangers ??= []).push(...refs.strangers);
            if (refs.outside)
                out.outside = true;
            if (refs.unfollowed || refs.ambiguous !== undefined)
                out.unfollowed = true;
        }
        askingSelf.delete(unit);
        hidden = was;
        if (cuts === before)
            selfRefs.set(unit, out);
        return out;
    };
    /** Asks `roots` for `name`, each a holder; a holder that has it is not looked past. */
    const search = (roots, name, file, ask, flags) => {
        const types = [];
        const values = [];
        let { outside, unfollowed } = flags;
        const strangers = new Set(flags.strangers);
        let stopped = false;
        const met = new Set();
        const protocols = [];
        /** The nearest method of a value, named on the type: it is meant only when nothing of the type itself has the name. With what was known when it was met. */
        let method;
        const visit = (id, aliases = true) => {
            steps++;
            const h = holders.get(id);
            if (h === undefined)
                return beyond.has(name) ? (stopped = true) : false;
            const nested = seen(h.nested.get(name)?.filter((t) => !isValue(t) && (aliases || !isAlias(t))), file, true);
            for (const type of nested)
                if (!types.includes(type))
                    types.push(type);
            let found = nested.length > 0;
            if (ask.values) {
                for (const { file: declaredIn, member } of h.values.get(name) ?? []) {
                    steps++;
                    if (ask.on === 'type' && member.kind === 'value' && !member.static)
                        continue;
                    if (ask.on === 'value' && member.static)
                        continue;
                    if (!visible(file, declaredIn, member.access, true))
                        continue;
                    if (ask.on === 'type' && member.kind === 'func' && !member.static) {
                        method ??= { id, values: [], outside, unfollowed };
                        if (method.id === id)
                            method.values.push({ file: declaredIn, kind: 'func' });
                        continue;
                    }
                    values.push({ file: declaredIn, kind: member.kind });
                    found = true;
                }
            }
            if (!found && (h.unseen.has(name) || beyond.has(name)))
                found = stopped = true;
            return found;
        };
        const walk = (queue, classes) => {
            for (let i = 0; i < queue.length; i++) {
                const id = queue[i];
                if (met.has(id))
                    continue;
                met.add(id);
                if (visit(id))
                    continue;
                const up = supersOf(id);
                outside ||= up.outside;
                for (const stranger of up.strangers)
                    strangers.add(stranger);
                unfollowed ||= up.unfollowed;
                for (const written of up.library) {
                    // A supertype from outside is a class or a protocol. Only an alias can be added to a protocol, so any other type is a member either way.
                    if (classes)
                        visit(libraryId(written), false);
                    (classes ? protocols : queue).push(libraryId(written));
                }
                if (classes)
                    for (const type of up.classes)
                        queue.push(type.id);
                for (const type of up.protocols)
                    (classes ? protocols : queue).push(type.id);
                if (!classes)
                    for (const type of up.classes)
                        queue.push(type.id);
            }
        };
        walk(roots.map((r) => r.id), true);
        if (types.length === 0 && values.length === 0 && !stopped && (ask.protocols || roots.some((r) => r.protocol)))
            walk(protocols, false);
        if (method !== undefined && types.length === 0 && values.length === 0) {
            values.push(...method.values);
            ({ outside, unfollowed } = method);
        }
        const out = { values: values.sort((x, y) => (x.file < y.file ? -1 : x.file > y.file ? 1 : 0)) };
        if (types.length === 1)
            out.type = types[0];
        else if (types.length > 1)
            out.ambiguous = sorted(types.flatMap((t) => t.files));
        if (outside)
            out.outside = true;
        if (strangers.size > 0)
            out.strangers = [...strangers];
        if (stopped || (unfollowed && types.length === 0 && values.length === 0))
            out.unfollowed = true;
        return out;
    };
    const keep = (key, name, make) => {
        if (hidden?.name === name)
            return make();
        const kept = answers.get(key);
        if (kept !== undefined)
            return kept;
        const before = cuts;
        const made = make();
        if (cuts === before)
            answers.set(key, made);
        return made;
    };
    const member = (type, name, file, ask) => keep(`${type.id}\0${name}\0${file}\0${ask.protocols ? 1 : 0}${ask.values ? 1 : 0}${ask.on ?? ''}`, name, () => {
        const refs = deref(type);
        const roots = [...refs.types.map((t) => ({ id: t.id, protocol: t.kind === 'protocol' })), ...refs.library.map((written) => ({ id: libraryId(written), protocol: false }))];
        return search(roots, name, file, ask, { outside: refs.outside === true, strangers: refs.strangers, unfollowed: refs.unfollowed === true || refs.ambiguous !== undefined });
    });
    const library = (written, name, file, on) => keep(`${libraryId(libraryName(written, file))}\0${name}\0${file}\0${on ?? ''}`, name, () => search([{ id: libraryId(libraryName(written, file)), protocol: false }], name, file, { protocols: false, values: true, ...(on && { on }) }, { outside: false, unfollowed: false }));
    const paramsOf = (types) => new Set(types.flatMap((t) => t.declared.flatMap((d) => d.declaration.params)));
    const api = {
        unknown,
        top: (module, name, file) => {
            const found = topOf(module, name, file, (t) => !isValue(t));
            return found.find((t) => t.files.includes(file)) ?? found[0];
        },
        values: (module, name, file, kind) => sorted(topOf(module, name, file, (t) => (kind === undefined ? t.kind === 'func' || t.kind === 'value' : t.kind === kind)).flatMap((t) => t.declared.filter((d) => visible(file, d.file, d.declaration.access)).map((d) => d.file))),
        macros: (module, name, file) => sorted(topOf(module, name, file, (t) => t.kind === 'macro').flatMap((t) => t.declared.filter((d) => visible(file, d.file, d.declaration.access)).map((d) => d.file))),
        unseen: (module, name, file) => (unseenAtTop.get(`${module ?? ''}\0${name}`) ?? []).some((declaredIn) => (steps++, visible(file, declaredIn, 'public'))),
        member,
        library,
        deref,
        around: (file, within) => {
            if (within === '')
                return [];
            const segments = swiftKeySegments(within);
            const out = [];
            for (let length = segments.length; length > 0; length--) {
                const segment = segments[length - 1];
                if (typeof segment !== 'string' && 'local' in segment)
                    continue;
                const key = swiftKey(segments.slice(0, length));
                if (typeof segment === 'string') {
                    const types = atKey.get(`${file}\0${key}`) ?? [];
                    // A damaged file does not record a type that is only possible: its members and supertypes are unknown.
                    out.push({ key, types, params: paramsOf(types), ...(types.length === 0 && { unfollowed: true }) });
                    continue;
                }
                const unit = units.get(`${file}\0${key}`);
                const types = unit?.targets ?? [];
                const all = new Set(types);
                for (const type of all)
                    if (type.outer !== undefined)
                        all.add(type.outer);
                const around = { key, types, params: paramsOf([...all]) };
                if (types.length === 0) {
                    if (unit?.library !== undefined)
                        around.library = unit.library[0];
                    else
                        around.unfollowed = true;
                }
                const self = unit === undefined ? undefined : selfOf(unit);
                if (self !== undefined)
                    around.self = self;
                out.push(around);
            }
            return out;
        },
        get steps() {
            return steps;
        },
    };
    /** What was answered holds until something is bound. */
    const forget = () => {
        for (const kept of [derefs, answers, superRefs, selfRefs])
            kept.clear();
    };
    /** What an extension past the last round declares: nobody can say which type has it. */
    const leave = (unit) => {
        for (const { name } of unit.members)
            beyond.add(name);
        for (const name of unit.unseen)
            beyond.add(name);
        for (const { segments } of unit.declarations)
            beyond.add(segments[segments.length - 1]);
    };
    const boundTo = (unit) => {
        const answer = world.bind(unit.written, unit.file, '', api);
        if ('type' in answer)
            return deref(answer.type);
        return answer.why === 'outside' ? { types: [], library: [libraryName(unit.written, unit.file)], outside: true } : { types: [], library: [], unfollowed: true };
    };
    const idOf = (unit) => `${unit.file}\0${unit.key}`;
    const pending = new Set([...units.values()].filter((unit) => !passes.untold.has(idOf(unit))));
    for (let round = 0;; round++) {
        const found = [...pending].map((unit) => [unit, boundTo(unit)]);
        const bindable = found.filter(([, refs]) => refs.types.length > 0);
        const early = bindable.filter(([unit]) => !passes.late.has(idOf(unit)));
        const now = round >= MOST_ROUNDS ? [] : early.length > 0 ? early : bindable;
        for (const [unit, refs] of now) {
            pending.delete(unit);
            unit.targets = refs.types;
            attach(unit, unit.targets.map((t) => t.id));
            unit.library = undefined;
        }
        if (now.length === 0) {
            const listed = found.filter(([unit, refs]) => refs.unfollowed !== true && refs.library.some((name) => !unit.listed.has(name)));
            for (const [unit, { library: names }] of listed) {
                attach(unit, names.map(libraryId));
                unit.library = names;
                for (const name of names)
                    unit.listed.add(name);
            }
            if (listed.length === 0 || round >= MOST_ROUNDS) {
                if (round >= MOST_ROUNDS)
                    for (const unit of pending)
                        if (unit.library === undefined)
                            leave(unit);
                break;
            }
        }
        forget();
    }
    forget();
    for (const type of byId.values())
        type.files.sort();
    const moved = [...units.values()].filter((unit) => {
        if (unit.targets === undefined)
            return false;
        const { types } = boundTo(unit);
        return types.length !== unit.targets.length || types.some((type) => !unit.targets.includes(type));
    });
    return { types: api, moved: moved.map(idOf) };
}
