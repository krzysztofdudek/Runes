/**
 * The types of all records put together: every declaration under the type it belongs to, extensions bound to their types, supertypes and aliases followed, access asked (docs/languages/swift.md). It does not know the order in which a written name is looked up: that is `bind`, which the caller gives.
 */
import { swiftKey, swiftKeySegments, swiftWrittenParts } from './swift-facts.mjs';
const SEP = '\u0001';
const topId = (module) => `top${SEP}${module ?? ''}`;
const libraryId = (written) => `library${SEP}${written}`;
const libraryKey = (written) => written.slice(written.indexOf('::') === -1 ? 0 : written.indexOf('::') + 2);
const sorted = (files) => [...new Set(files)].sort();
export function makeSwiftTypes(records, world) {
    let steps = 0;
    let settled = false;
    const unknown = new Set();
    /** `module\0name` → the damaged files that may declare the name at their top. */
    const unseenAtTop = new Map();
    const holders = new Map();
    const byId = new Map();
    /** `file\0key` → the types a key of that file declares into. */
    const atKey = new Map();
    /** `file\0extension <name>` → the unit. */
    const units = new Map();
    /** The aliases being followed: a lookup does not find them. */
    const busy = new Set();
    const derefs = new Map();
    const answers = new Map();
    const superRefs = new Map();
    const askingSupers = new Set();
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
            byId.set(id, (type = { id, name, module, kind: declaration.kind, declared: [], files: [] }));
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
            if (typeof name !== 'string')
                continue;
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
            }
        }
    };
    const unitOf = (file, written) => {
        const key = swiftKey([{ extension: written }]);
        let unit = units.get(`${file}\0${key}`);
        if (unit === undefined)
            units.set(`${file}\0${key}`, (unit = { file, written, key, supers: [], members: [], unseen: [], declarations: [] }));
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
            const unit = unitOf(file, extension.name);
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
                unitOf(file, first.extension).declarations.push({ declaration, segments });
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
        if (unit.listed)
            for (const { declaration } of unit.declarations)
                atKey.delete(`${unit.file}\0${declaration.key}`);
        addAll(unit.file, unit.declarations, ids);
    };
    const visible = (file, declaredIn, access) => {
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
        if (sight === undefined)
            return false;
        if (access === 'public')
            return true;
        if (access === 'package')
            return world.packageOf(declaredIn) === world.packageOf(file);
        return sight === 'testable';
    };
    /** Of types of one name in one place, those `file` may see, its own module's before the others. */
    const seen = (types, file) => {
        if (types === undefined)
            return [];
        const module = world.moduleOf(file);
        const out = types.filter((type) => !busy.has(type.id) && type.declared.some((d) => (steps++, visible(file, d.file, d.declaration.access))));
        const own = out.filter((type) => type.module === module);
        return own.length > 0 ? own : out;
    };
    const isValue = (type) => type.kind === 'func' || type.kind === 'value' || type.kind === 'macro';
    const topOf = (module, name, file, accept) => seen(holders.get(topId(module))?.nested.get(name)?.filter(accept), file);
    const supersOf = (id) => {
        const kept = superRefs.get(id);
        if (kept !== undefined)
            return kept;
        const out = { classes: [], protocols: [], outside: false, unfollowed: false };
        if (askingSupers.has(id))
            return out;
        askingSupers.add(id);
        for (const { written, file, within } of holders.get(id)?.supers ?? []) {
            steps++;
            const bound = world.bind(written, file, within, api);
            if ('why' in bound) {
                if (bound.why === 'outside')
                    out.outside = true;
                else
                    out.unfollowed = true;
                continue;
            }
            const refs = deref(bound.type);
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
        askingSupers.delete(id);
        if (settled && busy.size === 0 && askingSupers.size === 0)
            superRefs.set(id, out);
        return out;
    };
    const deref = (type) => {
        const start = type;
        if (start.kind !== 'typealias')
            return { types: [start] };
        const kept = derefs.get(start.id);
        if (kept !== undefined)
            return kept;
        if (busy.has(start.id))
            return { types: [], unfollowed: true };
        const types = [];
        let outside = false;
        let unfollowed = false;
        const ambiguous = [];
        const aliases = [start];
        const met = new Set([start.id]);
        for (let i = 0; i < aliases.length; i++) {
            const alias = aliases[i];
            busy.add(alias.id);
            for (const { file, declaration, within } of alias.declared) {
                if (declaration.alias.length === 0)
                    outside = true;
                for (const written of declaration.alias) {
                    steps++;
                    const bound = world.bind(written, file, within, api);
                    if ('why' in bound) {
                        if (bound.why === 'outside')
                            outside = true;
                        else if (bound.why === 'unfollowed')
                            unfollowed = true;
                        else if ('files' in bound)
                            ambiguous.push(...bound.files);
                    }
                    else if (!met.has(bound.type.id)) {
                        met.add(bound.type.id);
                        if (bound.type.kind === 'typealias')
                            aliases.push(bound.type);
                        else
                            types.push(bound.type);
                    }
                }
            }
            busy.delete(alias.id);
        }
        const out = { types };
        if (ambiguous.length > 0)
            out.ambiguous = sorted(ambiguous);
        if (outside)
            out.outside = true;
        if (unfollowed || (types.length === 0 && !outside && ambiguous.length === 0))
            out.unfollowed = true;
        if (settled && busy.size === 0 && askingSupers.size === 0)
            derefs.set(start.id, out);
        return out;
    };
    /** Asks `roots` for `name`, each a holder; a holder that has it is not looked past. */
    const search = (roots, name, file, ask, flags) => {
        const types = [];
        const values = [];
        let { outside, unfollowed } = flags;
        let stopped = false;
        const met = new Set();
        const protocols = [];
        const visit = (id) => {
            steps++;
            const h = holders.get(id);
            if (h === undefined)
                return false;
            const nested = seen(h.nested.get(name)?.filter((t) => !isValue(t)), file);
            for (const type of nested)
                if (!types.includes(type))
                    types.push(type);
            let found = nested.length > 0;
            if (ask.values) {
                for (const { file: declaredIn, member } of h.values.get(name) ?? []) {
                    steps++;
                    if (!visible(file, declaredIn, member.access))
                        continue;
                    values.push({ file: declaredIn, kind: member.kind });
                    found = true;
                }
            }
            if (!found && h.unseen.has(name))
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
                unfollowed ||= up.unfollowed;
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
        const out = { values: values.sort((x, y) => (x.file < y.file ? -1 : x.file > y.file ? 1 : 0)) };
        if (types.length === 1)
            out.type = types[0];
        else if (types.length > 1)
            out.ambiguous = sorted(types.flatMap((t) => t.files));
        if (outside)
            out.outside = true;
        if (stopped || (unfollowed && types.length === 0 && values.length === 0))
            out.unfollowed = true;
        return out;
    };
    const keep = (key, make) => {
        if (!settled || busy.size > 0 || askingSupers.size > 0)
            return make();
        let kept = answers.get(key);
        if (kept === undefined)
            answers.set(key, (kept = make()));
        return kept;
    };
    const member = (type, name, file, ask) => keep(`${type.id}\0${name}\0${file}\0${ask.protocols ? 1 : 0}${ask.values ? 1 : 0}`, () => {
        const refs = deref(type);
        const answer = search(refs.types.map((t) => ({ id: t.id, protocol: t.kind === 'protocol' })), name, file, ask, { outside: refs.outside === true, unfollowed: refs.unfollowed === true || refs.ambiguous !== undefined });
        return answer;
    });
    const library = (written, name, file) => keep(`${libraryId(libraryKey(written))}\0${name}\0${file}`, () => search([{ id: libraryId(libraryKey(written)), protocol: false }], name, file, { protocols: false, values: true }, { outside: false, unfollowed: false }));
    const paramsOf = (types) => new Set(types.flatMap((t) => t.declared.flatMap((d) => d.declaration.params)));
    const api = {
        unknown,
        top: (module, name, file) => {
            const found = topOf(module, name, file, (t) => !isValue(t));
            return found.find((t) => t.files.includes(file)) ?? found[0];
        },
        values: (module, name, file) => sorted(topOf(module, name, file, (t) => t.kind === 'func' || t.kind === 'value').flatMap((t) => t.declared.filter((d) => visible(file, d.file, d.declaration.access)).map((d) => d.file))),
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
                    out.push({ key, types, params: paramsOf(types) });
                    continue;
                }
                const unit = units.get(`${file}\0${key}`);
                const types = unit?.targets ?? [];
                const around = { key, types, params: paramsOf(types) };
                if (types.length === 0) {
                    if (unit?.miss === 'outside')
                        around.library = segment.extension;
                    else
                        around.unfollowed = true;
                }
                out.push(around);
            }
            return out;
        },
        get steps() {
            return steps;
        },
    };
    const pending = new Set(units.values());
    binding: for (;;) {
        const bound = [];
        for (const unit of pending) {
            const answer = world.bind(unit.written, unit.file, '', api);
            const refs = 'why' in answer ? { types: [] } : deref(answer.type);
            if (refs.types.length > 0)
                bound.push([unit, refs.types]);
            else
                unit.miss = ('why' in answer ? answer.why === 'outside' : refs.outside === true && refs.unfollowed !== true) ? 'outside' : 'unknown';
        }
        for (const [unit, targets] of bound) {
            pending.delete(unit);
            unit.targets = targets;
            attach(unit, targets.map((t) => t.id));
            unit.listed = false;
        }
        if (bound.length > 0)
            continue;
        let listed = false;
        for (const unit of pending) {
            if (unit.miss !== 'outside' || unit.listed)
                continue;
            listed = true;
            attach(unit, [libraryId(libraryKey(unit.written))]);
            unit.listed = true;
        }
        if (!listed)
            break binding;
    }
    for (const type of byId.values())
        type.files.sort();
    settled = true;
    return api;
}
