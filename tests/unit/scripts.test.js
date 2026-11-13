// Every script of commands the repo has (the ready-made templates, the test scripts and their examples, the guide's
// example for the assistants) is well formed and every command in it passes the commands' definitions: a command or a
// property renamed, a value no longer allowed (a font, a colour scheme) shows up here.
import { readdirSync, readFileSync } from 'fs'
import path from 'path'
import { describe, expect, test } from 'vitest'
import { parseScript } from '@/modules/commands/scriptFormat'
import { validateCommand } from '@/modules/commands/validate'
import { EXAMPLE } from '@/modules/commands/guide'

const root = path.resolve(__dirname, '../..')
const jsonIn = (dir) => readdirSync(path.join(root, dir))
    .filter(name => name.endsWith('.json') && !name.endsWith('.results.json'))
    .map(name => path.join(dir, name))

const SCRIPTS = [...jsonIn('src/templates'), ...jsonIn('tests/scripts'), ...jsonIn('tests/scripts/examples')]

describe('scripts of commands', () => {
    test.each(SCRIPTS)('%s', (file) => {
        const { script, error } = parseScript(readFileSync(path.join(root, file), 'utf8'))
        expect(error).toBeUndefined()
        const problems = script.commands
            .map((command, i) => [i + 1, validateCommand(command.name, command.input)])
            .filter(([, problem]) => problem)
        expect(problems).toEqual([])
    })

    test('the guide\'s example', () => {
        const problems = EXAMPLE.map(command => validateCommand(command.name, command.input)).filter(Boolean)
        expect(problems).toEqual([])
    })
})

describe('validation errors name what was asked', () => {
    test('an unknown command lists the commands', () => {
        expect(validateCommand('addClips', {})).toMatch(/^Unknown command "addClips"\. The commands are: .*addClip/)
    })
    test('an unknown property lists the allowed ones', () => {
        expect(validateCommand('addDescription', { text: 'x', end: 1 })).toMatch(/Unknown property "end" \(it can have: .*duration/)
    })
    test('a value out of a list lists the values', () => {
        expect(validateCommand('updateDescription', { description: 1, font: 'Avenir' }))
            .toBe('updateDescription: "font" must be one of "Arial", "Figtree", "Anton", "Caveat", "Merriweather", "Quicksand" (got "Avenir")')
    })
})

describe('a script made from a file on this computer (Run Script asks for another when it is gone)', () => {
    const script = {
        biomoviesScript: 1,
        commands: [
            { name: 'createProject', input: { file: '/Users/ana/Downloads/3p4k.pdb' } },
            { name: 'setScene', input: { background: '#101820' } }
        ]
    }
    test('its local source: the createProject with a file', async () => {
        const { localSource } = await import('@/modules/commands/scriptFormat')
        expect(localSource(script)).toEqual({ index: 0, file: '/Users/ana/Downloads/3p4k.pdb', trajectory: null, assembly: false })
        expect(localSource({ biomoviesScript: 1, commands: [{ name: 'createProject', input: { code: '1HSG' } }] })).toBeNull()
        expect(localSource({ biomoviesScript: 1, commands: [{ name: 'addClip', input: {} }] })).toBeNull()
    })
    test('with a structure code, or other files, instead: the rest as it was, the script untouched', async () => {
        const { withSource } = await import('@/modules/commands/scriptFormat')
        const coded = withSource(script, 0, { code: '3P4K', assembly: false })
        expect(coded.commands[0]).toEqual({ name: 'createProject', input: { code: '3P4K', assembly: false } })
        expect(coded.commands[1]).toBe(script.commands[1])
        expect(script.commands[0].input.file).toBe('/Users/ana/Downloads/3p4k.pdb')
        expect(withSource(script, 0, { file: '/tmp/a.pdb', trajectory: '/tmp/a.xtc' }).commands[0].input).toEqual({ file: '/tmp/a.pdb', trajectory: '/tmp/a.xtc' })
    })
})
