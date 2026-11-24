// biomovies' own container for project (.biomovies) and template (.tbiomovies) files, from 0.12.0 (roadmap item 13,
// decided 2026-11-12): files only biomovies opens, instead of renamed zips. Not a secret (biomovies is open source):
// closed to unzip and renaming, versioned, checked. Older files (zips) are still read (fs-module.js); a file is
// written in this format when it is saved.
//
// Layout (all numbers little-endian):
//   0   signature, 14 bytes: 0x89 "BIOMOVIES" CR LF 0x1A LF (projectFormat.js; 0.11.5 and 0.11.6 recognise it and say a
//       newer biomovies is needed)
//   14  u16 container version (1)          16  u16 flags (0)
//   18  u32 index length (bytes)           22  u32 CRC-32 of the index
//   26  the index, JSON (UTF-8), padded with spaces to its room (`room` bytes, fixed when the file is written)
//   26 + room: the entries' bytes, in the index's order
// The index: { entries: [{ name, role ('project' | 'structure' | 'trajectory'), compression ('zstd' | 'none'),
//   offset (absolute), size (bytes stored), length (bytes of the file), crc32 (of the file), chunks (zstd: the stored
//   size of each frame) }] }. The index comes first, project.json first among the entries: the project is read without
//   the trajectory, and a damaged trajectory (its CRC) does not take the project with it.
// Compression: zstd, in frames of CHUNK bytes of the file (neither writing nor reading holds a whole trajectory in
// memory); an XTC trajectory is stored as it is (it is compressed already: zstd gains nothing on it, measured
// 2026-10-20). Writing goes to a temporary file next to the target, renamed over it at the end: a failed save leaves
// the file as it was. Entries of an existing container can be copied as they are (a save that did not change the
// trajectory does not compress it again).
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const { promisify } = require('util')
const { SIGNATURE } = require('./projectFormat')

const VERSION = 1
const HEADER = SIGNATURE.length + 12
const CHUNK = 32 * 1024 * 1024
const LEVEL = 3
// zstd from Node 22.15 (Electron 43: Node 24); taken when writing, so that loading this module never fails
const zstd = (buffer, options) => promisify(zlib.zstdCompress)(buffer, options)

// how an entry is stored: an XTC trajectory as it is, the rest compressed
const compressionFor = (name) => (path.extname(name).toLowerCase() === '.xtc' ? 'none' : 'zstd')

// whether `file` starts with the container's signature
const isContainer = (file) => {
    let fd = null
    try {
        fd = fs.openSync(file, 'r')
        const head = Buffer.alloc(SIGNATURE.length)
        return fs.readSync(fd, head, 0, head.length, 0) === SIGNATURE.length && head.equals(SIGNATURE)
    } catch (e) {
        return false
    } finally {
        if(fd !== null) fs.closeSync(fd)
    }
}

class ContainerError extends Error {}

// The container's index: { version, entries }. Throws a ContainerError when it is not one, a newer version
// (`newer: true`), or its index is damaged.
const readIndex = (file) => {
    const fd = fs.openSync(file, 'r')
    try {
        const head = Buffer.alloc(HEADER)
        if(fs.readSync(fd, head, 0, HEADER, 0) < HEADER || !head.subarray(0, SIGNATURE.length).equals(SIGNATURE)) throw new ContainerError('Not a biomovies file.')
        const version = head.readUInt16LE(SIGNATURE.length)
        if(version > VERSION) {
            const error = new ContainerError('It was saved by a newer version of biomovies, in a format this version cannot read. Update biomovies to open it.')
            error.newer = true
            throw error
        }
        const length = head.readUInt32LE(SIGNATURE.length + 4)
        const crc = head.readUInt32LE(SIGNATURE.length + 8)
        const index = Buffer.alloc(length)
        if(fs.readSync(fd, index, 0, length, HEADER) < length || zlib.crc32(index) !== crc) throw new ContainerError('The file is damaged (its index).')
        const parsed = JSON.parse(index.toString('utf8'))
        return { version, entries: parsed.entries || [] }
    } finally {
        fs.closeSync(fd)
    }
}

// reads `size` bytes at `position`, in pieces (a read may return fewer)
const readAt = (fd, size, position) => {
    const buffer = Buffer.alloc(size)
    let done = 0
    while(done < size) {
        const read = fs.readSync(fd, buffer, done, size - done, position + done)
        if(read === 0) throw new ContainerError('The file is damaged (it ends too soon).')
        done += read
    }
    return buffer
}

// An entry's file, piece by piece to `write(buffer)` (decompressed, its CRC checked at the end)
const eachPiece = (file, entry, write) => {
    const fd = fs.openSync(file, 'r')
    try {
        let crc = 0
        let length = 0
        const take = (piece) => {
            crc = zlib.crc32(piece, crc)
            length += piece.length
            write(piece)
        }
        if(entry.compression === 'none') {
            for(let at = 0; at < entry.size; at += CHUNK) take(readAt(fd, Math.min(CHUNK, entry.size - at), entry.offset + at))
        } else {
            let at = entry.offset
            for(const stored of entry.chunks || [entry.size]) {
                let piece
                try {
                    piece = zlib.zstdDecompressSync(readAt(fd, stored, at))
                } catch (error) {
                    // zstd's own check of a frame ("Data corruption detected"), or a frame cut short
                    if(error instanceof ContainerError) throw error
                    throw new ContainerError(`The file is damaged (its ${entry.role || entry.name}).`)
                }
                take(piece)
                at += stored
            }
        }
        if(length !== entry.length || crc !== entry.crc32) throw new ContainerError(`The file is damaged (its ${entry.role || entry.name}).`)
    } finally {
        fs.closeSync(fd)
    }
}

// an entry's file in memory (project.json)
const readEntry = (file, entry) => {
    const pieces = []
    eachPiece(file, entry, piece => pieces.push(piece))
    return Buffer.concat(pieces)
}

// an entry's file written to `dest`
const extractEntry = (file, entry, dest) => {
    const fd = fs.openSync(dest, 'w')
    try {
        eachPiece(file, entry, piece => fs.writeSync(fd, piece))
    } finally {
        fs.closeSync(fd)
    }
}

// the room the index takes: what it needs with every number at its longest, and some more
const roomFor = (items, chunk) => {
    const big = 2 ** 53 - 1
    const longest = items.map(item => ({ name: item.name, role: item.role, compression: 'none', offset: big, size: big, length: big, crc32: 2 ** 32 - 1, chunks: [] }))
    // the chunks of a file: one number each (a size below 2^32); a copied entry keeps its own
    const chunkRoom = items.reduce((sum, item) => sum + 12 * (item.copy ? (item.copy.entry.chunks?.length || 0) : Math.ceil((item.length || 0) / chunk) + 1), 0)
    return Buffer.byteLength(JSON.stringify({ entries: longest })) + chunkRoom + 256
}

// The length of each item's file: a buffer's, a file's, or the entry copied
const lengthOf = (item) => item.buffer ? item.buffer.length : item.file ? fs.statSync(item.file).size : item.copy.entry.length

// Writes a container to `target`: `items` in order, [{ name, role, buffer } | { name, role, file } | { name, role,
// copy: { path, entry } } (an entry of another container, copied as it is)]. Atomic: a temporary file renamed over the
// target. Returns the entries written. `chunk`: the size of the compressed frames (smaller in the tests).
const writeContainer = async (target, items, { chunk = CHUNK } = {}) => {
    const sized = items.map(item => ({ ...item, length: lengthOf(item) }))
    const room = roomFor(sized, chunk)
    const temporary = path.join(path.dirname(target), `.${path.basename(target)}.${process.pid}.${Date.now()}.saving`)
    const fh = await fs.promises.open(temporary, 'w')
    const entries = []
    try {
        let at = HEADER + room
        const put = async (buffer) => {
            await fh.write(buffer, 0, buffer.length, at)
            at += buffer.length
        }
        for(const item of sized) {
            const offset = at
            if(item.copy) {
                // its bytes as they are, piece by piece
                const source = await fs.promises.open(item.copy.path, 'r')
                try {
                    for(let done = 0; done < item.copy.entry.size; done += CHUNK) {
                        const size = Math.min(CHUNK, item.copy.entry.size - done)
                        const buffer = Buffer.alloc(size)
                        const { bytesRead } = await source.read(buffer, 0, size, item.copy.entry.offset + done)
                        if(bytesRead < size) throw new ContainerError(`${item.copy.path} is damaged (it ends too soon).`)
                        await put(buffer)
                    }
                } finally {
                    await source.close()
                }
                const { compression, size, length, crc32, chunks } = item.copy.entry
                entries.push({ name: item.name, role: item.role, compression, offset, size, length, crc32, ...(chunks ? { chunks } : {}) })
                continue
            }
            const compression = item.role === 'trajectory' ? compressionFor(item.name) : 'zstd'
            const chunks = []
            let crc = 0
            const take = async (piece) => {
                crc = zlib.crc32(piece, crc)
                if(compression === 'none') return put(piece)
                const stored = await zstd(piece, { params: { [zlib.constants.ZSTD_c_compressionLevel]: LEVEL } })
                chunks.push(stored.length)
                return put(stored)
            }
            if(item.buffer) {
                let done = 0
                do {
                    await take(item.buffer.subarray(done, done + chunk))
                    done += chunk
                } while(done < item.buffer.length)
            } else {
                const source = await fs.promises.open(item.file, 'r')
                try {
                    let done = 0
                    do {
                        const size = Math.min(chunk, item.length - done)
                        const buffer = Buffer.alloc(size)
                        const { bytesRead } = await source.read(buffer, 0, size, done)
                        if(bytesRead < size) throw new ContainerError(`${item.file} changed while it was being saved.`)
                        await take(buffer)
                        done += size
                    } while(done < item.length)
                } finally {
                    await source.close()
                }
            }
            entries.push({ name: item.name, role: item.role, compression, offset, size: at - offset, length: item.length, crc32: crc, ...(compression === 'zstd' ? { chunks } : {}) })
        }
        // the header and the index, at the start
        const index = Buffer.from(JSON.stringify({ entries }), 'utf8')
        if(index.length > room) throw new ContainerError('The index did not fit its room.')
        const head = Buffer.alloc(HEADER)
        SIGNATURE.copy(head, 0)
        head.writeUInt16LE(VERSION, SIGNATURE.length)
        head.writeUInt16LE(0, SIGNATURE.length + 2)
        head.writeUInt32LE(index.length, SIGNATURE.length + 4)
        head.writeUInt32LE(zlib.crc32(index), SIGNATURE.length + 8)
        await fh.write(head, 0, HEADER, 0)
        await fh.write(Buffer.concat([index, Buffer.alloc(room - index.length, 0x20)]), 0, room, HEADER)
        await fh.sync()
    } catch (error) {
        await fh.close()
        await fs.promises.rm(temporary, { force: true })
        throw error
    }
    await fh.close()
    await fs.promises.rename(temporary, target)
    return entries
}

module.exports = { VERSION, CHUNK, ContainerError, isContainer, readIndex, readEntry, extractEntry, writeContainer, compressionFor }
