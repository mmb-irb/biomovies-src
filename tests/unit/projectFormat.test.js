// A project or template file in biomovies' own container (0.12.0 on, roadmap item 13) is recognised by its signature
// (main-process/projectFormat.js, container.js isContainer): read as one, while the zips of earlier versions, and
// anything else, are not taken for one.
import { mkdtempSync, writeFileSync, rmSync } from 'fs'
import os from 'os'
import path from 'path'
import { afterAll, describe, expect, test } from 'vitest'
import projectFormat from '../../main-process/projectFormat.js'
import container from '../../main-process/container.js'

const { SIGNATURE, NEWER_MESSAGE } = projectFormat
// recognised by the container's reader since 0.12.0 (0.11.5 and 0.11.6: a newer file)
const isNewerContainer = container.isContainer
const dir = mkdtempSync(path.join(os.tmpdir(), 'bm-format-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
const file = (name, bytes) => {
    const p = path.join(dir, name)
    writeFileSync(p, bytes)
    return p
}

describe('the container\'s signature (0.12.0)', () => {
    test('its signature: 0x89, BIOMOVIES, CR LF, 0x1A, LF', () => {
        expect([...SIGNATURE]).toEqual([0x89, 66, 73, 79, 77, 79, 86, 73, 69, 83, 0x0d, 0x0a, 0x1a, 0x0a])
    })
    test('a file that starts with it: a container', () => {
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
