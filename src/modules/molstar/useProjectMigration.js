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

    // Registry other Phase 7 sub-phases append to (e.g. 7b's identity-scheme migration)
    // -- appliesTo/migrate both take the parsed project JSON, run in registration order.
    const MIGRATIONS = [
        { id: 'camera-matrix-to-snapshot', appliesTo: hasNglCameraOrientation, migrate: migrateCameraOrientations }
    ]

    const runMigrations = (project) => MIGRATIONS.reduce(
        (current, migration) => migration.appliesTo(current) ? migration.migrate(current) : current,
        project
    )

    return {
        MIGRATIONS,
        runMigrations,
        migrateCameraOrientations,
        hasNglCameraOrientation
    }

}
