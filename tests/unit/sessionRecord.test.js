// What Save the Assistant's Commands as Script saves (commands/sessionRecord.js): the commands of one project, so that
// the script runs again. The bug: a session with two movies (1KX5, the project closed by hand, then 4HHB) gave one
// script with both createProjects, which stopped at the second ("A project is open").
import { describe, expect, test } from 'vitest'
import { newSessionRecord, recordCommands } from '@/modules/commands/sessionRecord'

const names = (session) => session.commands.map(c => c.name)

describe('the assistant session record', () => {
    test('a second movie made after closing the first: only the second is in the script', () => {
        const s = newSessionRecord()
        s.requests.push('1KX5 nucleosome movie')
        recordCommands(s, [{ name: 'describeEntry', input: { code: '1KX5' } }], { project: null, working: true })
        recordCommands(s, [{ name: 'createProject', input: { code: '1KX5' } }, { name: 'addClip', input: { duration: 5 } }], { project: 'p1', working: true })
        expect(names(s)).toEqual(['createProject', 'addClip'])
        // closed by hand; the next request, from the start screen
        s.requests.push('4HHB haemoglobin movie')
        recordCommands(s, [{ name: 'describeEntry', input: { code: '4HHB' } }], { project: null, working: true })
        recordCommands(s, [{ name: 'createProject', input: { code: '4HHB' } }, { name: 'setDuration', input: { item: 1, duration: 7 } }], { project: 'p2', working: true })
        expect(names(s)).toEqual(['createProject', 'setDuration'])
        expect(s.commands[0].input).toEqual({ code: '4HHB' })
        expect(s.commands.filter(c => c.name === 'createProject')).toHaveLength(1)
        expect(s.requests).toEqual(['4HHB haemoglobin movie'])
    })

    test('a script that creates the project: the record starts at its createProject', () => {
        const s = newSessionRecord()
        recordCommands(s, [{ name: 'describeEntry', input: { code: '1HSG' } }, { name: 'createProject', input: { code: '1HSG' } }, { name: 'orbit', input: { clip: 1, degrees: 90 } }], { project: 'p1' })
        expect(names(s)).toEqual(['createProject', 'orbit'])
    })

    test('a project the user opened: its commands only, from the first one run in it', () => {
        const s = newSessionRecord()
        recordCommands(s, [{ name: 'createProject', input: { code: '1HSG' } }], { project: 'p1' })
        recordCommands(s, [{ name: 'addLabel', input: { clip: 1, at: '25:A' } }], { project: 'p2' })
        expect(names(s)).toEqual(['addLabel'])
    })

    test('after closing its project, the record stays (it can be saved from the start screen)', () => {
        const s = newSessionRecord()
        recordCommands(s, [{ name: 'createProject', input: { code: '1HSG' } }, { name: 'addClip' }], { project: 'p1' })
        recordCommands(s, [{ name: 'describeEntry', input: { code: '4HHB' } }], { project: null })
        expect(names(s)).toEqual(['createProject', 'addClip', 'describeEntry'])
    })

    test('the commands of the same project add up, an empty input left out', () => {
        const s = newSessionRecord()
        recordCommands(s, [{ name: 'createProject', input: { code: '1HSG' } }], { project: 'p1' })
        recordCommands(s, [{ name: 'describeTimeline', input: {} }], { project: 'p1' })
        expect(s.commands).toEqual([{ name: 'createProject', input: { code: '1HSG' } }, { name: 'describeTimeline' }])
    })
})
