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
