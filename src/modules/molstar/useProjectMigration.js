import useCameraMigration from '@/modules/molstar/useCameraMigration'

// Version-gated transform pipeline for .biomovies project files -- doesn't exist today:
// main-process/common.js's checkVersion is a hard major.minor equality gate with no
// transform step, it just refuses to open a mismatched file. See the molstar-migration
// plan, Phase 7a.
//
// Deliberately NOT wired into the real checkVersion path this pass (per discussion with
// the user) -- these are pure functions over a parsed project JSON object, provable in
// isolation the same way Phases 0-6 proved Molstar mechanisms before touching the real
// app. Real wiring (deciding the exact app version this cutover ships as, and calling
// runMigrations from checkVersion/background.js) is deferred to a later Phase 7
// sub-phase, once the rest of Phase 7's data-model changes (7b's identity-scheme
// redesign) are settled -- bolting migrations on one at a time as each lands is cheaper
// than guessing the full set now.
//
// Each migration is gated by detecting the shape it needs to fix, not by comparing the
// file's declared `version` string against a hardcoded target -- the real target version
// number is a 7h decision (when Main.vue actually cuts over), not yet known. Shape-based
// gating also makes every migration naturally idempotent: re-running it against an
// already-migrated (or hand-authored, already-Molstar-shaped) file is a no-op.
export default function useProjectMigration() {

    const { matrixToSnapshot } = useCameraMigration()

    const isNglOrientation = (o) => !!o && Array.isArray(o.elements)

    const migrateOrientation = (o, extra) => isNglOrientation(o) ? matrixToSnapshot(o, extra) : o

    // Camera orientation is denormalized into three places per save (confirmed against
    // a real tests/files/project.json): storedRepresentations[].keyframes[].orientation,
    // timeline.rows[].keyframes[].orientation, and settings.initOrientation. All three
    // get the same NGL-matrix -> Molstar-snapshot conversion.
    const migrateCameraOrientations = (project) => {
        const migrated = JSON.parse(JSON.stringify(project))
        const extra = { mode: migrated.settings?.cameraType ?? 'perspective' }

        migrated.storedRepresentations?.forEach((sr) => {
            sr.keyframes?.forEach((kf) => { kf.orientation = migrateOrientation(kf.orientation, extra) })
        })

        migrated.timeline?.rows?.forEach((row) => {
            row.keyframes?.forEach((kf) => { kf.orientation = migrateOrientation(kf.orientation, extra) })
        })

        if(migrated.settings) migrated.settings.initOrientation = migrateOrientation(migrated.settings.initOrientation, extra)

        return migrated
    }

    const hasNglCameraOrientation = (project) => {
        const keyframeHasIt = (kf) => isNglOrientation(kf.orientation)
        return !!(
            project.storedRepresentations?.some((sr) => sr.keyframes?.some(keyframeHasIt)) ||
            project.timeline?.rows?.some((row) => row.keyframes?.some(keyframeHasIt)) ||
            isNglOrientation(project.settings?.initOrientation)
        )
    }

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

    // Registry other Phase 7 sub-phases append to -- appliesTo/migrate both take the
    // parsed project JSON, run in registration order.
    const MIGRATIONS = [
        { id: 'camera-matrix-to-snapshot', appliesTo: hasNglCameraOrientation, migrate: migrateCameraOrientations },
        { id: 'backfill-identity-fields', appliesTo: hasUntaggedIdentityFields, migrate: migrateIdentityFields }
    ]

    const runMigrations = (project) => MIGRATIONS.reduce(
        (current, migration) => migration.appliesTo(current) ? migration.migrate(current) : current,
        project
    )

    return {
        MIGRATIONS,
        runMigrations,
        migrateCameraOrientations,
        hasNglCameraOrientation,
        migrateIdentityFields,
        hasUntaggedIdentityFields
    }

}
