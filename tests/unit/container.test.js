// biomovies' own container for projects and templates (main-process/container.js, roadmap item 13, 0.12.0): written,
// read back the same, entries copied as they are, an XTC stored as it is, damage found, a newer version told apart, a
// zip not taken for one.
import { describe, expect, test, beforeAll, afterAll } from 'vitest'
import { createRequire } from 'module'
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync, readdirSync } from 'fs'
import os from 'os'
import path from 'path'

const require = createRequire(import.meta.url)
const { isContainer, readIndex, readEntry, extractEntry, writeContainer, compressionFor, VERSION } = require('../../main-process/container.js')
const { SIGNATURE } = require('../../main-process/projectFormat.js')
const AdmZip = require('adm-zip')

let dir
beforeAll(() => { dir = mkdtempSync(path.join(os.tmpdir(), 'bmcontainer-')) })
afterAll(() => { rmSync(dir, { recursive: true, force: true }) })

// a file of `size` bytes that compresses (repeated text) or not (random-looking)
const fileOf = (name, size, compressible = true) => {
    const file = path.join(dir, name)
    const buffer = Buffer.alloc(size)
    let x = 12345
    for(let i = 0; i < size; i++) {
        x = (x * 1103515245 + 12345) & 0x7fffffff
        buffer[i] = compressible ? 65 + (i % 7) : x & 0xff
    }
    writeFileSync(file, buffer)
    return file
}
const project = Buffer.from(JSON.stringify({ version: '0.12.0', structure: 'x.pdb', trajectory: 'x.dcd', settings: {} }))

describe('the container', () => {
    test('written and read back: project.json first, the structure, the trajectory in several chunks', async () => {
        const structure = fileOf('x.pdb', 50000)
        const trajectory = fileOf('x.dcd', 250000, false)
        const target = path.join(dir, 'a.biomovies')
        const entries = await writeContainer(target, [
            { name: 'project.json', role: 'project', buffer: project },
            { name: 'x.pdb', role: 'structure', file: structure },
            { name: 'x.dcd', role: 'trajectory', file: trajectory }
        ], { chunk: 64 * 1024 })
        expect(isContainer(target)).toBe(true)
        expect(readFileSync(target).subarray(0, SIGNATURE.length).equals(SIGNATURE)).toBe(true)
        const index = readIndex(target)
        expect(index.version).toBe(VERSION)
        expect(index.entries.map(e => [e.name, e.role, e.compression])).toEqual([['project.json', 'project', 'zstd'], ['x.pdb', 'structure', 'zstd'], ['x.dcd', 'trajectory', 'zstd']])
        expect(index.entries).toEqual(entries)
        expect(index.entries[2].chunks).toHaveLength(4)
        // the structure compressed, the project read without the rest
        expect(index.entries[1].size).toBeLessThan(5000)
        expect(readEntry(target, index.entries[0]).equals(project)).toBe(true)
        extractEntry(target, index.entries[2], path.join(dir, 'x-out.dcd'))
        expect(readFileSync(path.join(dir, 'x-out.dcd')).equals(readFileSync(trajectory))).toBe(true)
        extractEntry(target, index.entries[1], path.join(dir, 'x-out.pdb'))
        expect(readFileSync(path.join(dir, 'x-out.pdb')).equals(readFileSync(structure))).toBe(true)
        // no temporary file left
        expect(readdirSync(dir).filter(name => name.endsWith('.saving'))).toEqual([])
    })
    test('an XTC trajectory stored as it is (already compressed); a template: project.json alone', async () => {
        expect(compressionFor('traj.xtc')).toBe('none')
        expect(compressionFor('traj.XTC')).toBe('none')
        expect(compressionFor('traj.dcd')).toBe('zstd')
        expect(compressionFor('traj.nc')).toBe('zstd')
        const xtc = fileOf('t.xtc', 100000, false)
        const target = path.join(dir, 'b.biomovies')
        await writeContainer(target, [{ name: 'project.json', role: 'project', buffer: project }, { name: 't.xtc', role: 'trajectory', file: xtc }], { chunk: 32 * 1024 })
        const entry = readIndex(target).entries[1]
        expect(entry.compression).toBe('none')
        expect(entry.size).toBe(100000)
        extractEntry(target, entry, path.join(dir, 't-out.xtc'))
        expect(readFileSync(path.join(dir, 't-out.xtc')).equals(readFileSync(xtc))).toBe(true)
        const template = path.join(dir, 'c.tbiomovies')
        await writeContainer(template, [{ name: 'project.json', role: 'project', buffer: project }])
        expect(readIndex(template).entries.map(e => e.name)).toEqual(['project.json'])
    })
    test('entries of another container copied as they are (a save that did not change the trajectory), over itself too', async () => {
        const target = path.join(dir, 'a.biomovies')
        const before = readIndex(target).entries
        const changed = Buffer.from(JSON.stringify({ version: '0.12.0', changed: true }))
        // saved over itself: the trajectory and structure copied from the file being replaced
        await writeContainer(target, [
            { name: 'project.json', role: 'project', buffer: changed },
            { name: 'x.pdb', role: 'structure', copy: { path: target, entry: before[1] } },
            { name: 'x.dcd', role: 'trajectory', copy: { path: target, entry: before[2] } }
        ])
        const after = readIndex(target).entries
        expect(readEntry(target, after[0]).equals(changed)).toBe(true)
        expect(after[2]).toMatchObject({ size: before[2].size, length: before[2].length, crc32: before[2].crc32, chunks: before[2].chunks })
        extractEntry(target, after[2], path.join(dir, 'x-again.dcd'))
        expect(readFileSync(path.join(dir, 'x-again.dcd')).equals(readFileSync(path.join(dir, 'x.dcd')))).toBe(true)
    })
    test('damage found: a changed byte of the trajectory, a damaged index, a file cut short', async () => {
        const target = path.join(dir, 'a.biomovies')
        const good = readFileSync(target)
        const { entries } = readIndex(target)
        const bad = Buffer.from(good)
        bad[entries[2].offset + 10] ^= 0xff
        writeFileSync(path.join(dir, 'bad.biomovies'), bad)
        // the project still reads; the trajectory says it is damaged
        expect(readEntry(path.join(dir, 'bad.biomovies'), entries[0]).length).toBeGreaterThan(0)
        expect(() => extractEntry(path.join(dir, 'bad.biomovies'), entries[2], path.join(dir, 'bad.dcd'))).toThrow(/damaged/)
        const badIndex = Buffer.from(good)
        badIndex[30] ^= 0xff
        writeFileSync(path.join(dir, 'badindex.biomovies'), badIndex)
        expect(() => readIndex(path.join(dir, 'badindex.biomovies'))).toThrow(/damaged \(its index\)/)
        writeFileSync(path.join(dir, 'short.biomovies'), good.subarray(0, entries[2].offset + 100))
        expect(() => extractEntry(path.join(dir, 'short.biomovies'), entries[2], path.join(dir, 'short.dcd'))).toThrow(/damaged/)
    })
    test('a newer container version told apart; a zip is not a container', async () => {
        const target = path.join(dir, 'a.biomovies')
        const newer = Buffer.from(readFileSync(target))
        newer.writeUInt16LE(VERSION + 1, SIGNATURE.length)
        writeFileSync(path.join(dir, 'newer.biomovies'), newer)
        let error = null
        try { readIndex(path.join(dir, 'newer.biomovies')) } catch (e) { error = e }
        expect(error?.newer).toBe(true)
        const zip = new AdmZip()
        zip.addFile('project.json', project)
        zip.writeZip(path.join(dir, 'old.biomovies'))
        expect(isContainer(path.join(dir, 'old.biomovies'))).toBe(false)
        expect(isContainer(path.join(dir, 'missing.biomovies'))).toBe(false)
        expect(existsSync(path.join(dir, 'missing.biomovies'))).toBe(false)
    })
})
