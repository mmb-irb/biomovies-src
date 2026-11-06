// Migrations applied to a project (or template) JSON when it is opened, so files saved by an older version (from
// 0.6.0 on, see main-process/common.js checkVersion and "Versioning policy" in docs/plans/enhancements-roadmap.md)
// keep working in a newer one. Every change to the file format that needs it ships with a migration here. Each migration
// is gated on the SHAPE it fixes, not on the `version` string, so running one on a file that does not need it (or a
// second time) is a no-op. Applied in Home.vue's 'file-open' handler, before the JSON reaches structureSettings /
// structureStorage. To add one: write `appliesTo(project)` / `migrate(project)` (pure, returning a new object) and
// append it to MIGRATIONS.
//
// (The camera migration this module used to carry -- NGL orientation matrix -> Molstar snapshot -- was removed: the
// app still stores and interpolates keyframe orientations as NGL-format matrices and converts them to Molstar camera
// snapshots only when applying them, so files of every version already share the same orientation format.)
export default function projectMigrations() {

    // Phase 7b-iv: backfills the two fields Phase 7b-ii-c-1 added additively to
    // measurement/clone entries (see the molstar-migration plan's Phase 7b-ii-c
    // design notes) -- a project saved before that shipped has neither.
    //
    // `kind` ('dist'/'angle' on every representations[].others[] entry) is the one
    // that actually matters for correctness: 7b-ii-c-5 removed every id-string-based
    // fallback that used to infer it (`.indexOf('dist')` etc.), so a measurement
    // entry with no `kind` now silently mismatches every getMeasurements()/
    // cloneAllMeasurements() consumer -- old distances/angles would stop appearing
    // in the UI, and cloning one into a transition would call createAngle() on a
    // distance's data (no `atomTriple` on the properties), throwing. Derived
    // structurally, not from the (still old-shaped, but no longer trustworthy to
    // parse) id string -- addNewDistance/addNewAngle always set exactly one of
    // `dist`/`angle` as a sibling property (representations[].others[]'s `[type]:
    // measure` spread), so its mere presence identifies the kind unambiguously
    // regardless of id shape or vintage.
    //
    // `copy_of_parent` (on any list/others/labels entry that has a `copy_of`) has a
    // real but lower-priority motivation: without it, `copiedFromClip()` falls back
    // to `item.copy_of.includes(clip)`, a substring test with a genuine repr_1-vs-
    // repr_10 collision risk (the original bug 7b-ii-c-1 introduced the field to
    // close) -- not load-breaking on its own (the fallback still runs correctly in
    // the common case), but worth closing definitively now that a real migration
    // pass exists to do it. Derived structurally too: find which top-level entry's
    // same-kind array actually contains the `copy_of` id.
    //
    // Deliberately NOT backfilled: `entityCounter`. The new `id_N` counter-based
    // shape and every old shape (`repr_N`/`trans_N`/`caption_N`/dot-joined children)
    // use disjoint id prefixes by construction, so a low/conservative starting
    // counter (structureStorage.js's own computeInitialEntityCounter fallback,
    // added in 7b-ii-c-1) can never collide with an old project's existing ids no
    // matter how many entities it has -- there is no correctness gap left to close.
    const findParentContaining = (project, arrayKey, childId) =>
        project.representations?.find((entry) => entry[arrayKey]?.some((item) => item.id === childId))?.id ?? null

    const hasUntaggedIdentityFields = (project) => {
        const arrays = ['list', 'others', 'labels']
        return !!project.representations?.some((entry) => (
            entry.others?.some((item) => item.kind === undefined) ||
            arrays.some((key) => entry[key]?.some((item) => item.copy_of !== undefined && item.copy_of_parent === undefined))
        ))
    }

    const migrateIdentityFields = (project) => {
        const migrated = JSON.parse(JSON.stringify(project))

        migrated.representations?.forEach((entry) => {
            entry.others?.forEach((item) => {
                if(item.kind === undefined) item.kind = ('dist' in item) ? 'dist' : 'angle'
            })
        })

        for(const key of ['list', 'others', 'labels']) {
            migrated.representations?.forEach((entry) => {
                entry[key]?.forEach((item) => {
                    // always assign (even null, for an orphaned copy_of whose source
                    // was since deleted) -- copiedFromClip() already treats null the
                    // same as absent (falls back to the substring test), and setting
                    // it explicitly is what makes this migration's own appliesTo()
                    // check converge to false after one pass instead of re-attempting
                    // an unresolvable lookup on every future load
                    if(item.copy_of !== undefined && item.copy_of_parent === undefined) {
                        item.copy_of_parent = findParentContaining(migrated, key, item.copy_of)
                    }
                })
            })
        }

        return migrated
    }

    // 0.11.2: the descriptions' font "Avenir" (a commercial font, which the app no longer ships) is now Figtree, a free
    // font of the same kind (SIL Open Font License); a description saved with it takes Figtree.
    const RETIRED_FONTS = { Avenir: 'Figtree' }
    const hasRetiredFonts = (project) => (project?.captions || []).some(caption => RETIRED_FONTS[caption?.props?.font])
    const migrateRetiredFonts = (project) => ({
        ...project,
        captions: project.captions.map(caption => RETIRED_FONTS[caption?.props?.font]
            ? { ...caption, props: { ...caption.props, font: RETIRED_FONTS[caption.props.font] } }
            : caption)
    })

    // appliesTo/migrate both take the parsed project JSON, run in registration order.
    const MIGRATIONS = [
        { id: 'backfill-identity-fields', appliesTo: hasUntaggedIdentityFields, migrate: migrateIdentityFields },
        { id: 'retired-fonts', appliesTo: hasRetiredFonts, migrate: migrateRetiredFonts }
    ]

    const runMigrations = (project) => MIGRATIONS.reduce(
        (current, migration) => migration.appliesTo(current) ? migration.migrate(current) : current,
        project
    )

    return {
        MIGRATIONS,
        runMigrations,
        migrateIdentityFields,
        hasUntaggedIdentityFields,
        migrateRetiredFonts,
        hasRetiredFonts
    }

}
