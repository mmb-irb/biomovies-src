// A project or template file of biomovies 0.12.0 or later (its own container, roadmap item 13) is recognised by its
// signature (main-process/projectFormat.js), so that this version says a newer one opens it instead of failing as a
// broken zip. Today's zips, and anything else, are not taken for one.
import { mkdtempSync, writeFileSync, rmSync } from 'fs'
import os from 'os'
import path from 'path'
import { afterAll, describe, expect, test } from 'vitest'
import projectFormat from '../../main-process/projectFormat.js'

const { SIGNATURE, isNewerContainer, NEWER_MESSAGE } = projectFormat
const dir = mkdtempSync(path.join(os.tmpdir(), 'bm-format-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
const file = (name, bytes) => {
    const p = path.join(dir, name)
    writeFileSync(p, bytes)
    return p
}

describe('the 0.12.0 container', () => {
    test('its signature: 0x89, BIOMOVIES, CR LF, 0x1A, LF', () => {
        expect([...SIGNATURE]).toEqual([0x89, 66, 73, 79, 77, 79, 86, 73, 69, 83, 0x0d, 0x0a, 0x1a, 0x0a])
    })
    test('a file that starts with it: a newer one', () => {
        expect(isNewerContainer(file('new.biomovies', Buffer.concat([SIGNATURE, Buffer.from([1, 0, 0, 0, 42])])))).toBe(true)
    })
    test('a project of today (a zip), a text file, a short or missing file: not', () => {
        expect(isNewerContainer(path.resolve(__dirname, '../files/test.biomovies'))).toBe(false)
        expect(isNewerContainer(file('text.biomovies', 'BIOMOVIES project'))).toBe(false)
        expect(isNewerContainer(file('short.biomovies', SIGNATURE.subarray(0, 6)))).toBe(false)
        expect(isNewerContainer(path.join(dir, 'missing.biomovies'))).toBe(false)
    })
    test('a copy that changed the line ends: not (the signature catches it)', () => {
        const damaged = Buffer.from(SIGNATURE.toString('latin1').replace('\r\n', '\n'), 'latin1')
        expect(isNewerContainer(file('crlf.biomovies', damaged))).toBe(false)
    })
    test('the message says to update', () => {
        expect(NEWER_MESSAGE).toMatch(/newer version of biomovies/)
        expect(NEWER_MESSAGE).toMatch(/Update biomovies/)
    })
})
