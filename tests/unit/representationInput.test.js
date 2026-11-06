// The representation commands' inputs (commands/representationInput.js): what a command asks becomes the panel's
// properties, and what cannot be is an error naming it.
import { afterEach, describe, expect, test } from 'vitest'
import { addedRepresentation, selectionKeyword } from '@/modules/commands/representationInput'
import { newRepresentationProperties } from '@/modules/representations/representationProperties'
import { setSchemeUnavailable } from '@/modules/structure/colorSchemeAvailability'

const add = (input) => addedRepresentation(input, newRepresentationProperties())

describe('addRepresentation', () => {
    afterEach(() => setSchemeUnavailable('plddt', null))

    test('a style and a colour scheme become the panel\'s entries', () => {
        const { properties, visible } = add({ selection: 'protein', style: 'cartoon', colorScheme: 'chainid' })
        expect(properties.style.id).toBe('cartoon')
        expect(properties.colorScheme.id).toBe('chainid')
        expect(visible).toBe(true)
    })
    test('a colour makes the scheme uniform', () => {
        const { properties } = add({ style: 'cartoon', color: '#ff0000' })
        expect(properties.colorScheme.id).toBe('uniform')
        expect(properties.color).toBe('#ff0000')
    })
    test('a colour with another scheme is refused, naming both', () => {
        expect(() => add({ style: 'cartoon', colorScheme: 'chainid', color: '#ff0000' })).toThrow(/"color" is the colour of the uniform scheme.*"chainid"/)
    })
    test('pLDDT on a structure that does not take it is refused with the reason', () => {
        setSchemeUnavailable('plddt', { reason: 'its file says it is an experimental structure', short: 'experimental structure' })
        expect(() => add({ style: 'cartoon', colorScheme: 'plddt' })).toThrow('"colorScheme": "plddt" does not suit this structure: its file says it is an experimental structure.')
    })
    test('pLDDT on a structure that takes it', () => {
        expect(add({ style: 'cartoon', colorScheme: 'plddt' }).properties.colorScheme.id).toBe('plddt')
    })
    test('a radius out of the style\'s range is refused with the range', () => {
        expect(() => add({ style: 'ball+stick', radius: 1000 })).toThrow(/"radius" of ball\+stick goes from/)
    })
})

test('selection keywords in any case, "all" for every atom', () => {
    expect(selectionKeyword('PROTEIN')?.id).toBe('protein')
    expect(selectionKeyword('all')?.id).toBe('*')
    expect(selectionKeyword('1-6:C')).toBeNull()
})
