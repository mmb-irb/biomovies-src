// The migrations of a project or template opened (structure/projectMigrations.js): each one only when its shape is
// there, and a second run changes nothing.
import { describe, expect, test } from 'vitest'
import projectMigrations from '@/modules/structure/projectMigrations'

const { runMigrations, hasRetiredFonts } = projectMigrations()

describe('retired fonts', () => {
    const project = {
        representations: [],
        captions: [{ id: 'a', props: { font: 'Avenir', text: 'x' } }, { id: 'b', props: { font: 'Arial' } }, { id: 'c' }]
    }

    test('a description in Avenir takes Figtree; the others are left as they are', () => {
        const migrated = runMigrations(JSON.parse(JSON.stringify(project)))
        expect(migrated.captions.map(caption => caption.props?.font)).toEqual(['Figtree', 'Arial', undefined])
        expect(migrated.captions[0].props.text).toBe('x')
    })
    test('the project given is not changed, and a second run is not needed', () => {
        const copy = JSON.parse(JSON.stringify(project))
        const migrated = runMigrations(copy)
        expect(copy).toEqual(project)
        expect(hasRetiredFonts(migrated)).toBe(false)
        expect(runMigrations(migrated)).toEqual(migrated)
    })
    test('a project without descriptions is left alone', () => {
        expect(runMigrations({ representations: [] })).toEqual({ representations: [] })
    })
})
